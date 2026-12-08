import { useLayoutEffect, useRef, useState } from "react";
import "./ChartLegend.css";
import { transposeChartRows } from "./data";
import { legendGridLayout, type LegendPage } from "./legend-layout";
import { columnLabel } from "./model";
import { markerPath, rectPath, type ChartScene } from "./scene";
import type { ChartColumn, ChartModel, ChartOptions, ChartRow } from "./types";

export type ChartLegendItem = {
  field: string;
  index?: number;
  label: string;
  fill: string;
  stroke: string;
  fillOpacity: number;
  strokeOpacity: number;
  strokeWidth: number;
  lineStroke: string;
  lineWidth: number;
  lineDash: number[];
  markerEnabled: boolean;
  markerShape?: string;
  lineEnabled: boolean;
  visible: boolean;
  toggleable: boolean;
};
const lineTypes = new Set([
  "line",
  "stackedLine",
  "normalizedLine",
  "area",
  "stackedArea",
  "normalizedArea",
  "rangeArea",
  "radarLine",
  "radarArea",
]);
const noLegend = new Set([
  "histogram",
  "heatmap",
  "treemap",
  "sunburst",
  "funnel",
  "coneFunnel",
  "pyramid",
]);
function colorMix(fill: string, background: string, ratio: number) {
  const parse = (value: string) => {
    const color = /^#([\da-f]{6})$/i.exec(value)?.[1];
    return color
      ? [0, 2, 4].map((index) =>
          Number.parseInt(color.slice(index, index + 2), 16),
        )
      : undefined;
  };
  const a = parse(fill),
    b = parse(background),
    backgroundRatio = 1 - ratio;
  return a && b
    ? `#${a
        .map((value, index) =>
          Math.round(
            ((value / 255) * (1 - backgroundRatio) +
              (b[index] / 255) * backgroundRatio) *
              255,
          )
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")}`
    : fill;
}
export function deriveChartLegendItems(
  model: ChartModel,
  data: ChartRow[],
  columns: ChartColumn[],
  _presentation?: string,
): ChartLegendItem[] {
  if (model.switchCategorySeries) {
    const projected = transposeChartRows(data, model);
    model = { ...projected.model, switchCategorySeries: false };
    data = projected.rows;
  }
  const type = model.chartType,
    options = model.options!,
    fields = model.series ?? [];
  if (
    !data.length ||
    !fields.length ||
    (noLegend.has(type) &&
      !(type === "histogram" && options.legend.enabledExplicit))
  )
    return [];
  const item = (
    field: string,
    index: number,
    label = (options.series[field] as { name?: string } | undefined)?.name ??
      (fields.length === 1 ? model.seriesContext : undefined) ??
      columnLabel(columns, field),
    seriesType: string = type,
  ): ChartLegendItem => {
    const style = options.series[field],
      fill = style?.fill ?? options.palette[index % options.palette.length],
      stroke =
        style?.stroke ??
        options.strokes[index % options.strokes.length] ??
        fill,
      lineEnabled = lineTypes.has(seriesType),
      area = ["area", "stackedArea", "normalizedArea"].includes(seriesType),
      markerEnabled =
        area || seriesType === "rangeArea" || !lineEnabled || !!style?.markers;
    return {
      field,
      label,
      fill:
        seriesType === "boxPlot"
          ? colorMix(fill, options.background, 0.3)
          : fill,
      stroke: seriesType === "nightingale" ? options.background : stroke,
      fillOpacity: ["rangeArea", "radarLine", "radarArea"].includes(seriesType)
        ? 1
        : (style?.fillOpacity ?? (area ? 0.8 : 1)),
      strokeOpacity: style?.strokeOpacity ?? 1,
      strokeWidth:
        seriesType === "boxPlot"
          ? Math.min(2, style?.strokeWidth ?? 2)
          : seriesType === "rangeArea"
            ? Math.min(2, style?.markerStrokeWidth ?? 2)
            : seriesType === "nightingale"
              ? (style?.strokeWidth ?? 1)
              : 0,
      lineStroke: [
        "line",
        "stackedLine",
        "normalizedLine",
        "radarLine",
      ].includes(seriesType)
        ? (style?.stroke ?? fill)
        : stroke,
      lineWidth: Math.min(2, style?.strokeWidth ?? (area ? 0 : 2)),
      lineDash:
        style?.lineDashLength !== undefined
          ? [style.lineDashLength]
          : style?.lineDash === "dash"
            ? [6, 3]
            : style?.lineDash === "dot"
              ? [2, 2]
              : [],
      markerEnabled,
      markerShape:
        model.profile === "stock" &&
        (lineEnabled || ["scatter", "bubble"].includes(seriesType))
          ? (style?.markerShape ?? "circle")
          : "square",
      lineEnabled,
      visible: style?.visible !== false,
      toggleable: true,
    };
  };
  if (type === "waterfall")
    return ["Positive", "Negative"].map((label, index) => ({
      ...item(fields[0], index, label),
      fill: options.palette[index % options.palette.length],
      stroke: options.strokes[index % options.strokes.length],
      visible: true,
      toggleable: false,
    }));
  if (type === "pie" || type === "donut")
    return (type === "pie" ? fields.slice(0, 1) : fields).flatMap((field) =>
      data.map((row, index) => ({
        ...item(
          field,
          index,
          `${type === "donut" && fields.length > 1 ? `${columnLabel(columns, field)} - ` : ""}${String(row[model.category!] ?? index + 1)}`,
        ),
        index,
        fill: options.palette[index % options.palette.length],
        stroke: options.strokes[index % options.strokes.length],
        visible: !options.hiddenItems.includes(`${field}:${index}`),
      })),
    );
  if (type === "scatter" || type === "bubble") {
    const result: ChartLegendItem[] = [],
      stride = type === "bubble" ? 3 : 2;
    let offset = model.paired === false ? 1 : 0;
    while (
      offset + (type === "bubble" ? 1 : model.paired === false ? 0 : 1) <
      fields.length
    ) {
      const x = fields[model.paired === false ? 0 : offset],
        y = fields[model.paired === false ? offset : offset + 1];
      result.push(
        item(
          y,
          result.length,
          `${columnLabel(columns, y)} vs ${columnLabel(columns, x)}`,
        ),
      );
      offset += model.paired === false ? stride - 1 : stride;
    }
    return result;
  }
  return fields.map((field, index) => {
    const seriesType =
      model.seriesChartTypes?.find((value) => value.colId === field)
        ?.chartType ??
      (type === "columnLineCombo"
        ? index < Math.ceil(fields.length / 2)
          ? "groupedColumn"
          : "line"
        : type === "areaColumnCombo"
          ? index < Math.ceil(fields.length / 2)
            ? "stackedArea"
            : "groupedColumn"
          : type === "customCombo"
            ? "line"
            : type);
    return item(field, index, undefined, seriesType);
  });
}
type Placement = {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
};
export type ChartLegendLayout = {
  scene: ChartScene;
  items: Placement[];
  pages: LegendPage[];
  page: number;
  reservation: number;
  pagination?: { x: number; y: number; width: number; height: number };
};
export function layoutChartLegend(
  items: ChartLegendItem[],
  options: ChartOptions["legend"],
  padding: ChartOptions["padding"],
  width: number,
  height: number,
  currentPage = 0,
  themeParams: Record<string, unknown> = {},
): ChartLegendLayout {
  const ctx = document.createElement("canvas").getContext("2d")!,
    font = options.font,
    vertical = options.position === "left" || options.position === "right",
    availableWidth = Math.max(1, width - padding.left - padding.right),
    availableHeight = Math.max(1, height - padding.top - padding.bottom),
    aspect = availableWidth / availableHeight,
    maxWidth = vertical
      ? Math.round(
          availableWidth * (aspect > 1 ? Math.min(0.5, 0.25 * aspect) : 0.25),
        )
      : availableWidth,
    maxHeight = options.maxHeight
      ? Math.min(options.maxHeight, availableHeight)
      : vertical
        ? availableHeight
        : Math.round(
            availableHeight * (aspect < 1 ? Math.min(0.5, 0.2 / aspect) : 0.2),
          ),
    symbolWidth = Math.max(
      ...items.map((item) =>
        item.lineEnabled ? 25 : item.markerEnabled ? options.markerSize : 0,
      ),
      0,
    );
  ctx.font = `${font.fontStyle ?? "normal"} ${font.fontWeight ?? 400} ${font.fontSize}px ${font.fontFamily}`;
  ctx.textBaseline = "middle";
  const measure = (value: string) => ctx.measureText(value),
    labels = items.map((item) => {
      let text = item.label.replace(/\r?\n/g, " ");
      const max =
        maxWidth * 0.8 -
        options.itemPaddingX -
        symbolWidth -
        options.markerPadding;
      if (measure(text).width > max) {
        while (text && measure(`${text}…`).width > max)
          text = text.slice(0, -1);
        text += "…";
      }
      return text;
    }),
    measures = labels.map(measure),
    boxes = measures.map((m, index) => ({
      width: symbolWidth + options.markerPadding + m.width,
      height:
        Math.max(
          items[index].markerEnabled ? options.markerSize / 2 : 0,
          m.actualBoundingBoxAscent - 1,
        ) +
        Math.max(
          items[index].markerEnabled ? options.markerSize / 2 : 0,
          m.actualBoundingBoxDescent + 1,
        ),
    }));
  let grid = legendGridLayout({
      orientation: vertical ? "vertical" : "horizontal",
      bboxes: boxes,
      maxWidth,
      maxHeight,
      itemPaddingX: options.itemPaddingX,
      itemPaddingY: options.itemPaddingY,
    }),
    pagerWidth = 0;
  if (grid.pages.length > 1) {
    for (const _ of [0, 1, 2]) {
      ctx.font = `12px ${font.fontFamily}`;
      pagerWidth =
        ctx.measureText(
          `${Math.min(currentPage + 1, grid.pages.length)} / ${grid.pages.length}`,
        ).width + 40;
      grid = legendGridLayout({
        orientation: vertical ? "vertical" : "horizontal",
        bboxes: boxes,
        maxWidth: maxWidth - (vertical ? 0 : pagerWidth),
        maxHeight: maxHeight - (vertical ? 14 : 0),
        itemPaddingX: options.itemPaddingX,
        itemPaddingY: options.itemPaddingY,
      });
    }
  }
  const page = Math.max(0, Math.min(currentPage, grid.pages.length - 1)),
    selected = grid.pages[page],
    local: Placement[] = [];
  if (selected) {
    const rowCount = selected.columns[0].indices.length,
      columnCount = selected.columns.length,
      rowWidths: number[] = [];
    for (const index of Array.from(
      { length: selected.endIndex - selected.startIndex + 1 },
      (_, index) => selected.startIndex + index,
    )) {
      const at = index - selected.startIndex,
        col = vertical ? Math.floor(at / rowCount) : at % columnCount,
        row = vertical ? at % rowCount : Math.floor(at / columnCount);
      if (!selected.columns[col]) continue;
      local.push({
        index,
        text: labels[index],
        x: Math.floor(rowWidths[row] ?? 0),
        y: Math.floor(
          (boxes[selected.startIndex].height + options.itemPaddingY) * row,
        ),
        width: boxes[index].width,
        height: boxes[index].height,
      });
      rowWidths[row] =
        (rowWidths[row] ?? 0) + selected.columns[col].columnWidth;
    }
  }
  const fontHeight = Math.ceil(font.fontSize * 1.15),
    markerHeight = Math.max(
      0,
      ...items.map((item) => (item.markerEnabled ? options.markerSize : 0)),
    ),
    minY = Math.min(1 - fontHeight / 2, -markerHeight / 2),
    maxY = Math.max(1 + fontHeight / 2, markerHeight / 2),
    contentWidth = Math.max(
      0,
      ...local.map((item) => item.x + item.width),
      grid.pages.length > 1 ? grid.maxPageWidth - options.itemPaddingX : 0,
    ),
    contentHeight = Math.max(
      0,
      ...local.map((item) => item.y + maxY - minY),
      grid.pages.length > 1 ? grid.maxPageHeight - options.itemPaddingY : 0,
    ),
    totalWidth =
      contentWidth + (grid.pages.length > 1 && !vertical ? pagerWidth + 8 : 0),
    totalHeight =
      contentHeight + (grid.pages.length > 1 && vertical ? 16.5 : 0),
    reservation = (vertical ? totalWidth : totalHeight) + options.spacing,
    sceneWidth = vertical ? reservation : width,
    sceneHeight = vertical ? height : reservation,
    originX = vertical
      ? options.position === "left"
        ? padding.left
        : options.spacing - padding.right
      : Math.floor(padding.left + (availableWidth - totalWidth) / 2),
    originY = vertical
      ? Math.floor(padding.top + (availableHeight - totalHeight) / 2 - minY)
      : Math.floor(
          (options.position === "top"
            ? padding.top
            : options.spacing - padding.bottom) - minY,
        ),
    placements = local.map((item) => ({
      ...item,
      x: item.x + originX,
      y: item.y + originY,
    })),
    scene: ChartScene = {
      width: sceneWidth,
      height: sceneHeight,
      plot: { x: 0, y: 0, width: sceneWidth, height: sceneHeight },
      nodes: [],
      marks: [],
    };
  for (const p of placements) {
    const item = items[p.index],
      opacity = item.visible ? 1 : 0.5;
    if (item.lineEnabled)
      scene.nodes.push({
        kind: "path",
        d: `M${p.x},${p.y}h${symbolWidth}`,
        paint: {
          stroke: item.lineStroke,
          strokeWidth: item.lineWidth,
          strokeOpacity: item.strokeOpacity * opacity,
          dash: item.lineDash,
        },
      });
    if (item.markerEnabled)
      scene.nodes.push({
        kind: "path",
        d:
          item.markerShape && item.markerShape !== "square"
            ? markerPath(
                p.x + symbolWidth / 2,
                p.y,
                options.markerSize,
                item.markerShape,
              )
            : rectPath(
                p.x + Math.round((symbolWidth - options.markerSize) / 2),
                p.y + Math.round(-options.markerSize / 2),
                options.markerSize,
                options.markerSize,
              ),
        paint: {
          fill: item.fill,
          stroke: item.stroke,
          strokeWidth: item.strokeWidth,
          fillOpacity: item.fillOpacity * opacity,
          strokeOpacity: item.strokeOpacity * opacity,
        },
      });
    scene.nodes.push({
      kind: "text",
      text: p.text,
      x: p.x + symbolWidth + options.markerPadding,
      y: p.y + 1,
      font: {
        ...font,
      },
      opacity: item.visible ? 1 : 0.25,
      baseline: "middle",
      align: "start",
    });
  }
  const pagination =
    grid.pages.length > 1
      ? {
          x: originX + (vertical ? 0 : contentWidth + 8),
          y:
            originY +
            (vertical ? contentHeight + 8 : (contentHeight - 14) / 2) -
            options.markerSize / 2,
          width: pagerWidth,
          height: 14,
        }
      : undefined;
  if (pagination) {
    const { x, y } = pagination;
    const active = String(
        themeParams.foregroundColor ??
          themeParams.textColor ??
          (font.color === "#181d1f" ? "#181d1f" : "#fff"),
      ),
      inactive = String(
        themeParams.subtleTextColor ??
          (active === "#181d1f" ? "#707374" : "#7a7a7b"),
      );
    for (const [direction, enabled, cx] of [
      [-1, page > 0, x + 6],
      [1, page + 1 < grid.pages.length, x + pagerWidth - 6],
    ] as const)
      scene.nodes.push({
        kind: "path",
        d: `M${cx + direction * 6},${y + 6}L${cx - direction * 4.4399999999999995},${y}L${cx - direction * 4.4399999999999995},${y + 12}Z`,
        paint: { fill: enabled ? active : inactive },
      });
    scene.nodes.push({
      kind: "text",
      text: `${page + 1} / ${grid.pages.length}`,
      x: x + 20,
      y: y + 7,
      font: { ...font, color: active, fontSize: 12 },
      align: "left",
      baseline: "middle",
    });
  }
  return {
    scene,
    items: placements,
    pages: grid.pages,
    page,
    reservation,
    pagination,
  };
}

export function ChartLegend({
  items,
  options,
  padding,
  onToggle,
  onContext,
  onHover,
  onScene,
  background,
  themeParams,
}: {
  items: ChartLegendItem[];
  options: ChartOptions["legend"];
  padding: ChartOptions["padding"];
  onToggle: (item: ChartLegendItem, isolate: boolean) => void;
  onContext?: (item: ChartLegendItem, point: { x: number; y: number }) => void;
  onHover?: (item?: ChartLegendItem) => void;
  onScene?: (scene: ChartScene | undefined) => void;
  background?: string;
  themeParams?: Record<string, unknown>;
}) {
  const root = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    sceneCallback = useRef(onScene),
    [size, setSize] = useState({ width: 0, height: 0 }),
    [page, setPage] = useState(0),
    [focusedItem, setFocusedItem] = useState(0);
  sceneCallback.current = onScene;
  useLayoutEffect(() => {
    const parent = root.current?.parentElement;
    if (!parent) return;
    const observer = new ResizeObserver(() =>
      setSize((previous) =>
        parent.clientWidth === previous.width &&
        parent.clientHeight === previous.height
          ? previous
          : { width: parent.clientWidth, height: parent.clientHeight },
      ),
    );
    observer.observe(parent);
    setSize({ width: parent.clientWidth, height: parent.clientHeight });
    return () => observer.disconnect();
  }, []);
  const layout =
    size.width && size.height
      ? layoutChartLegend(
          items,
          options,
          padding,
          size.width,
          size.height,
          page,
          themeParams,
        )
      : undefined;
  useLayoutEffect(() => {
    if (!layout || !canvas.current) return;
    const { scene } = layout,
      element = canvas.current,
      ratio = devicePixelRatio || 1;
    element.width = Math.round(scene.width * ratio);
    element.height = Math.round(scene.height * ratio);
    const ctx = element.getContext("2d")!;
    ctx.scale(ratio, ratio);
    scene.background = background;
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, scene.width, scene.height);
    }
    for (const node of scene.nodes) {
      if (node.kind === "text") {
        ctx.font = `${node.font.fontStyle ?? "normal"} ${node.font.fontWeight ?? 400} ${node.font.fontSize}px ${node.font.fontFamily}`;
        ctx.textAlign = node.align;
        ctx.textBaseline = node.baseline;
        ctx.fillStyle = node.font.color;
        ctx.globalAlpha = node.opacity ?? 1;
        const origin = layout.items.find(
          (item) =>
            node.y === item.y + 1 &&
            node.x > item.x &&
            node.x <= item.x + item.width,
        );
        if (origin) {
          ctx.save();
          ctx.translate(origin.x, origin.y);
          ctx.fillText(node.text, node.x - origin.x, 1);
          ctx.restore();
        } else ctx.fillText(node.text, node.x, node.y);
        ctx.globalAlpha = 1;
      } else {
        const p = node.paint,
          path = new Path2D(node.d),
          layer = document.createElement("canvas");
        layer.width = element.width;
        layer.height = element.height;
        const isPagination =
            layout.pagination &&
            (node === scene.nodes.at(-3) || node === scene.nodes.at(-2)),
          paint = isPagination ? ctx : layer.getContext("2d")!;
        if (!isPagination) paint.scale(ratio, ratio);
        if (p.fill) {
          paint.globalAlpha = p.fillOpacity ?? 1;
          paint.fillStyle = p.fill;
          paint.fill(path);
        }
        if (p.stroke && p.strokeWidth) {
          paint.globalAlpha = p.strokeOpacity ?? 1;
          paint.strokeStyle = p.stroke;
          paint.lineWidth = p.strokeWidth;
          paint.setLineDash(p.dash ?? []);
          paint.stroke(path);
        }
        if (!isPagination)
          ctx.drawImage(layer, 0, 0, scene.width, scene.height);
        ctx.globalAlpha = 1;
      }
    }
    Object.assign(root.current!, { __scene: scene, __legendLayout: layout });
    sceneCallback.current?.(scene);
  });
  useLayoutEffect(() => () => sceneCallback.current?.(undefined), []);
  return (
    <div
      ref={root}
      className={`workspace-chart-native-legend position-${options.position}`}
      aria-label="Chart legend"
      style={
        layout
          ? { width: layout.scene.width, height: layout.scene.height }
          : undefined
      }
    >
      <canvas
        ref={canvas}
        aria-hidden="true"
        style={
          layout
            ? { width: layout.scene.width, height: layout.scene.height }
            : undefined
        }
      />
      {layout?.items.map((p) => {
        const item = items[p.index];
        return (
          <button
            key={`${item.field}:${item.index ?? p.index}`}
            type="button"
            role="switch"
            aria-checked={item.visible}
            aria-label={`${item.label}, Legend item ${p.index + 1} of ${items.length}`}
            aria-disabled={!item.toggleable}
            tabIndex={
              item.toggleable &&
              (layout.items.some((value) => value.index === focusedItem)
                ? p.index === focusedItem
                : p.index === layout.items[0].index)
                ? 0
                : -1
            }
            title={p.text !== item.label ? item.label : undefined}
            data-legend-item={p.index}
            style={{
              left: p.x,
              top:
                p.y -
                Math.max(options.markerSize / 2, options.font.fontSize / 2),
              width: p.width,
              height: Math.max(
                options.markerSize,
                options.font.fontSize * 1.15,
              ),
              cursor: item.toggleable ? "pointer" : "default",
            }}
            onClick={() => item.toggleable && onToggle(item, false)}
            onDoubleClick={() => item.toggleable && onToggle(item, true)}
            onContextMenu={(event) => {
              if (!item.toggleable) return;
              event.preventDefault();
              onContext?.(item, { x: event.clientX, y: event.clientY });
            }}
            onFocus={() => {
              setFocusedItem(p.index);
              onHover?.(item);
            }}
            onKeyDown={(event) => {
              const direction = ["ArrowRight", "ArrowDown"].includes(event.key)
                ? 1
                : ["ArrowLeft", "ArrowUp"].includes(event.key)
                  ? -1
                  : 0;
              if (!direction && !["Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? items.length - 1
                      : Math.max(
                          0,
                          Math.min(items.length - 1, p.index + direction),
                        ),
                targetPage = layout.pages.findIndex(
                  (page) => page.startIndex <= next && page.endIndex >= next,
                );
              setFocusedItem(next);
              if (targetPage >= 0) setPage(targetPage);
              requestAnimationFrame(() =>
                root.current
                  ?.querySelector<HTMLButtonElement>(
                    `[data-legend-item="${next}"]`,
                  )
                  ?.focus(),
              );
            }}
            onBlur={() => onHover?.()}
            onPointerEnter={() => onHover?.(item)}
            onPointerLeave={() => onHover?.()}
          />
        );
      })}
      {layout?.pagination &&
        [-1, 1].map((direction) => (
          <button
            key={direction}
            type="button"
            aria-label={`${direction < 0 ? "Previous" : "Next"} legend page`}
            aria-disabled={
              direction < 0
                ? layout.page === 0
                : layout.page + 1 >= layout.pages.length
            }
            style={{
              left:
                layout.pagination!.x +
                (direction < 0 ? 0 : layout.pagination!.width - 15),
              top: layout.pagination!.y,
              width: 15,
              height: 15,
            }}
            onClick={() => {
              const next = layout.page + direction;
              if (next >= 0 && next < layout.pages.length) setPage(next);
            }}
          />
        ))}
    </div>
  );
}
