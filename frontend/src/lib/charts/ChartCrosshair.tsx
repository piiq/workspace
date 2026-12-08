import { useLayoutEffect, useRef } from "react";
import type { Box } from "./scene";
import type { ChartFont } from "./types";

export type ChartCrosshairStyle = {
  x: boolean;
  y: boolean;
  snap: boolean;
  label: boolean;
  color: string;
  xPosition?: string;
  yPosition?: string;
  labelBackground?: string;
  labelColor?: string;
  background: string;
  foreground: string;
  font: ChartFont;
};
export type ChartCrosshairInput = {
  plot: Box;
  point: { x: number; y: number };
  settings: ChartCrosshairStyle;
  labels: [string, string];
};
export function paintChartCrosshair(
  ctx: CanvasRenderingContext2D,
  { plot: p, point, settings: s, labels }: ChartCrosshairInput,
) {
  const x = p.x + Math.floor(point.x - p.x),
    y = p.y + Math.floor(point.y - p.y);
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.width, p.height);
  ctx.clip();
  ctx.beginPath();
  if (s.x) {
    ctx.moveTo(x, p.y);
    ctx.lineTo(x, p.y + p.height);
  }
  if (s.y) {
    ctx.moveTo(p.x, y);
    ctx.lineTo(p.x + p.width, y);
  }
  ctx.strokeStyle = s.color;
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 6]);
  ctx.stroke();
  ctx.restore();
  if (!s.label) return;
  ctx.save();
  ctx.font = `${s.font.fontWeight ?? 400} ${s.font.fontSize}px ${s.font.fontFamily}`;
  for (const [enabled, text, axis] of [
    [s.x, labels[0], "x"],
    [s.y, labels[1], "y"],
  ] as const) {
    if (!enabled) continue;
    const width = ctx.measureText(text).width + 16,
      left = Math.floor(
        axis === "x"
          ? x - width / 2
          : s.yPosition === "right"
            ? p.x + p.width + 2
            : p.x - width - 2,
      ),
      top = Math.floor(
        axis === "x"
          ? s.xPosition === "top"
            ? p.y - 27
            : p.y + p.height + 7
          : y - 10,
      );
    ctx.fillStyle =
      s.labelBackground ??
      `color-mix(in srgb, ${s.background} 35%, ${s.foreground} 65%)`;
    ctx.beginPath();
    ctx.roundRect(left, top, width, 20, 2);
    ctx.fill();
    ctx.fillStyle = s.labelColor ?? s.background;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, left + 8, top + 10);
  }
  ctx.restore();
}
export function ChartCrosshair({
  width,
  height,
  input,
}: {
  width: number;
  height: number;
  input?: ChartCrosshairInput;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = canvas.current!,
      ratio = devicePixelRatio || 1;
    el.width = Math.round(width * ratio);
    el.height = Math.round(height * ratio);
    const ctx = el.getContext("2d")!;
    ctx.scale(ratio, ratio);
    if (input) paintChartCrosshair(ctx, input);
  }, [width, height, input]);
  return (
    <canvas
      ref={canvas}
      className="workspace-chart-crosshair"
      aria-hidden="true"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        pointerEvents: "none",
        zIndex: 2,
      }}
    />
  );
}
