import { seriesValueLabel } from "./data";
import { chartAxisText, niceNumericDomain } from "./layout";
import {
  arcPath,
  markerPath,
  paintFor,
  point,
  polygonPath,
  sceneCategoryLabel,
  sceneMark,
  sceneText,
  sectorPath,
  type ChartScene,
} from "./scene";
import type { ChartColumn, ChartFont, ChartModel, ChartRow } from "./types";

const tau = Math.PI * 2;
function numericDomain(values: number[], count = 5, maximumIntervals = 6) {
  const domain = niceNumericDomain(values, true, count);
  const rawMin = Math.min(0, ...values),
    rawMax = Math.max(0, ...values);
  let step = domain.ticks[1] - domain.ticks[0] || 1,
    min = domain.min,
    max = domain.max;
  for (const _ of [0, 1, 2, 3]) {
    if ((max - min) / step <= Math.max(2, maximumIntervals)) break;
    const power = 10 ** Math.floor(Math.log10(step)),
      ratio = step / power;
    step = (ratio < 2 ? 2 : ratio < 5 ? 5 : 10) * power;
    min = Math.floor(rawMin / step) * step;
    max = Math.ceil(rawMax / step) * step;
  }
  return {
    min,
    max,
    ticks: Array.from(
      { length: Math.round((max - min) / step) + 1 },
      (_, index) => min + index * step,
    ),
  };
}
export function circlePath(cx: number, cy: number, radius: number) {
  const r = Math.max(0, radius),
    k = r * 0.5522847498307936;
  return `M${cx + r},${cy}C${cx + r},${cy + k} ${cx + k},${cy + r} ${cx},${cy + r}C${cx - k},${cy + r} ${cx - r},${cy + k} ${cx - r},${cy}C${cx - r},${cy - k} ${cx - k},${cy - r} ${cx},${cy - r}C${cx + k},${cy - r} ${cx + r},${cy - k} ${cx + r},${cy}Z`;
}
function polarLabel(
  scene: ChartScene,
  text: unknown,
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  font: ChartFont,
  orientation = "fixed",
) {
  const [x, y] = point(Math.floor(cx), Math.floor(cy), radius, angle),
    cos = Math.cos(angle),
    sin = Math.sin(angle),
    align = Math.abs(cos) < 0.001 ? "center" : cos > 0 ? "left" : "right",
    baseline = Math.abs(sin) < 0.001 ? "middle" : sin > 0 ? "top" : "bottom";
  sceneText(
    scene,
    text,
    x,
    y,
    font,
    align,
    baseline,
    orientation !== "fixed"
      ? (angle * 180) / Math.PI + (orientation === "parallel" ? 90 : 0)
      : undefined,
  );
}
export function radialColumnPath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  angle: number,
  width: number,
  axisInner: number,
  axisOuter: number,
  beveled: boolean,
) {
  const half = width / 2,
    u = [Math.cos(angle), Math.sin(angle)],
    v = [-u[1], u[0]],
    at = (radius: number, side: number) => [
      cx + u[0] * radius + v[0] * side,
      cy + u[1] * radius + v[1] * side,
    ],
    from = Math.min(inner, outer),
    to = Math.max(inner, outer);
  if (!beveled)
    return polygonPath([
      at(inner, -half),
      at(outer, -half),
      at(outer, half),
      at(inner, half),
    ]);
  const low = Math.max(from, axisInner),
    high = Math.min(to, axisOuter),
    clippedOuter = high >= axisOuter - 1e-10,
    clippedInner = low <= axisInner + 1e-10 && axisInner > 0;
  if (!clippedOuter && !clippedInner)
    return polygonPath([
      at(inner, -half),
      at(outer, -half),
      at(outer, half),
      at(inner, half),
    ]);
  const innerX = clippedInner
      ? Math.sqrt(Math.max(0, axisInner ** 2 - half ** 2))
      : low,
    outerX = clippedOuter
      ? Math.sqrt(Math.max(0, axisOuter ** 2 - half ** 2))
      : high,
    a = at(innerX, -half),
    b = at(outerX, -half),
    c = at(outerX, half),
    d = at(innerX, half);
  let path = `M${a.join(",")}L${b.join(",")}`;
  if (clippedOuter) {
    const start = Math.atan2(b[1] - cy, b[0] - cx),
      end = start + 2 * Math.asin(Math.min(1, half / axisOuter));
    path +=
      arcPath(cx, cy, axisOuter, start, (start + end) / 2, false) +
      arcPath(cx, cy, axisOuter, (start + end) / 2, end, false);
  } else path += `L${c.join(",")}`;
  path += `L${d.join(",")}`;
  if (clippedInner) {
    const start = Math.atan2(d[1] - cy, d[0] - cx),
      end = start - 2 * Math.asin(Math.min(1, half / axisInner));
    path +=
      arcPath(cx, cy, axisInner, start, (start + end) / 2, false) +
      arcPath(cx, cy, axisInner, (start + end) / 2, end, false);
  }
  return path + "Z";
}
export function drawPolarScene(
  scene: ChartScene,
  rows: ChartRow[],
  model: ChartModel,
  columns: ChartColumn[] = [],
) {
  const options = model.options!,
    type = model.chartType,
    series = (model.series ?? []).filter(
      (field) => options.series[field]?.visible !== false,
    ),
    radar = type === "radarLine" || type === "radarArea",
    bar = type === "radialBar",
    column = type === "radialColumn",
    stacked = !radar && options.grouping !== "grouped",
    normalized = options.grouping === "normalized",
    angleFont = { ...options.axes.x.font, ...options.polarAxis?.font },
    numberFont = {
      ...(bar ? options.axes.x.font : options.axes.y.font),
      ...options.polarAxis?.font,
    },
    categoryFont = {
      ...(bar ? options.axes.y.font : options.axes.x.font),
      ...options.polarAxis?.font,
    },
    labelSpace = 6 + options.axes.x.labelSpacing,
    p = scene.plot,
    cx = p.x + p.width / 2,
    cy = p.y + p.height / 2,
    radius = Math.max(
      1,
      Math.min(p.width, p.height) / 2 -
        labelSpace -
        Math.ceil(angleFont.fontSize * 1.15),
    ),
    innerRatio = options.polarInnerRadius,
    axisInner = radius * innerRatio,
    angleStep = tau / Math.max(1, rows.length);
  const transformed = rows.map((row) => ({
    ...row,
    ...Object.fromEntries(
      series.map((field) => {
        if (row[field] == null || !Number.isFinite(Number(row[field])))
          return [field, null];
        const value = Number(row[field]),
          total =
            series.reduce(
              (sum, key) =>
                sum + Math.max(0, Number(row[key]) * (value < 0 ? -1 : 1) || 0),
              0,
            ) || 1;
        return [field, normalized ? (value / total) * 100 : value];
      }),
    ),
  }));
  const all = transformed.flatMap((row) =>
      series.map((field) => Number(row[field]) || 0),
    ),
    bounds = stacked
      ? transformed.flatMap((row) => [
          series.reduce(
            (sum, field) => sum + Math.max(0, Number(row[field]) || 0),
            0,
          ),
          series.reduce(
            (sum, field) => sum + Math.min(0, Number(row[field]) || 0),
            0,
          ),
        ])
      : all,
    effective = radius * (1 - innerRatio),
    tickCount = column
      ? Math.max(1, Math.min(5, Math.floor(effective / 20)))
      : 5,
    domain = numericDomain(
      bounds,
      model.profile === "stock" ? 5 : tickCount,
      column
        ? Math.max(1, Math.floor(effective / 20))
        : model.profile === "stock" && !bar
          ? 5
          : 6,
    ),
    map = (value: number) =>
      axisInner +
      (options.axes.y.reverse
        ? 1 - (value - domain.min) / (domain.max - domain.min || 1)
        : (value - domain.min) / (domain.max - domain.min || 1)) *
        (radius - axisInner),
    step = domain.ticks[1] - domain.ticks[0] || 1,
    angleMax = bar
      ? domain.min +
        2 **
          Math.ceil(Math.log2(Math.max(1, (domain.max - domain.min) / step))) *
          step
      : domain.max,
    angleAt = (value: number) =>
      Math.PI * 1.5 +
      (options.axes.x.reverse
        ? 1 - (value - domain.min) / (angleMax - domain.min || 1)
        : (value - domain.min) / (angleMax - domain.min || 1)) *
        tau;
  const grid = String(
      options.themeParams.gridLineColor ??
        (options.background === "#ffffff" ? "#e6e6e6" : "#515153"),
    ),
    axisColor = String(
      options.polarAxis?.lineColor ??
        options.themeParams.axisColor ??
        (options.background === "#ffffff" ? "#bfbfbf" : "#c1c1c2"),
    );
  if (bar) {
    const angular = Array.from(
      { length: 8 },
      (_, index) => domain.min + ((angleMax - domain.min) / 8) * index,
    );
    for (const value of angular)
      polarLabel(
        scene,
        chartAxisText(value, options.axes.x),
        cx,
        cy,
        radius + labelSpace,
        angleAt(value),
        numberFont,
      );
    for (const index of Array.from(
      { length: rows.length + 1 },
      (_, index) => index,
    ))
      scene.nodes.push({
        kind: "path",
        d: circlePath(
          Math.floor(cx),
          Math.floor(cy),
          axisInner + (index / Math.max(1, rows.length)) * (radius - axisInner),
        ),
        paint: {
          stroke: index === rows.length ? axisColor : grid,
          strokeWidth:
            index === rows.length ? (options.polarAxis?.lineWidth ?? 1) : 1,
        },
      });
  } else
    for (const value of domain.ticks) {
      const at = map(value),
        outer = value === domain.max;
      if ((outer && options.axes.x.line) || (!outer && options.axes.y.grid))
        scene.nodes.push({
          kind: "path",
          d:
            options.polarShape === "circle"
              ? circlePath(
                  Math.floor(cx),
                  Math.floor(cy),
                  outer
                    ? radius
                    : radius * (1 + innerRatio) -
                        Math.floor(radius * (1 + innerRatio) - at),
                )
              : polygonPath(
                  rows.map((_, index) =>
                    point(
                      Math.floor(cx),
                      Math.floor(cy),
                      outer
                        ? radius
                        : radius * (1 + innerRatio) -
                            Math.floor(radius * (1 + innerRatio) - at),
                      Math.PI * 1.5 + index * angleStep,
                    ),
                  ),
                ),
          paint: {
            stroke: outer ? axisColor : grid,
            strokeWidth: outer ? (options.polarAxis?.lineWidth ?? 1) : 1,
          },
        });
      const origin = cy - radius * (1 + innerRatio),
        tick = Math.floor(radius * (1 + innerRatio) - at);
      sceneText(
        scene,
        chartAxisText(value, options.axes.y),
        Math.floor(cx) - 11,
        origin + tick,
        numberFont,
        "right",
        "middle",
      );
    }
  for (const [index, field] of series.entries()) {
    const style = options.series[field],
      paint = paintFor(model, field, index);
    if (type === "radarLine") paint.stroke = style.stroke ?? paint.fill;
    if (type === "nightingale")
      paint.stroke = style.stroke ?? options.background;
    const baseline = (row: ChartRow, value: number) =>
      !stacked
        ? 0
        : series
            .slice(0, index)
            .reduce(
              (sum, key) =>
                sum +
                ((Number(row[key]) || 0) * value >= 0
                  ? Number(row[key]) || 0
                  : 0),
              0,
            );
    if (radar) {
      const points = transformed.map((row, index) =>
          row[field] == null
            ? undefined
            : point(
                cx,
                cy,
                map(Number(row[field])),
                Math.PI * 1.5 + index * angleStep,
              ),
        ),
        missing = points.findIndex((point) => !point),
        ordered =
          missing < 0
            ? points
            : [...points.slice(missing + 1), ...points.slice(0, missing + 1)];
      let prior = false;
      const d =
        ordered
          .map((point) => {
            if (!point) {
              prior = false;
              return "";
            }
            const command = prior ? "L" : "M";
            prior = true;
            return `${command}${point.join(",")}`;
          })
          .join("") + (missing < 0 ? "Z" : "");
      scene.nodes.push({
        kind: "path",
        d,
        paint: {
          ...paint,
          fill: type === "radarArea" ? paint.fill : undefined,
        },
      });
    }
    for (const [rowIndex, row] of transformed.entries()) {
      if (row[field] == null) continue;
      const value = Number(row[field]),
        from = baseline(row, value),
        to = from + value,
        mark = sceneMark(
          scene,
          rows[rowIndex],
          field,
          Number(rows[rowIndex][field]),
        ),
        groupCount = stacked ? 1 : series.length;
      if (radar) {
        const [x, y] = point(
          cx,
          cy,
          map(value),
          Math.PI * 1.5 + rowIndex * angleStep,
        );
        scene.nodes.push({
          kind: "path",
          d: markerPath(x, y, style.markerSize, style.markerShape),
          paint: style.markers
            ? {
                fill: paint.fill,
                stroke: paint.stroke,
                strokeWidth: style.markerStrokeWidth,
              }
            : {},
          mark,
        });
      } else if (bar) {
        const band = (radius - axisInner) / Math.max(1, rows.length),
          categoryPadding = options.polarAxis?.groupPadding ?? 0.2,
          seriesPadding = options.polarAxis?.seriesPadding ?? 0.2,
          categoryInner = axisInner + (rowIndex + categoryPadding / 2) * band,
          categoryWidth = band * (1 - categoryPadding),
          groupStep =
            categoryWidth /
            (Math.max(1, groupCount) - (groupCount > 1 ? seriesPadding : 0)),
          size = groupStep * (groupCount > 1 ? 1 - seriesPadding : 1),
          inner = categoryInner + (stacked ? 0 : index) * groupStep,
          outer = inner + size,
          start = angleAt(Math.min(from, to)),
          end = angleAt(Math.max(from, to));
        scene.nodes.push({
          kind: "path",
          d: sectorPath(cx, cy, inner, outer, start, end),
          paint,
          mark,
        });
        Object.assign(scene.marks[mark], {
          detail: { sector: { cx, cy, inner, outer, start, end } },
        });
      } else {
        const band = angleStep,
          categoryPadding = options.polarAxis?.groupPadding ?? 0,
          seriesPadding = options.polarAxis?.seriesPadding ?? 0,
          categorySpan = band * (1 - categoryPadding),
          groupStep =
            categorySpan / (groupCount - (groupCount > 1 ? seriesPadding : 0)),
          groupBand = groupStep * (groupCount > 1 ? 1 - seriesPadding : 1),
          start =
            Math.PI * 1.5 +
            rowIndex * angleStep -
            band / 2 +
            (band * categoryPadding) / 2 +
            (stacked ? 0 : index) * groupStep,
          end = start + groupBand,
          inner = map(from),
          outer = map(to);
        if (column) {
          const mid = (start + end) / 2,
            width = Math.max(
              1,
              Math.min(
                radius,
                Math.floor(
                  2 * radius * Math.sin(Math.min(Math.PI * 2, end - start) / 4),
                ),
              ),
            );
          scene.marks[mark].detail = {
            column: [
              cx,
              cy,
              inner,
              outer,
              mid,
              width,
              axisInner,
              radius,
              options.polarShape === "circle",
            ],
          };
          scene.nodes.push({
            kind: "path",
            d: radialColumnPath(
              cx,
              cy,
              inner,
              outer,
              mid,
              width,
              axisInner,
              radius,
              options.polarShape === "circle",
            ),
            paint,
            mark,
          });
        } else {
          scene.marks[mark].detail = {
            sector: {
              cx,
              cy,
              inner: Math.max(0, Math.min(inner, outer)),
              outer: Math.max(inner, outer),
              start,
              end,
            },
          };
          scene.nodes.push({
            kind: "path",
            d: sectorPath(
              cx,
              cy,
              Math.max(0, Math.min(inner, outer)),
              Math.max(inner, outer),
              start,
              end,
            ),
            paint,
            mark,
          });
        }
      }
      if (style.labels) {
        let x: number, y: number;
        if (radar)
          [x, y] = point(
            cx,
            cy,
            map(value) + style.markerSize,
            Math.PI * 1.5 + rowIndex * angleStep,
          );
        else if (bar) {
          const band = (radius - axisInner) / rows.length;
          [x, y] = point(
            cx,
            cy,
            axisInner + (rowIndex + 0.5) * band,
            (angleAt(from) + angleAt(to)) / 2,
          );
        } else
          [x, y] = point(
            cx,
            cy,
            (map(from) + map(to)) / 2,
            Math.PI * 1.5 + rowIndex * angleStep,
          );
        sceneText(
          scene,
          seriesValueLabel(
            model,
            rows[rowIndex],
            field,
            rows[rowIndex][field],
            String(rows[rowIndex][field]),
          ),
          x,
          y,
          style.labelFont,
        );
      }
    }
  }
  if (bar) {
    const band = (radius - axisInner) / Math.max(1, rows.length),
      origin = cy - radius * (1 + innerRatio),
      stride = Math.max(
        1,
        Math.ceil(
          (Math.ceil(categoryFont.fontSize * 1.15) +
            (model.profile === "stock" ? 10 : 5)) /
            band,
        ),
      );
    for (const [index, row] of rows.entries())
      if (index % stride === 0)
        sceneText(
          scene,
          sceneCategoryLabel(row, model, columns),
          Math.floor(cx) - 11,
          origin + Math.floor(radius - (index + 0.5) * band),
          categoryFont,
          "right",
          "middle",
        );
  } else
    for (const [index, row] of rows.entries())
      polarLabel(
        scene,
        sceneCategoryLabel(row, model, columns),
        cx,
        cy,
        radius + labelSpace,
        Math.PI * 1.5 + index * angleStep,
        categoryFont,
        options.polarOrientation,
      );
  if (options.polarTitle?.enabled && options.polarTitle.text) {
    const total = radius * (1 + innerRatio);
    sceneText(
      scene,
      options.polarTitle.text,
      cx + 10,
      cy - total + Math.floor(total / 2),
      options.polarTitle.font,
      "center",
      "bottom",
      90,
    );
  }
  scene.domains = {
    ...scene.domains,
    polar: {
      cx,
      cy,
      radius,
      innerRadius: axisInner,
      radialDomain: [domain.min, domain.max],
      angularDomain: [domain.min, angleMax],
    },
  };
}
