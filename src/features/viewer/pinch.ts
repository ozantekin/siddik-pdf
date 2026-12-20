import { useEffect, type RefObject } from "react";
import { useStore } from "../../store";

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 5;
export const clampZoom = (z: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** Yakınlaştırırken imlecin altındaki nokta sabit kalsın diye yeni kaydırma konumu (tek eksen). */
export function scrollAfterZoom(scroll: number, cursor: number, oldZoom: number, newZoom: number): number {
  return (scroll + cursor) * (newZoom / oldZoom) - cursor;
}

/** Trackpad kıstırma (macOS: gesture* olayları; Chromium/Windows: ctrl+tekerlek) ile imleç merkezli yakınlaştırma. */
export function usePinchZoom(box: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const apply = (newZoom: number, clientX: number, clientY: number) => {
      const st = useStore.getState();
      const z = clampZoom(newZoom);
      if (z === st.zoom) return;
      const r = el.getBoundingClientRect();
      const cx = clientX - r.left, cy = clientY - r.top;
      const top = scrollAfterZoom(el.scrollTop, cy, st.zoom, z);
      const left = scrollAfterZoom(el.scrollLeft, cx, st.zoom, z);
      st.set({ zoom: z });
      requestAnimationFrame(() => { el.scrollTop = top; el.scrollLeft = left; });
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return; // ctrl+tekerlek = kıstırma (macOS trackpad ctrlKey=true gönderir)
      e.preventDefault();
      apply(useStore.getState().zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    };
    let base = 1;
    type G = Event & { scale: number; clientX: number; clientY: number };
    const onStart = (e: Event) => { e.preventDefault(); base = useStore.getState().zoom; };
    const onChange = (e: Event) => { e.preventDefault(); const g = e as G; apply(base * g.scale, g.clientX, g.clientY); };
    const onEnd = (e: Event) => e.preventDefault();
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", onStart);
    el.addEventListener("gesturechange", onChange);
    el.addEventListener("gestureend", onEnd);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onStart);
      el.removeEventListener("gesturechange", onChange);
      el.removeEventListener("gestureend", onEnd);
    };
  }, [box]);
}

/** Tarayıcının kendi sayfa yakınlaştırmasını (ctrl+tekerlek / kıstırma) uygulama genelinde engeller. */
export function blockBrowserZoom(): () => void {
  const w = (e: WheelEvent) => { if (e.ctrlKey) e.preventDefault(); };
  const g = (e: Event) => e.preventDefault();
  document.addEventListener("wheel", w, { passive: false });
  for (const n of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(n, g);
  return () => {
    document.removeEventListener("wheel", w);
    for (const n of ["gesturestart", "gesturechange", "gestureend"]) document.removeEventListener(n, g);
  };
}

/** Pencere farklı yoğunluklu ekrana taşınınca (Retina ↔ harici) sayfaları yeniden çizdirir. */
export function watchPixelRatio(onChange: () => void): () => void {
  let mq: MediaQueryList;
  let off = () => {};
  const arm = () => {
    off();
    mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const h = () => { onChange(); arm(); };
    mq.addEventListener("change", h, { once: true });
    off = () => mq.removeEventListener("change", h);
  };
  arm();
  return () => off();
}
