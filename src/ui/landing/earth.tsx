import { useEffect, useRef, useState } from "react";
import { lang } from "../../lib/i18n";

const tokyo: [number, number] = [35.7, 139.7];
const newYork: [number, number] = [40.7, -74];

/** The Earth at night, from satellite pictures. A still picture shows until the moving one is ready, or instead of it */
export function Earth({ className }: { className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stop: (() => void) | undefined;
    let isGone = false;
    import("./earth-scene")
      .then(({ drawEarth }) => (isGone ? undefined : drawEarth(canvas.current!, lang === "ja" ? tokyo : newYork)))
      .then((end) => {
        if (isGone) return end?.();
        stop = end;
        setIsReady(true);
      })
      // Without WebGL the still picture stays
      .catch(() => {});
    return () => {
      isGone = true;
      stop?.();
    };
  }, []);

  return (
    <div aria-hidden className={`pointer-events-none aspect-2/1 mask-b-from-50% mask-b-to-95% ${className}`}>
      <img
        src={`/earth/still-${lang}.webp`}
        alt=""
        className={`absolute inset-0 size-full transition-opacity duration-700 ${isReady ? "opacity-0" : ""}`}
      />
      <canvas
        ref={canvas}
        className={`absolute inset-0 size-full transition-opacity duration-700 ${isReady ? "" : "opacity-0"}`}
      />
    </div>
  );
}
