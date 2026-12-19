import { useEffect, useRef, useState } from "react";
import { engine } from "../../engine-instance";
import { useStore } from "../../store";

function Thumb({ index, w, h }: { index: number; w: number; h: number }) {
  const { version, currentPage, set } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [vis, setVis] = useState(false);
  const [url, setUrl] = useState<string>();
  const tw = 120;
  const scale = tw / w;
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVis(e.isIntersecting), { rootMargin: "300px" });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!vis) return;
    let dead = false;
    void engine.renderPage(index, scale).then((png) => {
      if (dead) return;
      const u = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
      setUrl((o) => {
        if (o) URL.revokeObjectURL(o);
        return u;
      });
    });
    return () => {
      dead = true;
    };
  }, [vis, version, index, scale]);
  return (
    <div ref={ref} className={"thumb" + (currentPage === index ? " active" : "")} onClick={() => set({ scrollTo: { page: index, n: Date.now() } })}>
      <div style={{ width: tw, height: h * scale, background: "#fff" }}>{url && <img src={url} width={tw} alt="" />}</div>
      <span>{index + 1}</span>
    </div>
  );
}

export function Thumbs() {
  const sizes = useStore((s) => s.sizes);
  return (
    <aside className="thumbs">
      {sizes.map((s, i) => (
        <Thumb key={i} index={i} w={s.width} h={s.height} />
      ))}
    </aside>
  );
}
