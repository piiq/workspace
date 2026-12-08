import { categoryText } from "./data";
import { columnLabel } from "./model";
import {
  paintFor,
  point,
  sceneMark,
  sceneText,
  sectorPath,
  type Box,
  type ChartScene,
} from "./scene";
import type { ChartColumn, ChartFont, ChartModel, ChartRow } from "./types";

type Slice = {
  index: number;
  value: number;
  start: number;
  end: number;
  middle: number;
  text: string;
  align: CanvasTextAlign;
  baseline: CanvasTextBaseline;
  offset: number;
  hidden: boolean;
  box?: Box;
};

export function drawPieScene(
  scene: ChartScene,
  rows: ChartRow[],
  model: ChartModel,
  columns: ChartColumn[],
) {
  const options = model.options!,
    donut = model.chartType === "donut",
    fields = donut ? model.series! : model.series!.slice(0, 1),
    p = scene.plot,
    cx = p.x + p.width / 2,
    cy = p.y + p.height / 2,
    initialRadius = Math.min(p.width, p.height) / 2,
    context = document.createElement("canvas").getContext("2d")!,
    titleFont: ChartFont = {
      ...options.axes.x.font,
      fontSize: Math.round(
        (Number(options.themeParams.fontSize ?? 12) * 7) / 6,
      ),
      color: String(options.themeParams.subtleTextColor ?? "#7a7a7b"),
    },
    defaultCalloutFont: ChartFont = {
      ...options.axes.x.font,
      fontSize: Number(options.themeParams.fontSize ?? 12),
      color: String(options.themeParams.textColor ?? options.axes.x.font.color),
    },
    offset = fields.length > 1 ? 20 : 40;
  const textBox = (
    text: string,
    x: number,
    y: number,
    font: ChartFont,
    align: CanvasTextAlign,
    baseline: CanvasTextBaseline,
  ): Box => {
    context.font = `${font.fontStyle ?? "normal"} ${font.fontWeight ?? 400} ${font.fontSize}px ${font.fontFamily}`;
    context.textAlign = align;
    context.textBaseline = baseline;
    const metrics = context.measureText(text);
    return {
      x: x - Math.max(0, metrics.actualBoundingBoxLeft),
      y: y - metrics.actualBoundingBoxAscent,
      width: metrics.width,
      height:
        metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent,
    };
  };
  const intersects = (a: Box, b: Box) =>
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;
  const rings = fields.map((field, ringIndex) => {
    const style = options.series[field],
      total = rows.reduce(
        (sum, row, index) =>
          sum +
          (options.hiddenItems.includes(`${field}:${index}`)
            ? 0
            : Math.max(0, Number(row[field]) || 0)),
        0,
      );
    let angle = -Math.PI / 2;
    const slices: Slice[] = rows.map((row, index) => {
      const value = Number(row[field]) || 0,
        start = angle;
      angle +=
        ((options.hiddenItems.includes(`${field}:${index}`)
          ? 0
          : Math.max(0, value)) /
          (total || 1)) *
        Math.PI *
        2;
      const middle = (start + angle) / 2,
        quadrant =
          ((Math.floor((middle + Math.PI * 0.75) / (Math.PI / 2)) % 4) + 4) % 4;
      return {
        index,
        value,
        start,
        end: angle,
        middle,
        text: categoryText(row[model.category ?? "__category__"]),
        align: ["center", "left", "center", "right"][
          quadrant
        ] as CanvasTextAlign,
        baseline: ["bottom", "middle", "top", "middle"][
          quadrant
        ] as CanvasTextBaseline,
        offset: 0,
        hidden: false,
      };
    });
    return { field, ringIndex, style, slices, outer: 0, inner: 0 };
  });
  const layoutLabels = (radius: number, hide: boolean) => {
    const boxes: Box[] = [];
    for (const ring of rings) {
      const { ringIndex, style, slices } = ring,
        calloutFont = style.calloutFont ?? defaultCalloutFont;
      ring.outer = Math.max(0, radius - (donut ? ringIndex * offset * 2 : 0));
      ring.inner = donut
        ? Math.max(
            0,
            options.series[ring.field].innerRadius !== 0.7
              ? ring.outer * style.innerRadius
              : radius - ringIndex * offset * 2 - offset,
          )
        : 0;
      const titleBox =
        donut && ring.outer > 0
          ? textBox(
              columnLabel(columns, ring.field),
              0,
              -ring.outer - 7,
              titleFont,
              "center",
              "bottom",
            )
          : undefined;
      if (titleBox) boxes.push(titleBox);
      const candidates = style.calloutLabels
        ? slices.filter(
            (slice) =>
              slice.end - slice.start > (0.001 * Math.PI) / 180 &&
              ring.outer > 0,
          )
        : [];
      const place = (slice: Slice) => {
        const [x, y] = point(
          0,
          0,
          ring.outer + style.calloutLength + style.calloutOffset,
          slice.middle,
        );
        slice.box = textBox(
          slice.text,
          x,
          y + slice.offset,
          calloutFont,
          slice.align,
          slice.baseline,
        );
        return slice.box;
      };
      for (const slice of candidates) {
        slice.offset = 0;
        slice.hidden = false;
        place(slice);
      }
      for (const side of [-1, 1]) {
        const labels = candidates
          .filter((slice) => Math.sign(Math.cos(slice.middle)) === side)
          .sort((a, b) => Math.sin(a.middle) - Math.sin(b.middle));
        const middle = labels.indexOf(
          [...labels].sort(
            (a, b) =>
              Math.abs(Math.sin(a.middle)) - Math.abs(Math.sin(b.middle)),
          )[0],
        );
        for (const direction of [-1, 1]) {
          let previous = labels[middle];
          for (
            let index = middle + direction;
            index >= 0 && index < labels.length;
            index += direction
          ) {
            const slice = labels[index],
              box = place(slice),
              before = previous.box!;
            if (
              box.x < before.x + before.width + 4 &&
              box.x + box.width + 4 > before.x
            ) {
              slice.offset +=
                direction < 0
                  ? Math.min(0, before.y - 4 - box.y - box.height)
                  : Math.max(0, before.y + before.height + 4 - box.y);
              place(slice);
            }
            previous = slice;
          }
        }
      }
      for (const slice of candidates) {
        const box = slice.box!,
          surrounding = ringIndex ? rings[ringIndex - 1].inner : undefined;
        const outsideRing =
          surrounding !== undefined &&
          [
            [box.x, box.y],
            [box.x + box.width, box.y],
            [box.x + box.width, box.y + box.height],
            [box.x, box.y + box.height],
          ].some(([x, y]) => Math.hypot(x, y) > surrounding);
        const titleCollision =
          titleBox &&
          intersects(box, {
            x: titleBox.x - 4,
            y: -p.height / 2,
            width: titleBox.width + 8,
            height: titleBox.y + titleBox.height + 4 + p.height / 2,
          });
        slice.hidden =
          Math.abs(slice.offset) > 50 ||
          Boolean(titleCollision) ||
          (hide &&
            (outsideRing ||
              box.y + 1 < -p.height / 2 ||
              box.y + box.height - 1 > p.height / 2));
        if (!slice.hidden) boxes.push(box);
      }
    }
    return boxes;
  };
  let radius = initialRadius;
  for (const hide of [false, false, false, true, true]) {
    const boxes = layoutLabels(radius, hide);
    if (!boxes.length) {
      radius = initialRadius;
      continue;
    }
    const horizontal = Math.max(
        0,
        ...boxes.flatMap((box) => [
          -radius - box.x,
          box.x + box.width - radius,
        ]),
      ),
      vertical = Math.max(
        0,
        ...boxes.flatMap((box) => [
          -radius - box.y,
          box.y + box.height - radius,
        ]),
      );
    radius = Math.max(
      initialRadius / 2,
      Math.min(p.width / 2 - horizontal, p.height / 2 - vertical),
    );
  }
  layoutLabels(radius, true);
  scene.domains = {
    ...(scene.domains ?? {}),
    rings: rings.map((ring) => ({
      field: ring.field,
      outer: ring.outer,
      inner: ring.inner,
      slices: ring.slices.map((slice) => ({
        start: slice.start,
        end: slice.end,
      })),
    })),
  };
  for (const ring of rings) {
    const { field, ringIndex, style } = ring,
      calloutFont = style.calloutFont ?? defaultCalloutFont;
    for (const slice of ring.slices) {
      if (slice.end <= slice.start || !ring.outer) continue;
      scene.nodes.push({
        kind: "path",
        d: sectorPath(
          cx,
          cy,
          ring.inner,
          ring.outer,
          slice.start,
          slice.end,
          style.sectorSpacing / 2,
        ),
        paint: {
          ...paintFor(model, field, ringIndex),
          fill:
            style.fill ?? options.palette[slice.index % options.palette.length],
          stroke:
            style.stroke ??
            options.strokes[slice.index % options.strokes.length],
        },
        mark: sceneMark(scene, rows[slice.index], field, slice.value, {
          category: slice.text,
          index: slice.index,
        }),
      });
    }
    for (const slice of ring.slices) {
      if (
        !style.calloutLabels ||
        slice.hidden ||
        !slice.box ||
        slice.end <= slice.start
      )
        continue;
      const [x0, y0] = point(cx, cy, ring.outer, slice.middle),
        [x1, y1] = point(
          cx,
          cy,
          ring.outer + style.calloutLength,
          slice.middle,
        ),
        [x, y] = point(
          cx,
          cy,
          ring.outer + style.calloutLength + style.calloutOffset,
          slice.middle,
        );
      scene.nodes.push({
        kind: "path",
        d: `M${x0},${y0}L${x1},${y1 + slice.offset}`,
        paint: {
          stroke:
            style.calloutStrokeColor ??
            options.palette[slice.index % options.palette.length],
          strokeWidth: style.calloutStrokeWidth ?? 2,
        },
      });
      sceneText(
        scene,
        slice.text,
        x,
        y + slice.offset,
        calloutFont,
        slice.align,
        slice.baseline,
      );
    }
    if (style.sectorLabels)
      for (const slice of ring.slices) {
        if (slice.end <= slice.start || !ring.outer) continue;
        const [x, y] = point(
            0,
            0,
            ring.inner * (1 - style.sectorPosition) +
              ring.outer * style.sectorPosition,
            slice.middle,
          ),
          text = String(slice.value),
          font = style.sectorFont ?? style.labelFont,
          box = textBox(text, x, y, font, "center", "middle");
        const inside = [
          [box.x, box.y],
          [box.x + box.width, box.y],
          [box.x + box.width, box.y + box.height],
          [box.x, box.y + box.height],
        ].every(([px, py]) => {
          const distance = Math.hypot(px, py),
            angle =
              (((Math.atan2(py, px) - slice.start) % (Math.PI * 2)) +
                Math.PI * 2) %
              (Math.PI * 2);
          return (
            distance >= ring.inner &&
            distance <= ring.outer &&
            angle <= slice.end - slice.start
          );
        });
        if (inside) sceneText(scene, text, cx + x, cy + y, font);
      }
    if (donut && ringIndex === 0 && ring.outer)
      sceneText(
        scene,
        columnLabel(columns, field),
        cx,
        cy - ring.outer - 7,
        titleFont,
        "center",
        "bottom",
      );
  }
}
