import type { Column, Row } from "./model";
import { escapeHtml } from "./ui";

export function transposeIndexLabel(value: unknown, columns: Column[] = []): string {
  const key = String(value ?? "");
  return (
    columns.find((column) => column.field === key)?.label ??
    key
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .replace(/([a-z\d])([A-Z])/g, "$1 $2")
      .replaceAll("_", " ")
      .replace(/\b\w/g, (char) => char.toUpperCase())
  );
}

const colors: Record<string, string> = {
  green: "#22c55e",
  red: "#ef4444",
  blue: "#0088CC",
};

function sourceFixedString(value: number, decimals: number) {
  if (value % 1 === 0) return String(value);
  const places = Math.abs(value) < 1 ? Math.max(decimals, 2) : decimals;
  const total = String(value).split(".")[1]?.length ?? 0;
  const rounded = value.toFixed(Math.min(places, total));
  return rounded.padEnd(places + rounded.indexOf(".") + 1, "0");
}
function fixed(value: number, decimals: number) {
  if (Number.isNaN(value)) return "N/A";
  if (value === 0) return "0";
  const result = sourceFixedString(value, decimals);
  if (Math.abs(value) <= 1000) return result;
  const [integer, fraction] = result.split(".");
  return (
    integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? `.${fraction}` : "")
  );
}
function decimalRound(value: number, places: number) {
  if (!places || !Number.isFinite(value)) return Math.round(value);
  const [first, exponent = "0"] = `${value}e`.split("e");
  const shifted = Math.round(Number(`${first}e${Number(exponent) + places}`));
  const [rounded, roundedExponent = "0"] = `${shifted}e`.split("e");
  return Number(`${rounded}e${Number(roundedExponent) - places}`);
}
function magnitude(value: number, decimals: number) {
  if (Number.isNaN(value)) return "N/A";
  if (Math.abs(value) <= 1e6) return fixed(value, decimals);
  value = Number(sourceFixedString(value, decimals) || 0);
  if (Math.abs(value) <= 1e6)
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const power = Math.min(4, Math.floor(Math.log10(Math.abs(value)) / 3));
  const places = Math.min(decimals, 3);
  const rounded = String(decimalRound(value / 10 ** (power * 3), places));
  const [integer, fraction = ""] = rounded.split(".");
  const number = `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${fraction}`;
  const padded = number.padEnd(places + number.indexOf(".") + 1, "0");
  return `${padded.split(".")[1] ? padded : padded.split(".")[0]} ${["", "", "M", "B", "T"][power]}`;
}

export function sourceRow(row: Row): Row {
  return (row.__source && typeof row.__source === "object" ? row.__source : row) as Row;
}
export function sourceValue(value: unknown, column: Partial<Column>) {
  if (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  ) {
    const object = value as Record<string, unknown>;
    if (column.renderFn?.includes("hoverCard"))
      return object[column.renderFnParams?.hoverCard?.cellField ?? "value"];
    return object.value ?? value;
  }
  return value;
}

export function formatCell(
  raw: unknown,
  column: Partial<Column> & Pick<Column, "type">,
  decimals: number,
  row?: Row,
) {
  const value = sourceValue(raw, column);
  const digits = column.decimalPlaces ?? decimals;
  if (value == null) return "-";
  if (
    column.formatterFn === "dateToYear" &&
    (String(row?.Index ?? column.field ?? "").includes("date") ||
      column.cellDataType === "date") &&
    column.chartDataType !== "series" &&
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$|^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value)
  ) {
    const date = new Date(value as string | number | Date);
    if (Number.isNaN(date.valueOf())) return String(value);
    if (row?.period) {
      const today = new Date();
      const quarter = Number(String(row.period).replace("Q", ""));
      const year = Number(row.calendar_year) || date.getFullYear();
      today.setFullYear(year);
      today.setMonth((quarter - 1) * 3 + (today.getMonth() % 3));
      return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    }
    return date.toISOString().slice(0, 10);
  }
  const dateColumn =
    column.type === "date" ||
    column.type === "datetime" ||
    column.cellDataType === "date" ||
    column.cellDataType === "dateString";
  if (dateColumn || column.format === "date") {
    if (column.type === "datetime" && typeof value === "string")
      return /^\d{4}-\d{2}-\d{2} 00:00:00(?:\.0+)?$/.test(value)
        ? value.slice(0, 10)
        : value;
    if (typeof value === "number" || value instanceof Date) {
      const date = new Date(value);
      return Number.isNaN(date.valueOf())
        ? String(value)
        : date.toISOString().slice(0, 10);
    }
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(value))
      return value.includes("00:00:00") ? value.slice(0, 10) : value;
    if (
      typeof value === "string" &&
      !/^\d{4}-\d{2}-\d{2}$|^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value)
    )
      return value;
    const date = new Date(String(value));
    return Number.isNaN(date.valueOf())
      ? String(value)
      : date.toISOString().slice(0, 10);
  }
  if (typeof value === "boolean") return String(value);
  if (typeof value === "object")
    return Array.isArray(value)
      ? value
          .map((item) =>
            typeof item === "object" ? JSON.stringify(item) : String(item),
          )
          .join(", ")
      : JSON.stringify(value);
  let text: string;
  if (
    typeof value === "number" &&
    (String(row?.Index ?? column.field ?? "").includes("date") ||
      column.cellDataType === "date") &&
    column.chartDataType !== "series" &&
    !column.formatterFn &&
    !column.renderFn?.length
  )
    return String(value);
  if (
    typeof value === "number" &&
    column.cellDataType !== "text" &&
    (column.chartDataType !== "category" || !!column.cellDataType)
  ) {
    if (column.formatterFn === "none" || column.formatterFn === "dateToYear")
      text = String(value);
    else if (column.formatterFn?.startsWith("normalized")) {
      const [integer, fraction = "0"] = String(value * 100).split(".");
      text = `${integer}.${fraction.slice(0, Math.max(value < 0.001 ? 6 : 2, digits))}${column.formatterFn === "normalizedPercent" ? " %" : ""}`;
    } else if (column.formatterFn === "percent") {
      const [integer, fraction = "0"] = String(value).split(".");
      text = `${integer}.${fraction.slice(0, Math.max(2, digits))} %`;
    } else if (column.format === "currency")
      text = `$${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
    else if (column.format === "percent")
      text = `${value > 0 && column.color ? "+" : ""}${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
    else if (column.format === "magnitude") {
      text = fixed(value, digits);
      for (const [limit, suffix] of [
        [1e12, "T"],
        [1e9, "B"],
        [1e6, "M"],
        [1e3, "K"],
      ] as const)
        if (Math.abs(value) >= limit) {
          text = `${(value / limit).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}`;
          break;
        }
    } else text = magnitude(value, digits);
  } else {
    text = String(value);
    if (column.renderFn?.includes("titleCase"))
      text = text
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .replace(/([a-z\d])([A-Z])/g, "$1 $2")
        .replaceAll("_", " ")
        .split(" ")
        .map((word) =>
          word
            .replace(/(\w{4,})/g, (match) => match.toLowerCase())
            .replace(/\w/, (match) => match.toUpperCase()),
        )
        .join(" ");
  }
  return `${column.prefix ?? ""}${text}${column.suffix ?? ""}`;
}

export function cellTitle(
  raw: unknown,
  column: Column,
  decimals: number,
  row: Row,
): string {
  const value = sourceValue(raw, column);
  const dateField =
    (String(row.Index ?? column.field).includes("date") ||
      column.cellDataType === "date") &&
    column.chartDataType !== "series";
  if (
    typeof value === "number" &&
    column.cellDataType !== "text" &&
    (!dateField || !!column.formatterFn || !!column.renderFn?.length)
  ) {
    // The source formatter groups the integer part and preserves every decimal digit.
    const parts = String(value).split(".");
    const grouped =
      Math.abs(value) > 1000
        ? parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
          (parts[1] ? `.${parts[1]}` : "")
        : String(value);
    return `${column.prefix ?? ""}${column.formatterFn === "none" ? value.toLocaleString() : grouped}${column.suffix ?? ""}`;
  }
  return formatCell(raw, column, decimals, row);
}

export function formatExportCell(
  raw: unknown,
  column: Partial<Column> & Pick<Column, "type">,
  decimals: number,
): string {
  if (column.exportRaw) return raw == null ? "" : String(raw);
  if (column.renderFn?.includes("hoverCard") && typeof raw === "object") {
    const value =
      raw == null
        ? undefined
        : (raw as Record<string, unknown>)[
            column.renderFnParams?.hoverCard?.cellField ?? "value"
          ];
    return value == null ? "" : String(value);
  }
  // Workspace's export valueFormatter unwraps truthy values; cell renderers use nullish values.
  const value =
    raw && typeof raw === "object"
      ? (raw as Record<string, unknown>).value || raw
      : raw;
  if (
    typeof value === "number" &&
    (column.cellDataType === "date" ||
      (column.chartDataType !== "series" &&
        /(^|_)(year|date|day)/i.test(column.field ?? "")))
  )
    return String(value);
  if (typeof value === "number" && column.type !== "date" && column.type !== "datetime")
    return formatCell(
      value,
      { type: "float", decimalPlaces: column.decimalPlaces },
      decimals,
    );
  if (value === undefined) return "-";
  if (typeof value === "object")
    return Array.isArray(value)
      ? value
          .map((item) =>
            typeof item === "object" ? JSON.stringify(item) : String(item),
          )
          .join(", ")
      : JSON.stringify(value);
  return String(value);
}

export function cellColor(
  raw: unknown,
  column: Column,
  row: Row,
): Partial<CSSStyleDeclaration> {
  const config = column.renderFnParams;
  const enabled =
    column.color ||
    column.renderFn?.some((fn) => fn === "greenRed" || fn === "columnColor") ||
    !!config?.colorRules?.length;
  if (!enabled) return {};
  const value = config?.colorValueKey
    ? (row[config.colorValueKey] ?? sourceValue(raw, column))
    : sourceValue(raw, column);
  const rules = config?.colorRules ?? [
    { condition: "gt", value: 0, color: "green" },
    { condition: "lt", value: 0, color: "red" },
  ];
  let result: Partial<CSSStyleDeclaration> = {};
  for (const rule of rules) {
    const target = rule.value;
    const numeric = typeof value === "number" && typeof target === "number";
    const string = String(value ?? "").toLowerCase();
    const trigger = String(target ?? "").toLowerCase();
    const matches =
      rule.condition === "eq"
        ? value === target
        : rule.condition === "ne"
          ? value !== target
          : rule.condition === "contains"
            ? string.includes(trigger)
            : rule.condition === "notContains"
              ? !string.includes(trigger)
              : rule.condition === "between"
                ? typeof value === "number" &&
                  value >= (rule.range?.min ?? Number.NEGATIVE_INFINITY) &&
                  value <= (rule.range?.max ?? Number.POSITIVE_INFINITY)
                : numeric &&
                  (rule.condition === "gt"
                    ? value > target
                    : rule.condition === "gte"
                      ? value >= target
                      : rule.condition === "lt"
                        ? value < target
                        : rule.condition === "lte"
                          ? value <= target
                          : false);
    if (!matches) continue;
    const color = colors[rule.color] ?? rule.color;
    if (rule.fill) {
      const hex = color.replace("#", "");
      const full = hex.length === 3 ? [...hex].map((v) => v + v).join("") : hex;
      const red = Number.parseInt(full.slice(0, 2), 16);
      const green = Number.parseInt(full.slice(2, 4), 16);
      const blue = Number.parseInt(full.slice(4, 6), 16);
      result = {
        backgroundColor: color,
        color:
          !/^#([0-9a-f]{3}){1,2}$/i.test(color) ||
          (red * 299 + green * 587 + blue * 114) / 1000 > 128
            ? "#000000"
            : "#ffffff",
      };
    } else result.color = color;
  }
  return result;
}

type Point = { x: number; y: number; value: number };
export function sparklineMarkup(
  raw: unknown,
  change = 0,
  config?: Column["sparkline"],
  dimensions = { width: 110, height: 28 },
) {
  let values: unknown = raw;
  if (typeof raw === "string") {
    try {
      values = JSON.parse(raw);
    } catch {
      return "";
    }
  }
  if (!Array.isArray(values) || !values.length) return "";
  const options = config?.options ?? {};
  const type = config?.type ?? "line";
  const data = values
    .map((value, index) => ({
      x:
        typeof value === "object" && value !== null && !Array.isArray(value)
          ? Number((value as Record<string, unknown>)[options.xKey ?? "x"] ?? index)
          : Array.isArray(value)
            ? Number(value[0])
            : index,
      y:
        typeof value === "object" && value !== null && !Array.isArray(value)
          ? Number((value as Record<string, unknown>)[options.yKey ?? "y"])
          : Array.isArray(value)
            ? Number(value[1])
            : Number(value),
    }))
    .filter((point) => Number.isFinite(point.y));
  if (!data.length) return "";
  const min =
    options.min ??
    Math.min(...data.map((p) => p.y), type === "bar" ? 0 : Number.POSITIVE_INFINITY);
  const max =
    options.max ??
    Math.max(...data.map((p) => p.y), type === "bar" ? 0 : Number.NEGATIVE_INFINITY);
  const span = max - min || 1;
  const left = 3;
  const right = Math.max(left, dimensions.width - 3);
  const top = 3;
  const bottom = Math.max(top, dimensions.height - 3);
  const points: Point[] = data.map((point, index) => ({
    x:
      data.length === 1
        ? dimensions.width / 2
        : left + (index * (right - left)) / (data.length - 1),
    y: bottom - ((point.y - min) / span) * (bottom - top),
    value: point.y,
  }));
  const stroke = options.stroke ?? (change >= 0 ? "#22c55e" : "#ef4444");
  const fill = options.fill ?? stroke;
  const baseline =
    bottom - ((Math.max(min, Math.min(max, 0)) - min) / span) * (bottom - top);
  let output = options.axis?.stroke
    ? `<line x1="${left}" x2="${right}" y1="${baseline}" y2="${baseline}" stroke="${escapeHtml(options.axis.stroke)}" stroke-width="${options.axis.strokeWidth ?? 1}"/>`
    : "";
  const formatter =
    typeof options.customFormatter === "function"
      ? options.customFormatter
      : typeof options.customFormatter === "string"
        ? (new Function(
            "params",
            `return (${options.customFormatter})(params);`,
          ) as (params: { yValue: number; [key: string]: unknown }) => {
            fill?: string;
            stroke?: string;
            strokeWidth?: number;
            size?: number;
          })
        : undefined;
  if (type === "area")
    output += `<polygon points="${left},${baseline} ${points.map((p) => `${p.x},${p.y}`).join(" ")} ${right},${baseline}" fill="${escapeHtml(fill)}" opacity="${options.fillOpacity ?? 0.3}"/>`;
  if (type !== "bar")
    output += `<polyline points="${points.map((p) => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="${escapeHtml(stroke)}" stroke-width="${options.strokeWidth ?? 1.3}"/>`;
  for (const [index, point] of points.entries()) {
    const poi = options.pointsOfInterest;
    const style = {
      ...options.markers,
      ...(point.value === min ? poi?.minimum : {}),
      ...(point.value === max ? poi?.maximum : {}),
      ...(index === 0 || index === points.length - 1 ? poi?.firstLast : {}),
      ...(point.value >= 0
        ? poi?.positiveNegative?.positive
        : poi?.positiveNegative?.negative),
      ...formatter?.({
        yValue: point.value,
        datum: values[index],
        first: index === 0,
        last: index === points.length - 1,
        min: point.value === min,
        max: point.value === max,
        highlighted: false,
      }),
    };
    const tooltip =
      options.tooltip?.enabled === false
        ? ""
        : `<title>${escapeHtml(point.value)}</title>`;
    if (type === "bar") {
      const vertical = options.direction !== "horizontal";
      const band = (vertical ? right - left : bottom - top) / points.length;
      const padding = options.axis?.paddingInner ?? 0.2;
      const attrs = vertical
        ? `x="${left + index * band + (band * padding) / 2}" y="${Math.min(point.y, baseline)}" width="${Math.max(0.5, band * (1 - padding))}" height="${Math.abs(point.y - baseline)}"`
        : `x="${left}" y="${top + index * band + (band * padding) / 2}" width="${((point.value - min) / span) * (right - left)}" height="${Math.max(0.5, band * (1 - padding))}"`;
      output += `<rect ${attrs} fill="${escapeHtml(style.fill ?? fill)}" stroke="${escapeHtml(style.stroke ?? stroke)}" stroke-width="${style.strokeWidth ?? 0}" data-spark-value="${point.value}">${tooltip}</rect>`;
      if (options.label?.enabled)
        output += `<text x="${point.x}" y="${Math.max(top + 8, point.y - 2)}" text-anchor="middle" fill="${escapeHtml(options.label.color ?? "currentColor")}" font-size="${options.label.fontSize ?? 8}" font-family="${escapeHtml(options.label.fontFamily ?? "Inter")}" font-weight="${escapeHtml(options.label.fontWeight ?? "normal")}">${point.value}</text>`;
    } else {
      const size = style.size ?? 3;
      const radius = options.markers?.enabled ? size / 2 : 0;
      const attrs = `fill="${escapeHtml(style.fill ?? fill)}" stroke="${escapeHtml(style.stroke ?? stroke)}" stroke-width="${style.strokeWidth ?? 0}"`;
      if (radius && options.markers?.shape === "square")
        output += `<rect x="${point.x - radius}" y="${point.y - radius}" width="${size}" height="${size}" ${attrs}>${tooltip}</rect>`;
      else if (radius && options.markers?.shape === "diamond")
        output += `<path d="M${point.x},${point.y - radius}l${radius},${radius}l-${radius},${radius}l-${radius},-${radius}Z" ${attrs}>${tooltip}</path>`;
      else if (radius && options.markers?.shape === "triangle")
        output += `<path d="M${point.x},${point.y - radius}l${radius},${size}h-${size}Z" ${attrs}>${tooltip}</path>`;
      else if (
        radius &&
        (options.markers?.shape === "plus" || options.markers?.shape === "cross")
      )
        output += `<path d="M${point.x - radius},${point.y}h${size}M${point.x},${point.y - radius}v${size}" transform="rotate(${options.markers.shape === "cross" ? 45 : 0} ${point.x} ${point.y})" fill="none" stroke="${escapeHtml(style.stroke ?? style.fill ?? stroke)}" stroke-width="${style.strokeWidth ?? 1}">${tooltip}</path>`;
      else
        output += `<circle cx="${point.x}" cy="${point.y}" r="${radius}" ${attrs}>${tooltip}</circle>`;
      if (options.tooltip?.enabled !== false)
        output += `<circle cx="${point.x}" cy="${point.y}" r="4" fill="transparent" data-spark-value="${point.value}">${tooltip}</circle>`;
    }
  }
  return `<svg class="sparkline" width="100%" height="100%" viewBox="0 0 ${dimensions.width} ${dimensions.height}" role="img" aria-label="${config?.type ?? "line"} price trend">${output}</svg>`;
}
