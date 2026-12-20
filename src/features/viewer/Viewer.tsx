import { useEffect, useRef } from "react";
import { useStore } from "../../store";
import { PageView, PAGE_GAP } from "./PageView";
import { usePinchZoom } from "./pinch";

export function Viewer() {
  const { sizes, zoom, scrollTo, set } = useStore();
  const box = useRef<HTMLDivElement>(null);
  usePinchZoom(box);

  const offsets = useRef<number[]>([]);
  offsets.current = sizes.reduce<number[]>((acc, _s, i) => {
    acc.push(i === 0 ? 0 : acc[i - 1] + sizes[i - 1].height * zoom + PAGE_GAP);
    return acc;
  }, []);

  useEffect(() => {
    if (!scrollTo || !box.current) return;
    box.current.scrollTo({ top: (offsets.current[scrollTo.page] ?? 0) + (scrollTo.y ?? 0) * zoom - 60 });
  }, [scrollTo]); // eslint-disable-line react-hooks/exhaustive-deps

  function onScroll() {
    const el = box.current!;
    const mid = el.scrollTop + el.clientHeight / 3;
    let p = 0;
    while (p + 1 < offsets.current.length && offsets.current[p + 1] <= mid) p++;
    if (p !== useStore.getState().currentPage) set({ currentPage: p });
  }

  return (
    <div ref={box} className="viewer" onScroll={onScroll} id="viewer">
      {sizes.map((s, i) => (
        <PageView key={i} index={i} width={s.width} height={s.height} />
      ))}
    </div>
  );
}
