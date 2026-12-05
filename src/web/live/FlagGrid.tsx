import { useEffect, useRef } from "react";

const PERIOD = 0.6;
const TRAVEL = 1.92;
const DELAY = 0.4;
const MAX = 1.55;
const MIN = 0.3;

export const FlagGrid = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const banner = canvas.parentElement!;
    const ctx = canvas.getContext("2d")!;
    let cols = 0;
    let bg = "";
    let pulse = "";
    let drawn = NaN;
    let frame = 0;
    const square = (
      x: number,
      y: number,
      w: number,
      h: number,
      light: number,
    ) => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = light;
      ctx.fillStyle = pulse;
      ctx.fillRect(x, y, w, h);
    };
    const draw = (t: number) => {
      const { width, height } = canvas;
      const half = cols / 2;
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "rgb(0 0 0 / 0.15)";
      ctx.fillRect(0, 0, width, height);
      for (let c = 0; c < cols; c++) {
        const reach =
          (TRAVEL * Math.max(0, Math.abs(c + 0.5 - half) - 0.5)) / (half - 1) ||
          0;
        const u =
          t < reach
            ? -1
            : Math.min(1, (reach + ((t - reach) % PERIOD)) / (TRAVEL + PERIOD));
        const scale = u < 0 ? 1 : MIN + (MAX - MIN) * (1 - u) ** 2;
        const x0 = Math.round((c * width) / cols);
        const x1 = Math.round(((c + 1) * width) / cols);
        for (let r = 0; r < 4; r++) {
          const y0 = Math.round((r * height) / 4);
          const y1 = Math.round(((r + 1) * height) / 4);
          const side = (Math.min(x1 - x0, y1 - y0) - devicePixelRatio) * scale;
          const w = Math.min(x1 - x0, side);
          const h = Math.min(y1 - y0, side);
          square((x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h, u < 0 ? 0 : 1 - u);
        }
      }
    };
    const resize = () => {
      const width = banner.getBoundingClientRect().width;
      const style = getComputedStyle(banner);
      cols = Math.max(2, Math.round(width / 8));
      canvas.style.aspectRatio = `${cols} / 4`;
      canvas.width = Math.round(width * devicePixelRatio);
      canvas.height = Math.round(((width * 4) / cols) * devicePixelRatio);
      bg = style.backgroundColor;
      pulse = style.getPropertyValue("--pulse");
      drawn = NaN;
    };
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const t = Number(canvas.getAnimations()[0]?.currentTime ?? 0);
      if (t !== drawn) draw((drawn = t) / 1000 - DELAY);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(banner);
    tick();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return <canvas ref={ref} className="flag-grid" aria-hidden />;
};
