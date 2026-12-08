// Vector coordinates preserve the original Workspace gallery artwork; Canvas2D paints the assets.
import { useEffect, useRef } from "react";
import { chartPalette, chartStrokes, lightChartStrokes } from "./model";
import stockPalettes from "./stock-palettes.json";
import {
  chartColors,
  galleryGradientEndpoints,
  stockChartColors,
} from "./theme-colors";
import type { ChartModel, ChartType } from "./types";
import { chartTypes } from "./types";

type Shape = {
  type: "group" | "line" | "path";
  props: Record<string, any>;
  children?: Shape[];
  clipRect?: { x: number; y: number; width: number; height: number };
  path?: { commands: number[]; params: number[] };
  lineDash?: number[];
};
let geometry: Promise<Record<string, Record<string, Shape>>> | undefined;
const groups: [string, ChartType[]][] = [
  ["Column", ["groupedColumn", "stackedColumn", "normalizedColumn"]],
  ["Bar", ["groupedBar", "stackedBar", "normalizedBar"]],
  ["Pie", ["pie", "donut"]],
  ["Line", ["line", "stackedLine", "normalizedLine"]],
  ["Area", ["area", "stackedArea", "normalizedArea"]],
  ["X Y (Scatter)", ["scatter", "bubble"]],
  ["Polar", ["radarLine", "radarArea", "nightingale", "radialColumn", "radialBar"]],
  ["Statistical", ["boxPlot", "histogram", "rangeBar", "rangeArea"]],
  ["Hierarchical", ["treemap", "sunburst"]],
  ["Specialized", ["heatmap", "waterfall"]],
  ["Funnel", ["funnel", "coneFunnel", "pyramid"]],
  ["Combination", ["columnLineCombo", "areaColumnCombo"]],
];
const geometryKey = (type: ChartType) =>
  (
    ({
      donut: "Donut",
      columnLineCombo: "Column & Line",
      areaColumnCombo: "Area & Column",
    }) as Partial<Record<ChartType, string>>
  )[type] ?? chartTypes.find(([value]) => value === type)![1];
function Thumbnail({ type, model }: { type: ChartType; model: ChartModel }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const palette = model.options!.palette;
  const strokes = model.options!.strokes;
  const scheme =
    model.chartThemeName?.includes("light") ||
    (!model.chartThemeName &&
      model.options!.background === chartColors.light.background)
      ? "light"
      : "dark";
  useEffect(() => {
    let disposed = false;
    geometry ??= fetch("/charts/thumbnails.json").then((response) => {
      if (!response.ok)
        throw new Error("Chart gallery thumbnails could not be loaded.");
      return response.json();
    });
    void geometry.then((data) => {
      if (disposed || !canvas.current) return;
      const ratio = devicePixelRatio || 1;
      canvas.current.width = 58 * ratio;
      canvas.current.height = 58 * ratio;
      const ctx = canvas.current.getContext("2d")!;
      ctx.scale(ratio, ratio);
      const colorContext = document.createElement("canvas").getContext("2d")!;
      const channels = (color: string) => {
        colorContext.clearRect(0, 0, 1, 1);
        colorContext.fillStyle = color;
        colorContext.fillRect(0, 0, 1, 1);
        return [...colorContext.getImageData(0, 0, 1, 1).data];
      };
      const sourceGradient = Array.from(
        { length: 9 },
        (_, index) =>
          `rgb(${galleryGradientEndpoints.start.map((value, channel) => Math.min(255, Math.max(0, Math.round(value + (galleryGradientEndpoints.end[channel] - value) * index * 0.2)))).join(", ")})`,
      );
      const gradient =
        model.profile === "stock" ? stockPalettes.default.divergingColors : palette;
      const gradientStart = channels(gradient[0]);
      const gradientEnd = channels(gradient[1] ?? gradient[0]);
      const color = (value: string, kind: "fill" | "stroke") => {
        if (
          model.profile === "stock" &&
          kind === "stroke" &&
          ["treemap", "heatmap"].includes(type)
        )
          return stockChartColors.hierarchyStroke;
        const gradientIndex = type === "heatmap" ? sourceGradient.indexOf(value) : -1;
        if (gradientIndex >= 0) {
          const result = gradientStart.map((value, channel) =>
            Math.min(
              255,
              Math.max(
                0,
                Math.round(
                  value + (gradientEnd[channel] - value) * gradientIndex * 0.2,
                ),
              ),
            ),
          );
          return `rgba(${result.slice(0, 3).join(", ")},${result[3] / 255})`;
        }
        const index = chartPalette.indexOf(value);
        if (index >= 0) {
          const fill = palette[index % palette.length];
          if (model.profile === "stock" && type === "boxPlot" && kind === "fill") {
            const a = channels(fill);
            const b = channels(stockChartColors.boxPlotBlend);
            return `rgb(${a
              .slice(0, 3)
              .map((value, channel) =>
                Math.round(
                  ((value / 255) * (1 - 0.7) + (b[channel] / 255) * 0.7) * 255,
                ),
              )
              .join(", ")})`;
          }
          if (model.profile === "stock" && type === "waterfall" && index < 2) {
            const item = stockPalettes.default[index ? "altDown" : "altUp"];
            return item?.[kind] ?? fill;
          }
          return fill;
        }
        const strokeIndex = (
          scheme === "light" ? lightChartStrokes : chartStrokes
        ).indexOf(value);
        if (
          model.profile === "stock" &&
          type === "waterfall" &&
          strokeIndex >= 0 &&
          strokeIndex < 2
        ) {
          const item = stockPalettes.default[strokeIndex ? "altDown" : "altUp"];
          return item?.stroke ?? strokes[strokeIndex % strokes.length];
        }
        return strokeIndex < 0 ? value : strokes[strokeIndex % strokes.length];
      };
      const draw = (node: Shape) => {
        const p = node.props;
        if (p.visible === false) return;
        ctx.save();
        ctx.globalAlpha *= p.opacity ?? 1;
        ctx.translate(p.translationX ?? 0, p.translationY ?? 0);
        if (p.rotation) {
          ctx.translate(p.rotationCenterX ?? 0, p.rotationCenterY ?? 0);
          ctx.rotate(p.rotation);
          ctx.translate(-(p.rotationCenterX ?? 0), -(p.rotationCenterY ?? 0));
        }
        ctx.translate(p.scalingCenterX ?? 0, p.scalingCenterY ?? 0);
        ctx.scale(p.scalingX ?? 1, p.scalingY ?? 1);
        ctx.translate(-(p.scalingCenterX ?? 0), -(p.scalingCenterY ?? 0));
        if (node.clipRect) {
          const r = node.clipRect;
          ctx.beginPath();
          ctx.rect(r.x, r.y, r.width, r.height);
          ctx.clip();
        }
        if (node.type === "group") for (const child of node.children ?? []) draw(child);
        else {
          ctx.beginPath();
          if (node.type === "line") {
            let { x1, y1, x2, y2 } = p;
            const snap = (value: number) =>
              Math.round(value * ratio) / ratio +
              (Math.trunc((p.strokeWidth ?? 1) * ratio) % 2) / (ratio * 2);
            if (x1 === x2) x1 = x2 = snap(x1);
            else if (y1 === y2) y1 = y2 = snap(y1);
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
          } else if (node.path) {
            let offset = 0;
            for (const command of node.path.commands) {
              const values = node.path.params;
              if (command === 0) {
                ctx.moveTo(values[offset], values[offset + 1]);
                offset += 2;
              } else if (command === 1) {
                ctx.lineTo(values[offset], values[offset + 1]);
                offset += 2;
              } else if (command === 2) {
                ctx.bezierCurveTo(
                  ...(values.slice(offset, offset + 6) as [
                    number,
                    number,
                    number,
                    number,
                    number,
                    number,
                  ]),
                );
                offset += 6;
              } else ctx.closePath();
            }
          }
          if (p.fill) {
            ctx.save();
            ctx.globalAlpha *= p.fillOpacity ?? 1;
            ctx.fillStyle = color(p.fill, "fill");
            ctx.fill();
            ctx.restore();
          }
          if (p.stroke && p.strokeWidth) {
            ctx.save();
            ctx.globalAlpha *= p.strokeOpacity ?? 1;
            ctx.strokeStyle = color(p.stroke, "stroke");
            ctx.lineWidth = p.strokeWidth;
            ctx.lineCap = p.lineCap ?? "butt";
            ctx.setLineDash(node.lineDash ?? []);
            ctx.lineDashOffset = p.lineDashOffset ?? 0;
            ctx.stroke();
            ctx.restore();
          }
        }
        ctx.restore();
      };
      draw(data[scheme][geometryKey(type)]);
      canvas.current.dataset.ready = "true";
    });
    return () => {
      disposed = true;
    };
  }, [
    type,
    scheme,
    palette,
    strokes,
    model.profile,
    model.options!.themeParams,
    model.options!.background,
  ]);
  return (
    <canvas
      ref={canvas}
      width={58}
      height={58}
      style={{ width: 58, height: 58 }}
      aria-hidden="true"
      tabIndex={-1}
    />
  );
}
export function ChartGallery({
  model,
  change,
}: {
  model: ChartModel;
  change: (type: ChartType) => void;
}) {
  return (
    <div className="workspace-chart-gallery">
      {groups.map(([name, originalTypes]) => {
        const types =
          name === "Combination" &&
          (model.savedCustomSeriesChartTypes?.length ||
            model.chartType === "customCombo")
            ? [...originalTypes, "customCombo" as const]
            : originalTypes;
        return (
          <section key={name}>
            <h4>{name}</h4>
            <div>
              {types.map((type) => (
                <button
                  type="button"
                  title={geometryKey(type)}
                  aria-label={geometryKey(type)}
                  aria-pressed={model.chartType === type}
                  key={type}
                  onClick={() => change(type)}
                >
                  <Thumbnail type={type} model={model} />
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
