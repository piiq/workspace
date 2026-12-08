import { deriveChartLegendItems } from "./ChartLegend";
import { categoryText } from "./data";
import { columnLabel } from "./model";
import type { ChartColumn, ChartModel, ChartRow } from "./types";

export type ChartTooltip = {
  heading?: string;
  title?: string;
  content?: string;
  data?: { label: string; value: string }[];
  color: string;
  symbol?: {
    marker?: {
      fill?: string;
      stroke?: string;
      fillOpacity?: number;
      strokeOpacity?: number;
      strokeWidth?: number;
      shape?: string;
      enabled?: boolean;
    };
    line?: {
      stroke: string;
      strokeWidth: number;
      strokeOpacity?: number;
      lineDash?: number[];
      lineDashOffset?: number;
    };
  };
  items?: ChartTooltip[];
};
export function renderChartTooltip(
  model: ChartModel,
  columns: ChartColumn[],
  row: ChartRow,
  field: string,
  index: number,
  detail?: Record<string, unknown>,
): ChartTooltip {
  const options = model.options!,
    baseStyle = options.series[field],
    waterfall = model.chartType === "waterfall",
    itemIndex = waterfall && Number(row[field]) < 0 ? 1 : 0,
    itemType = itemIndex ? "negative" : "positive",
    style = (
      waterfall
        ? {
            ...baseStyle,
            ...(model.profile === "stock"
              ? (options.themeParams[itemIndex ? "altDown" : "altUp"] as Record<
                  string,
                  unknown
                >)
              : {}),
            ...baseStyle?.items?.[itemType],
          }
        : baseStyle
    ) as (typeof options.series)[string] & {
      tooltipRenderer?: (
        params: Record<string, any>,
      ) => Record<string, any> | string;
    };
  const family =
    (
      {
        groupedColumn: "BarSeries",
        groupedBar: "BarSeries",
        stackedColumn: "BarSeries",
        stackedBar: "BarSeries",
        normalizedColumn: "BarSeries",
        normalizedBar: "BarSeries",
        line: "LineSeries",
        area: "AreaSeries",
        boxPlot: "BoxPlotSeries",
        radarLine: "RadarLine",
        radarArea: "RadarArea",
        radialColumn: "RadialColumn",
        radialBar: "RadialBar",
        nightingale: "Nightingale",
        heatmap: "HeatmapSeries",
        funnel: "FunnelSeries",
        pyramid: "PyramidSeries",
        scatter: "ScatterSeries",
        bubble: "BubbleSeries",
        treemap: "TreemapSeries",
        sunburst: "SunburstSeries",
        histogram: "HistogramSeries",
      } as Record<string, string>
    )[model.chartType] ??
    `${model.chartType[0].toUpperCase() + model.chartType.slice(1)}Series`;
  const name = (key: string) =>
    String(
      (options.series[key] as { name?: string } | undefined)?.name ??
        columnLabel(columns, key),
    );
  const selected = model.series ?? [],
    type = model.chartType,
    fieldIndex = Math.max(0, selected.indexOf(field)),
    xy = model.chartType === "scatter" || model.chartType === "bubble",
    stride = type === "bubble" ? 3 : 2,
    ordinal = xy
      ? model.paired === false
        ? Math.floor((fieldIndex - 1) / (stride - 1))
        : Math.floor(fieldIndex / stride)
      : fieldIndex,
    xKey = xy
      ? String(
          detail?.xField ??
            selected[model.paired === false ? 0 : ordinal * stride],
        )
      : model.category!,
    yKey = field,
    sizeKey = xy
      ? String(
          detail?.sizeField ??
            selected[
              model.paired === false
                ? 2 + ordinal * (stride - 1)
                : ordinal * stride + 2
            ],
        )
      : selected[0],
    legend = deriveChartLegendItems(model, [row], columns).find(
      (item) => item.field === field,
    ),
    pie = ["pie", "donut"].includes(type),
    paint = String(
      detail?.fill ??
        style?.fill ??
        (pie
          ? options.palette[
              ((index % options.palette.length) + options.palette.length) %
                options.palette.length
            ]
          : waterfall
            ? options.palette[itemIndex % options.palette.length]
            : (legend?.fill ??
              options.palette[Math.max(0, ordinal) % options.palette.length])),
    ),
    seriesType =
      model.seriesChartTypes?.find((item) => item.colId === field)?.chartType ??
      (type === "columnLineCombo"
        ? fieldIndex < Math.ceil(selected.length / 2)
          ? "groupedColumn"
          : "line"
        : type === "areaColumnCombo"
          ? fieldIndex < Math.ceil(selected.length / 2)
            ? "stackedArea"
            : "groupedColumn"
          : type === "customCombo"
            ? "line"
            : type),
    line =
      /line|area/i.test(seriesType) &&
      !["radialColumn", "radialBar"].includes(seriesType),
    area = /area/i.test(seriesType),
    formatValue = (
      value: unknown,
      maximumFractionDigits = model.profile === "stock" ? 3 : 2,
    ) =>
      typeof value === "number"
        ? value.toLocaleString("en-US", {
            maximumFractionDigits,
            useGrouping: model.profile !== "stock",
          })
        : String(value ?? ""),
    format = (key: string) => formatValue(row[key]);
  const defaults: ChartTooltip = {
    heading: categoryText(row[model.category!] ?? index + 1),
    data: [
      {
        label: name(field),
        value: format(field),
      },
    ],
    color: paint,
    symbol: {
      marker: {
        fill: paint,
        stroke:
          style?.stroke ??
          (waterfall
            ? options.strokes[itemIndex % options.strokes.length]
            : legend?.stroke) ??
          options.strokes[Math.max(0, ordinal) % options.strokes.length],
        fillOpacity: style?.fillOpacity ?? 1,
        strokeOpacity: style?.strokeOpacity ?? 1,
        strokeWidth:
          line || xy
            ? (style?.markerStrokeWidth ?? 0)
            : (style?.strokeWidth ?? 0),
        ...(line || xy ? { shape: style?.markerShape ?? "circle" } : {}),
        ...(line ? { enabled: area || style?.markers } : {}),
      },
      ...(line
        ? {
            line: {
              stroke:
                style?.stroke ??
                (area
                  ? options.strokes[fieldIndex % options.strokes.length]
                  : paint),
              strokeWidth: style?.strokeWidth ?? 2,
              strokeOpacity: style?.strokeOpacity ?? 1,
              lineDashOffset: style?.lineDashOffset,
              lineDash:
                style?.lineDashLength !== undefined
                  ? [style.lineDashLength]
                  : style?.lineDash === "dot"
                    ? [1, 3]
                    : style?.lineDash === "dash"
                      ? [4, 4]
                      : [],
            },
          }
        : {}),
    },
  };
  if (xy) {
    delete defaults.heading;
    defaults.title = `${name(yKey)} vs ${name(xKey)}`;
    defaults.data = [yKey, xKey, ...(type === "bubble" ? [sizeKey] : [])].map(
      (key) => ({ label: name(key), value: format(key) }),
    );
  }
  if (pie) {
    defaults.title = name(field);
    defaults.data = [{ label: "", value: format(field) }];
  }
  if (type === "histogram") {
    delete defaults.heading;
    defaults.data = [
      {
        label: name(field),
        value: `${detail?.min} - ${detail?.max}`,
      },
      { label: "Frequency", value: format(field) },
    ];
  }
  if (["funnel", "coneFunnel"].includes(type)) {
    delete defaults.heading;
    defaults.data = [
      { label: categoryText(row[model.category!]), value: format(field) },
    ];
  }
  if (["heatmap", "treemap", "sunburst"].includes(type)) {
    defaults.title = String(
      detail?.title ?? categoryText(row[model.category!]),
    );
    delete defaults.heading;
    if (type === "treemap")
      defaults.data = (
        detail?.hierarchyGroup || !selected.length
          ? []
          : [...selected.slice(1, 2), selected[0]]
      ).map((key) => ({
        label: name(key),
        value: format(key),
      }));
    if (type === "sunburst") {
      if (selected.length && !detail?.hierarchyGroup)
        defaults.heading = format(selected[0]);
      defaults.data = [];
    }
  }
  if (model.chartType === "boxPlot" && detail) {
    defaults.title = name(field);
    defaults.data = [
      ["Min", "min"],
      ["Q1", "q1"],
      ["Median", "median"],
      ["Q3", "q3"],
      ["Max", "max"],
    ].map(([label, key]) => ({
      label,
      value:
        model.profile === "stock"
          ? formatValue(detail[key])
          : String(detail[key]),
    }));
  }
  if (["rangeBar", "rangeArea"].includes(model.chartType)) {
    defaults.title = name(field);
    defaults.data = [];
  }
  if (model.profile === "stock") {
    if (type.startsWith("normalized"))
      defaults.data = [
        { label: name(field), value: `${formatValue(row[field], 0)}%` },
      ];
    if (xy)
      defaults.data = [xKey, yKey, ...(type === "bubble" ? [sizeKey] : [])].map(
        (key) => ({
          label: name(key),
          value:
            key === sizeKey && type === "bubble"
              ? formatValue(row[key], 2)
              : format(key),
        }),
      );
    if (pie) {
      delete defaults.heading;
      defaults.title = type === "pie" ? "" : name(field);
      defaults.data = [
        { label: categoryText(row[model.category!]), value: format(field) },
      ];
    }
    if (["rangeBar", "rangeArea"].includes(type)) {
      delete defaults.title;
      defaults.data = [
        {
          label: name(field),
          value: `${formatValue(detail?.min)} - ${formatValue(detail?.max)}`,
        },
      ];
    }
    if (type === "pyramid") {
      delete defaults.heading;
      defaults.data = [
        {
          label: categoryText(row[model.category!]),
          value: String(row[field] ?? ""),
        },
      ];
    }
    if (["treemap", "sunburst"].includes(type)) {
      delete defaults.heading;
      defaults.data = detail?.hierarchyGroup
        ? []
        : selected.slice(0, 2).map((key) => ({
            label: name(key),
            value: String(row[key] ?? ""),
          }));
    }
    if (type === "heatmap") {
      defaults.title = "";
      defaults.data = [
        {
          label: name(model.category!),
          value: categoryText(row[model.category!]),
        },
        { label: name(field), value: String(row[field] ?? "") },
      ];
    }
  }
  if (!style?.tooltipRenderer) return defaults;
  const getColumn = (field: string) => {
    const column = columns.find((item) => (item.field ?? item.colId) === field);
    return column ? { getColDef: () => column } : undefined;
  };
  const value = style.tooltipRenderer({
    datum: detail ? { ...row, "min:0": detail.min, "max:0": detail.max } : row,
    xKey,
    yKey: ["rangeBar", "rangeArea"].includes(model.chartType)
      ? undefined
      : yKey,
    ...(["rangeBar", "rangeArea"].includes(model.chartType)
      ? {
          yLowKey: "min:0",
          yHighKey: "max:0",
          yLowName: "Min",
          yHighName: "Max",
        }
      : {}),
    sizeKey,
    angleKey: field,
    calloutLabelKey: model.category,
    labelKey: field,
    xName: name(xKey),
    yName: name(yKey),
    sizeName: name(sizeKey),
    title: name(field),
    seriesId: `${family}-1`,
    context: {
      api: {
        getColumn,
        getColumnDef: (field: string) => getColumn(field)?.getColDef(),
      },
    },
  });
  return typeof value === "string"
    ? { ...defaults, content: value }
    : Object.keys(value ?? {}).length
      ? { ...defaults, ...value }
      : defaults;
}

export function combineChartTooltips(items: ChartTooltip[]): ChartTooltip {
  const first = items[0];
  return items.length < 2
    ? first
    : {
        color: first.color,
        heading: first.heading,
        items: items.map((item) =>
          item.heading === first.heading
            ? { ...item, heading: undefined }
            : item,
        ),
      };
}
