import { useEffect, useRef } from "react";
import { lang } from "../../lib/i18n";
import { landPoints, toPoint, type Point } from "./land";

const tokyo: [number, number] = [35.7, 139.7];
const newYork: [number, number] = [40.7, -74];
const home = lang === "ja" ? tokyo : newYork;
const cities: Array<[number, number]> = [
  lang === "ja" ? newYork : tokyo,
  [51.5, -0.1],
  [1.35, 103.8],
  [-33.9, 151.2],
  [37.8, -122.4],
  [28.6, 77.2],
  [-23.5, -46.6],
  [52.5, 13.4],
  [30, 31.2],
  [21.3, -157.9]
];

const TILT = 0.38;
const SWAY = 0.55;
const SWAY_MS = 26_000;
const FLIGHT_MS = 2600;
const EVERY_MS = 1100;
const TAIL = 0.45;
const POINTS_PER_ARC = 48;

function arc(from: Point, to: Point) {
  const angle = Math.acos(Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2]));
  return Array.from({ length: POINTS_PER_ARC + 1 }, (_, index): Point => {
    const at = index / POINTS_PER_ARC;
    const a = Math.sin((1 - at) * angle) / Math.sin(angle);
    const b = Math.sin(at * angle) / Math.sin(angle);
    const height = 1 + Math.sin(at * Math.PI) * angle * 0.1;
    return [0, 1, 2].map((axis) => (from[axis] * a + to[axis] * b) * height) as Point;
  });
}

/** Mail flying to and from one address. Only decoration, so it is hidden from screen readers */
export function Globe({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d");
    if (!context) return;
    const land = landPoints();
    const center = toPoint(...home);
    const routes = cities.map((city, index) => {
      const place = toPoint(...city);
      return index % 3 === 2 ? arc(center, place) : arc(place, center);
    });
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const faceHome = (-home[1] * Math.PI) / 180;
    let size = 0;
    let scale = 1;
    let frame = 0;
    let dragged = 0;
    let grabbedAt: number | null = null;

    function draw(now: number) {
      const time = isStill ? 9400 : now;
      const radius = size * 0.4;
      const middle = size / 2;
      const turn = faceHome + dragged + (isStill ? 0.35 : Math.sin((time / SWAY_MS) * 2 * Math.PI) * SWAY);
      const [sinY, cosY, sinX, cosX] = [Math.sin(turn), Math.cos(turn), Math.sin(TILT), Math.cos(TILT)];
      const project = ([x, y, z]: Point) => {
        const x1 = x * cosY + z * sinY;
        const z1 = z * cosY - x * sinY;
        return [
          middle + x1 * radius,
          middle - (y * cosX - z1 * sinX) * radius,
          y * sinX + z1 * cosX,
          Math.hypot(x1, y * cosX - z1 * sinX)
        ];
      };

      const ctx = context!;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const glow = ctx.createRadialGradient(middle, middle, radius * 0.9, middle, middle, radius * 1.18);
      glow.addColorStop(0, "rgb(255 255 255 / 0.16)");
      glow.addColorStop(1, "rgb(255 255 255 / 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);
      const body = ctx.createRadialGradient(middle - radius * 0.4, middle - radius * 0.5, 0, middle, middle, radius);
      body.addColorStop(0, "#262626");
      body.addColorStop(1, "#0b0b0b");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(middle, middle, radius, 0, 2 * Math.PI);
      ctx.fill();

      const dot = Math.max(1.3, size / 330);
      ctx.fillStyle = "#fff";
      for (const point of land) {
        const [x, y, depth] = project(point);
        if (depth <= 0.02) continue;
        ctx.globalAlpha = 0.2 + depth * 0.6;
        ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot);
      }

      ctx.strokeStyle = "#fff";
      ctx.lineCap = "round";
      const cycle = EVERY_MS * routes.length;
      let arrival = 1;
      routes.forEach((route, index) => {
        const elapsed = (time + cycle - index * EVERY_MS) % cycle;
        const isIncoming = index % 3 !== 2;
        const sinceArrival = (elapsed - FLIGHT_MS) / 1200;
        if (isIncoming && sinceArrival >= 0 && sinceArrival < arrival) arrival = sinceArrival;
        const head = (elapsed / FLIGHT_MS) * (1 + TAIL);
        for (let step = 0; step < POINTS_PER_ARC; step += 1) {
          const at = step / POINTS_PER_ARC;
          const [x, y, depth, distance] = project(route[step]);
          // Behind the globe
          if (depth < 0 && distance < 1) continue;
          const [nextX, nextY] = project(route[step + 1]);
          const behind = (head - at) / TAIL;
          const isLit = behind >= 0 && behind < 1;
          ctx.globalAlpha = isLit ? 1 - behind * 0.8 : 0.2;
          ctx.lineWidth = isLit ? 2.2 : 1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(nextX, nextY);
          ctx.stroke();
        }
      });

      const [x, y, depth] = project(center);
      if (depth > 0) {
        ctx.globalAlpha = 1 - arrival;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 7 + arrival * 24, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.globalAlpha = Math.min(1, depth * 3);
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.font = `600 ${size < 420 ? 12 : 14}px ${getComputedStyle(element).fontFamily}`;
        const label = "you@example.com";
        const width = ctx.measureText(label).width + 24;
        ctx.beginPath();
        ctx.roundRect(x - width / 2, y + 16, width, 30, 15);
        ctx.fill();
        ctx.fillStyle = "#000";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, y + 31.5);
      }
      ctx.globalAlpha = 1;
    }

    function loop(now: number) {
      draw(now);
      frame = requestAnimationFrame(loop);
    }
    const isMoving = () => frame !== 0;
    function play(shouldMove: boolean) {
      cancelAnimationFrame(frame);
      frame = 0;
      if (shouldMove && !isStill) frame = requestAnimationFrame(loop);
    }

    const resizing = new ResizeObserver(([entry]) => {
      size = entry.contentRect.width;
      scale = Math.min(2, devicePixelRatio);
      element.width = element.height = Math.round(size * scale);
      if (!isMoving()) draw(performance.now());
    });
    resizing.observe(element);
    const watching = new IntersectionObserver(([entry]) => play(entry.isIntersecting));
    watching.observe(element);

    function grab(event: PointerEvent) {
      grabbedAt = event.clientX;
      element.setPointerCapture(event.pointerId);
    }
    function drag(event: PointerEvent) {
      if (grabbedAt === null) return;
      dragged += (event.clientX - grabbedAt) / (size * 0.4);
      grabbedAt = event.clientX;
      if (!isMoving()) draw(performance.now());
    }
    const drop = () => (grabbedAt = null);
    element.addEventListener("pointerdown", grab);
    element.addEventListener("pointermove", drag);
    element.addEventListener("pointerup", drop);
    element.addEventListener("pointercancel", drop);

    return () => {
      play(false);
      resizing.disconnect();
      watching.disconnect();
      element.removeEventListener("pointerdown", grab);
      element.removeEventListener("pointermove", drag);
      element.removeEventListener("pointerup", drop);
      element.removeEventListener("pointercancel", drop);
    };
  }, []);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      className={`aspect-square touch-pan-y cursor-grab active:cursor-grabbing ${className ?? ""}`}
    />
  );
}
