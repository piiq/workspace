import { useId, useLayoutEffect, useRef } from "react";
import { paintChartCrosshair } from "./ChartCrosshair";
import type { Box, ChartScene, Primitive, SceneMark } from "./scene";
import { textLineOffsets } from "./scene";
import { chartInteractionColors } from "./theme-colors";
import type { ChartFont } from "./types";

const images = new Map<string, Promise<HTMLImageElement | undefined>>();
function loadImage(url: string) {
  let pending = images.get(url);
  if (!pending) {
    pending = new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => resolve(image);
      image.onerror = () => resolve(undefined);
      image.src = url;
    });
    images.set(url, pending);
  }
  return pending;
}

function drawNode(ctx: CanvasRenderingContext2D, node: Primitive) {
  ctx.save();
  if (node.clip) {
    ctx.beginPath();
    ctx.rect(node.clip.x, node.clip.y, node.clip.width, node.clip.height);
    ctx.clip();
  }
  if (node.kind === "text") {
    ctx.font = `${node.font.fontStyle ?? "normal"} ${node.font.fontWeight ?? 400} ${node.font.fontSize}px ${node.font.fontFamily}`;
    ctx.fillStyle = node.font.color;
    ctx.globalAlpha = node.opacity ?? 1;
    ctx.textAlign = node.align;
    ctx.textBaseline = node.baseline;
    ctx.translate(node.x, node.y);
    if (node.rotation) ctx.rotate((node.rotation * Math.PI) / 180);
    for (const line of textLineOffsets(node)) ctx.fillText(line.text, 0, line.offset);
    ctx.restore();
    return;
  }
  if (node.transform) {
    const matrix = node.transform
      .match(/matrix\(([^)]+)\)/)?.[1]
      .split(/[ ,]+/)
      .map(Number);
    if (matrix?.length === 6)
      ctx.transform(...(matrix as [number, number, number, number, number, number]));
  }
  const p = node.paint;
  const path = new Path2D(node.d);
  if (p.shadow) {
    ctx.shadowColor = p.shadow.color;
    ctx.shadowBlur = p.shadow.blur;
    ctx.shadowOffsetX = p.shadow.x;
    ctx.shadowOffsetY = p.shadow.y;
  }
  if (p.fill || p.gradient) {
    ctx.globalAlpha = p.fillOpacity ?? 1;
    if (p.gradient) {
      const gradient = ctx.createLinearGradient(
        p.gradient.x1,
        p.gradient.y1,
        p.gradient.x2,
        p.gradient.y2,
      );
      for (const stop of p.gradient.stops)
        gradient.addColorStop(stop.offset, stop.color);
      ctx.fillStyle = gradient;
    } else ctx.fillStyle = p.fill!;
    ctx.fill(path);
  }
  ctx.shadowColor = "transparent";
  if (p.stroke && p.strokeWidth) {
    ctx.globalAlpha = p.strokeOpacity ?? 1;
    ctx.strokeStyle = p.stroke;
    ctx.lineWidth = p.strokeWidth;
    ctx.setLineDash(p.dash ?? []);
    ctx.lineDashOffset = p.dashOffset ?? 0;
    ctx.stroke(path);
  }
  ctx.restore();
}
export function SceneView({
  scene,
  label,
  onHover,
  onLeave,
  onClick,
  onReady,
}: {
  scene: ChartScene;
  label: string;
  onHover: (mark: SceneMark, event: React.PointerEvent) => void;
  onLeave: () => void;
  onClick: (mark: SceneMark) => void;
  onReady?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const highlight = useRef<HTMLCanvasElement>(null);
  const ready = useRef(onReady);
  const previousAnimation = useRef<ChartScene["animation"]>();
  const hitLayer = useRef<SVGSVGElement>(null);
  const hitBounds = useRef<
    { index: number; x: number; y: number; width: number; height: number }[]
  >([]);
  const clipPrefix = useId().replace(/:/g, "");
  ready.current = onReady;
  useLayoutEffect(() => {
    hitBounds.current = [
      ...hitLayer.current!.querySelectorAll<SVGPathElement>("[data-scene-mark]"),
    ].map((path) => {
      const box = path.getBBox();
      const matrix = path.getCTM()!;
      const a = new DOMPoint(box.x, box.y).matrixTransform(matrix);
      const b = new DOMPoint(box.x + box.width, box.y + box.height).matrixTransform(
        matrix,
      );
      return {
        index: Number(path.dataset.sceneMark),
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        width: Math.abs(b.x - a.x),
        height: Math.abs(b.y - a.y),
      };
    });
    const el = canvas.current!;
    Object.assign(el.parentElement!, { __scene: scene });
    const ratio = devicePixelRatio || 1;
    const config = scene.animation;
    const previous = previousAnimation.current;
    previousAnimation.current = config;
    const dataUpdate =
      config?.type === previous?.type &&
      previous?.rows.length &&
      config?.rows !== previous?.rows;
    const animate =
      config?.enabled &&
      !dataUpdate &&
      scene.nodes.some((node) => node.motion) &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches;
    let active = true;
    let frame = 0;
    const paint = (image?: HTMLImageElement) => {
      if (!active) return;
      el.width = Math.round(scene.width * ratio);
      el.height = Math.round(scene.height * ratio);
      const ctx = el.getContext("2d")!;
      ctx.scale(ratio, ratio);
      const render = (elapsed = Number.POSITIVE_INFINITY) => {
        ctx.clearRect(0, 0, scene.width, scene.height);
        if (scene.background) {
          ctx.fillStyle = scene.background;
          ctx.fillRect(0, 0, scene.width, scene.height);
        }
        if (image && scene.backgroundImage) {
          const settings = scene.backgroundImage;
          const width = settings.width ?? scene.width;
          const height = settings.height ?? scene.height;
          const x =
            settings.left ??
            (settings.right === undefined ? 0 : scene.width - settings.right - width);
          const y =
            settings.top ??
            (settings.bottom === undefined
              ? 0
              : scene.height - settings.bottom - height);
          ctx.save();
          ctx.globalAlpha = settings.opacity ?? 1;
          ctx.drawImage(image, x, y, width, height);
          ctx.restore();
        }
        for (const node of scene.nodes)
          drawNode(
            ctx,
            Number.isFinite(elapsed) && node.motion ? node.motion(elapsed) : node,
          );
      };
      const done = () => {
        render();
        delete el.dataset.animationProgress;
        el.dataset.ready = "true";
        ready.current?.();
      };
      if (!animate || !config || config.duration <= 0) {
        done();
        return;
      }
      const duration = config.duration;
      const phases = ["radarLine", "radarArea"].includes(config.type)
        ? 1.25
        : ["sunburst", "pyramid"].includes(config.type)
          ? 0.5
          : 1;
      const started = performance.now();
      el.dataset.ready = "false";
      const tick = (time: number) => {
        if (!active) return;
        const elapsed = (time - started) / duration;
        if (elapsed >= phases) {
          done();
          return;
        }
        el.dataset.animationProgress = String(elapsed);
        render(elapsed);
        frame = requestAnimationFrame(tick);
      };
      tick(started);
    };
    const settings = scene.backgroundImage;
    if (settings?.enabled && settings.url) void loadImage(settings.url).then(paint);
    else paint();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [scene]);
  const show = (event: React.PointerEvent) => {
    if (event.currentTarget.closest("[data-scene-dragging=true]")) return;
    const target = (event.target as Element).closest<SVGPathElement>(
      "[data-scene-mark]",
    );
    let chosen = target
      ? hitBounds.current[Number(target.dataset.sceneHit)]
      : undefined;
    let index = (event.target as Element).closest<SVGPathElement>("[data-scene-mark]")
      ?.dataset.sceneMark;
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const p = scene.plot;
    const inside = x >= p.x && x <= p.x + p.width && y >= p.y && y <= p.y + p.height;
    if (index === undefined && inside && scene.interaction?.nearest !== "exact") {
      let best = Number.POSITIVE_INFINITY;
      let secondary = Number.POSITIVE_INFINITY;
      for (const hit of hitBounds.current) {
        const dx = Math.max(hit.x - x, x - hit.x - hit.width, 0);
        const dy = Math.max(hit.y - y, y - hit.y - hit.height, 0);
        const item = Math.hypot(dx, dy);
        const category = Math.abs(
          scene.interaction?.horizontal
            ? y - hit.y - hit.height / 2
            : x - hit.x - hit.width / 2,
        );
        const distance = scene.interaction?.nearest === "category" ? category : item;
        if (distance < best || (distance === best && item < secondary)) {
          best = distance;
          secondary = item;
          index = String(hit.index);
          chosen = hit;
        }
      }
    }
    const mark = index === undefined ? undefined : scene.marks[Number(index)];
    const el = highlight.current!;
    const ratio = devicePixelRatio || 1;
    el.width = Math.round(scene.width * ratio);
    el.height = Math.round(scene.height * ratio);
    if (!mark) {
      onLeave();
      return;
    }
    const ctx = el.getContext("2d")!;
    ctx.scale(ratio, ratio);
    const crosshair = scene.interaction?.crosshair;
    if (crosshair && inside) {
      const px = crosshair.snap && chosen ? chosen.x + chosen.width / 2 : x;
      const py = crosshair.snap && chosen ? chosen.y + chosen.height / 2 : y;
      paintChartCrosshair(ctx, {
        plot: p,
        point: { x: px, y: py },
        settings: crosshair,
        labels: crosshair.labels(mark, { x: px, y: py }),
      });
    }

    for (const node of scene.nodes)
      if (
        node.kind === "path" &&
        node.mark === Number(index) &&
        mark.detail?.highlightEnabled !== false
      )
        drawNode(ctx, {
          ...node,
          paint: {
            ...node.paint,
            fill:
              mark.detail?.highlightFill === false
                ? node.paint.fill
                : chartInteractionColors.zoomFill,
            fillOpacity: 1,
            stroke: chartInteractionColors.zoomStroke,
            strokeWidth: 2,
            strokeOpacity: 1,
            shadow: undefined,
          },
        });
    const legend = mark.detail?.gradientLegend as
      | {
          x: number;
          y: number;
          length: number;
          vertical: boolean;
          reverse: boolean;
          min: number;
          max: number;
          font: ChartFont;
          color: string;
        }
      | undefined;
    const value = mark.detail?.colorValue;
    if (legend && value != null && Number.isFinite(Number(value))) {
      const ratio =
        legend.min === legend.max
          ? 0.5
          : (Number(value) - legend.min) / (legend.max - legend.min);
      const coordinate =
        (legend.vertical !== legend.reverse ? 1 - ratio : ratio) * legend.length;
      const size = legend.font.fontSize;
      ctx.save();
      ctx.translate(
        legend.x + (legend.vertical ? -size / 2 : coordinate),
        legend.y + (legend.vertical ? coordinate : -size / 2),
      );
      ctx.rotate(legend.vertical ? Math.PI / 2 : Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, -size / 2);
      ctx.lineTo(size / 2, size * 0.37);
      ctx.lineTo(-size / 2, size * 0.37);
      ctx.closePath();
      ctx.fillStyle = legend.color;
      ctx.fill();
      ctx.restore();
    }
    onHover(mark, event);
  };
  const clips = new Map<Box, string>();
  for (const node of scene.nodes)
    if (node.clip && !clips.has(node.clip))
      clips.set(node.clip, `${clipPrefix}-${clips.size}`);
  return (
    <div
      className="workspace-chart-scene"
      role="img"
      aria-label={label}
      onPointerMove={show}
      onPointerLeave={() => {
        const el = highlight.current!;
        el.getContext("2d")?.clearRect(0, 0, el.width, el.height);
        onLeave();
      }}
    >
      <canvas
        ref={canvas}
        style={{ width: scene.width, height: scene.height }}
        aria-hidden="true"
        tabIndex={-1}
      />
      <canvas
        ref={highlight}
        className="workspace-chart-scene-highlight"
        style={{ width: scene.width, height: scene.height }}
        aria-hidden="true"
        tabIndex={-1}
      />
      <svg
        ref={hitLayer}
        width={scene.width}
        height={scene.height}
        viewBox={`0 0 ${scene.width} ${scene.height}`}
        className="workspace-chart-scene-hit"
        aria-hidden="true"
      >
        <defs>
          {[...clips].map(([box, id]) => (
            <clipPath id={id} key={id}>
              <rect {...box} />
            </clipPath>
          ))}
        </defs>
        {scene.nodes
          .filter(
            (node): node is Extract<Primitive, { kind: "path" }> =>
              node.kind === "path" && node.mark !== undefined,
          )
          .map((node, index) => (
            <path
              key={index}
              data-scene-mark={node.mark}
              data-scene-hit={index}
              d={node.d}
              transform={node.transform}
              clipPath={node.clip ? `url(#${clips.get(node.clip)})` : undefined}
              fill="transparent"
              stroke="transparent"
              strokeWidth={Math.max(8, node.paint.strokeWidth ?? 0)}
              onClick={() => onClick(scene.marks[node.mark!])}
            />
          ))}
      </svg>
    </div>
  );
}
