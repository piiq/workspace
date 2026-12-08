import { cloneDeep } from "lodash";
import { chartControlSchemas, type ChartControlSpec } from "./control-schema";
import type { ChartModel } from "./types";

export const controlKey = (field: ChartControlSpec) =>
  [...field.path, field.label].join("/");
export const predefinedWeightKey = (
  model: ChartModel,
  field: ChartControlSpec,
  family: string,
) =>
  `${model.chartType}/${field.path[0] === "Series" ? family : ""}/${controlKey(field)}/predefined`;
export function controlStyleFamily(type: string): string {
  if (
    [
      "groupedColumn",
      "stackedColumn",
      "normalizedColumn",
      "groupedBar",
      "stackedBar",
      "normalizedBar",
      "Column",
    ].includes(type)
  )
    return "bar";
  if (["line", "stackedLine", "normalizedLine", "Line"].includes(type))
    return "line";
  if (["area", "stackedArea", "normalizedArea", "Area"].includes(type))
    return "area";
  return type;
}
export function seriesFamily(type: string) {
  if (["columnLineCombo", "customCombo"].includes(type)) return "Line";
  if (type === "areaColumnCombo") return "Area";
  if (
    type.toLowerCase().includes("column") ||
    type.toLowerCase().includes("bar")
  )
    return type.startsWith("radial") ? "Radial Bar" : "Column";
  if (type.toLowerCase().includes("area")) return "Area";
  if (type.toLowerCase().includes("line")) return "Line";
  return type;
}
export function controlSeriesFields(model: ChartModel, selectedFamily: string) {
  const fields = model.series ?? [];
  if (
    !["columnLineCombo", "areaColumnCombo", "customCombo"].includes(
      model.chartType,
    )
  )
    return fields;
  return fields.filter((field, index) => {
    const type =
      model.seriesChartTypes?.find((value) => value.colId === field)
        ?.chartType ??
      (model.chartType === "columnLineCombo"
        ? index < Math.ceil(fields.length / 2)
          ? "groupedColumn"
          : "line"
        : model.chartType === "areaColumnCombo"
          ? index < Math.ceil(fields.length / 2)
            ? "stackedArea"
            : "groupedColumn"
          : "line");
    return seriesFamily(type) === selectedFamily;
  });
}
function fontPath(label: string) {
  return {
    Font: "fontFamily",
    Weight: "fontWeight",
    Size: "fontSize",
    Color: "color",
  }[label];
}
export function controlPath(
  field: ChartControlSpec,
  itemType = "positive",
): string[] {
  const [section, group, subgroup] = field.path,
    label = field.label,
    font = fontPath(label),
    path = (value: string) => value.split(".");
  if (section === "Chart Style")
    return path(
      group === "Padding"
        ? `padding.${label.toLowerCase()}`
        : label === "Background"
          ? "backgroundVisible"
          : "background",
    );
  if (section === "Titles") {
    const root =
        group === "Chart Title"
          ? "title"
          : group === "Subtitle"
            ? "subtitle"
            : group === "Polar Axis Title"
              ? "polarTitle"
              : group === "Horizontal Axis Title"
                ? "axes.x"
                : "axes.y",
      axis = root.startsWith("axes");
    return path(
      `${root}.${font ? `${axis ? "titleFont" : "font"}.${font}` : label === "Title" ? (axis ? "title" : "text") : label === "Spacing" ? (axis ? "titleSpacing" : "spacing") : axis ? "titleEnabled" : "enabled"}`,
    );
  }
  if (section === "Legend") {
    const gradient = [
      "Reverse Direction",
      "Thickness",
      "Preferred Length",
    ].some((name) => field.label === name);
    const key = {
      Enabled: "enabled",
      Position: "position",
      Spacing: "spacing",
      "Marker Size": "markerSize",
      "Marker Stroke": "markerStrokeWidth",
      "Item Spacing": "markerPadding",
      "Horizontal Spacing": "itemPaddingX",
      "Vertical Spacing": "itemPaddingY",
      "Reverse Direction": "reverse",
      Thickness: "thickness",
      "Preferred Length": "length",
    }[label];
    return path(
      `${gradient ? "gradientLegend" : "legend"}.${font ? `font.${font}` : key}`,
    );
  }
  if (section === "Horizontal Axis" || section === "Vertical Axis") {
    const root = `axes.${section === "Horizontal Axis" ? "x" : "y"}`;
    const key =
      group === "Grid Lines"
        ? {
            "Grid Lines": "grid",
            Color: "gridColor",
            Thickness: "gridWidth",
            "Line Dash": "gridDashLength",
          }[label]
        : group === "Ticks"
          ? {
              Ticks: "ticks",
              Color: "tickColor",
              Width: "tickWidth",
              Length: "tickSize",
            }[label]
          : group === "Labels"
            ? font
              ? `font.${font}`
              : {
                  Padding: "labelSpacing",
                  "Auto Rotate": "autoRotate",
                  "Rotation °": "rotation",
                }[label]
            : {
                "Axis Type": "type",
                "Time Format": "format",
                Position: "position",
                Color: "lineColor",
                Thickness: "lineWidth",
              }[label];
    if (key) return path(`${root}.${key}`);
  }
  if (section === "Polar Axis") {
    const key =
      group === "Labels"
        ? font
          ? `polarAxis.font.${font}`
          : "polarOrientation"
        : group === "Padding"
          ? `polarAxis.${label === "Group Padding" ? "groupPadding" : "seriesPadding"}`
          : {
              Color: "polarAxis.lineColor",
              Thickness: "polarAxis.lineWidth",
              Shape: "polarShape",
              "Inner Radius": "polarInnerRadius",
            }[label];
    if (key) return path(key);
  }
  if (section === "Series") {
    if (label === "Tooltip Mode") return ["tooltipMode"];
    if (group === "Tooltips") return ["tooltip"];
    if (label === "Bin count") return ["histogramBins"];
    if (label === "Series Type" || label === "Item Type") return ["$selection"];
    let key: string | undefined;
    if (group === "Tooltips") key = "tooltip";
    else if (group === "Markers")
      key = {
        Markers: "markers",
        Shape: "markerShape",
        Size: "markerSize",
        "Stroke Width": "markerStrokeWidth",
      }[label];
    else if (group === "Callout Labels")
      key =
        subgroup === "Callout"
          ? {
              Length: "calloutLength",
              "Stroke Width": "calloutStrokeWidth",
              Offset: "calloutOffset",
            }[label]
          : font
            ? `calloutFont.${font}`
            : "calloutLabels";
    else if (group === "Sector Labels")
      key = font
        ? `sectorFont.${font}`
        : label === "Position Ratio"
          ? "sectorPosition"
          : "sectorLabels";
    else if (group === "Labels" || subgroup === "Item Labels")
      key = font
        ? `labelFont.${font}`
        : {
            Labels: "labels",
            "Item Labels": "labels",
            Placement: "labelPlacement",
            Padding: "labelPadding",
          }[label];
    else if (group === "Shadow")
      key = {
        Shadow: "shadow",
        Color: "shadowColor",
        Blur: "shadowBlur",
        "X Offset": "shadowX",
        "Y Offset": "shadowY",
      }[label];
    else if (group === "Whisker")
      key = {
        Color: "whiskerColor",
        "Stroke Width": "whiskerWidth",
        "Line Opacity": "whiskerOpacity",
        "Line Dash": "whiskerDashLength",
        "Dash Offset": "whiskerDashOffset",
      }[label];
    else if (group === "Cap") key = "capRatio";
    else if (group === "Connector Line")
      key = {
        Color: "connectorColor",
        "Stroke Width": "connectorWidth",
        "Line Opacity": "connectorOpacity",
        "Line Dash": "connectorDashLength",
      }[label];
    else if (group === "Group")
      key = label === "Padding" ? "groupPadding" : "groupSpacing";
    else if (group === "Tile")
      key = label === "Padding" ? "tilePadding" : "tileSpacing";
    else if (group === "Drop-Off")
      key = {
        "Drop-Off": "dropoff",
        "Stroke Width": "dropoffStrokeWidth",
        "Line Dash": "dropoffDashLength",
        "Line Opacity": "dropoffStrokeOpacity",
        "Fill Opacity": "dropoffOpacity",
      }[label];
    else if (group === "Stage Labels")
      key = font ? `stageFont.${font}` : "stageLabels";
    else
      key = {
        "Stroke Width": "strokeWidth",
        "Line Width": "strokeWidth",
        "Line Dash": "lineDashLength",
        "Line Opacity": "strokeOpacity",
        "Fill Opacity": "fillOpacity",
        "Line Color": "stroke",
        Shape: "markerShape",
        Size: "markerSize",
        "Minimum Size": "markerSize",
        "Maximum Size": "markerMaxSize",
      }[label];
    if (key)
      return path(
        `series.$field.${group === "Series Items" ? `items.${itemType}.` : ""}${key}`,
      );
  }
  throw new Error(`Unknown chart control binding: ${controlKey(field)}`);
}
function get(object: unknown, path: string[]) {
  return path.reduce(
    (value, key) => value?.[key],
    object as Record<string, any>,
  );
}
function put(object: Record<string, any>, path: string[], value: unknown) {
  let target = object;
  for (const key of path.slice(0, -1)) target = target[key] ??= {};
  target[path.at(-1)!] = value;
}
export function readControl(
  model: ChartModel,
  field: ChartControlSpec,
  selectedFamily: string,
  itemType = "positive",
) {
  const stageKey = `${controlStyleFamily(model.chartType)}/${controlKey(field)}`;
  if (
    field.path[1] === "Stage Labels" &&
    Object.hasOwn(model.controlValues ?? {}, stageKey)
  )
    return model.controlValues![stageKey];
  if (field.path[0] === "Titles" && field.path[1] === "Polar Axis Title")
    return model.controlValues?.[controlKey(field)] ?? field.value ?? "";
  let path = controlPath(field, itemType);
  if (path[0] === "$selection")
    return field.label === "Series Type" ? selectedFamily : itemType;
  if (
    path[0] === "legend" &&
    ["heatmap", "treemap", "sunburst"].includes(model.chartType)
  )
    path[0] = "gradientLegend";
  const seriesFields = controlSeriesFields(model, selectedFamily);
  path = path.map((key) => (key === "$field" ? (seriesFields[0] ?? "") : key));
  const value = get(model.options, path);
  if (field.label === "Tooltip Mode")
    return value ?? model.options!.tooltipMode;
  if (field.label === "Auto Rotate") {
    const axis = get(model.options, path.slice(0, -1));
    return axis.rotationExplicit || axis.rotation
      ? false
      : (axis.autoRotate ??
          (axis.type === "category" && !model.groupedCategory));
  }
  if (field.path[0] === "Titles" && field.label === "Title" && value === "") {
    const enabled = get(model.options, [
      ...path.slice(0, -1),
      path[0] === "axes" ? "titleEnabled" : "enabled",
    ]);
    if (!enabled) return field.value ?? "";
  }
  if (field.label === "Weight") {
    const italic =
      get(model.options, [...path.slice(0, -1), "fontStyle"]) === "italic";
    if (value === "bold") return italic ? "boldItalic" : "bold";
    if (value === "normal") return italic ? "italic" : "normal";
    return value === undefined
      ? String(field.value ?? "Predefined").toLowerCase()
      : "predefined";
  }
  if (field.label === "Axis Type")
    return (
      get(model.options, [...path.slice(0, -1), "controlType"]) ?? field.value
    );
  return value ?? field.value ?? "";
}
export function changeControl(
  model: ChartModel,
  field: ChartControlSpec,
  value: unknown,
  selectedFamily: string,
  itemType = "positive",
) {
  const next = cloneDeep(model),
    path = controlPath(field, itemType),
    options = next.options!,
    originalValue = String(value);
  const weightKey = predefinedWeightKey(model, field, selectedFamily);
  if (
    field.label === "Weight" &&
    !Object.hasOwn(next.controlValues ?? {}, weightKey)
  ) {
    const target = path.map((key) =>
        key === "$field"
          ? (controlSeriesFields(model, selectedFamily)[0] ?? "")
          : key,
      ),
      weight = get(model.options, target),
      style =
        get(model.options, [...target.slice(0, -1), "fontStyle"]) ?? "normal";
    if (weight !== undefined && !["normal", "bold"].includes(String(weight)))
      (next.controlValues ??= {})[weightKey] = { weight, style };
  }
  if (field.path[0] === "Titles" && field.path[1] === "Polar Axis Title")
    (next.controlValues ??= {})[controlKey(field)] = value;
  if (field.path[1] === "Stage Labels") {
    const values = (next.controlValues ??= {}),
      family = controlStyleFamily(model.chartType);
    for (const stageField of chartControlSchemas[model.chartType].fields.filter(
      (candidate) => candidate.path[1] === "Stage Labels",
    )) {
      const key = `${family}/${controlKey(stageField)}`;
      if (!Object.hasOwn(values, key))
        values[key] = readControl(model, stageField, selectedFamily, itemType);
    }
    values[`${family}/${controlKey(field)}`] = value;
  }
  if (path[0] === "$selection") return next;
  if (
    path[0] === "legend" &&
    ["heatmap", "treemap", "sunburst"].includes(model.chartType)
  )
    path[0] = "gradientLegend";
  if (
    ["Position", "Shape", "Orientation", "Placement", "Item Type"].includes(
      field.label,
    ) ||
    field.label === "Axis Type"
  )
    value = String(value).toLowerCase();
  if (
    field.type === "range" ||
    field.type === "number" ||
    field.label === "Size"
  )
    value = Number(value);
  if (field.label === "Tooltip Mode")
    value = ["multiple", "shared"].includes(String(value).toLowerCase())
      ? "shared"
      : String(value).toLowerCase() === "compact"
        ? "compact"
        : "single";
  if (field.label === "Weight")
    value =
      String(value).toLowerCase() === "predefined"
        ? ((next.controlValues?.[weightKey] as { weight?: unknown } | undefined)
            ?.weight ?? 400)
        : String(value).toLowerCase().includes("bold")
          ? "bold"
          : "normal";
  const targets = path.includes("$field")
    ? controlSeriesFields(model, selectedFamily).map((field) =>
        path.map((key) => (key === "$field" ? field : key)),
      )
    : [path];
  for (const target of targets) {
    if (target[0] === "polarTitle" && !options.polarTitle)
      options.polarTitle = {
        enabled: false,
        text: "",
        spacing: 10,
        font: {
          fontFamily: String(
            options.themeParams.fontFamily ?? "Verdana, sans-serif",
          ),
          fontWeight: String(options.themeParams.fontWeight ?? 400),
          fontSize: 13,
          color: String(
            options.themeParams.textColor ?? options.legend.font.color,
          ),
        },
      };
    const fontIndex = target.findIndex((key) =>
      [
        "font",
        "titleFont",
        "labelFont",
        "calloutFont",
        "sectorFont",
        "stageFont",
      ].includes(key),
    );
    if (fontIndex >= 0 && !get(options, target.slice(0, fontIndex + 1))) {
      const field = target[0] === "series" ? target[1] : undefined,
        key = target[fontIndex],
        style = field ? options.series[field] : undefined;
      const base =
        key === "sectorFont"
          ? style?.labelFont
          : key === "calloutFont"
            ? { ...options.axes.x.font, fontSize: 12 }
            : key === "stageFont"
              ? {
                  ...options.axes.x.font,
                  fontSize: Number(options.themeParams.fontSize ?? 12),
                }
              : options.axes.x.font;
      put(options, target.slice(0, fontIndex + 1), { ...base });
    }
    put(options, target, value);
    if (target[0] === "series" && target.at(-1) === "markers")
      put(options, [...target.slice(0, -1), "markersExplicit"], true);
    if (target.join(".") === "legend.enabled")
      options.legend.enabledExplicit = true;
    if (field.label === "Weight")
      put(
        options,
        [...target.slice(0, -1), "fontStyle"],
        originalValue === "predefined"
          ? ((
              next.controlValues?.[weightKey] as { style?: unknown } | undefined
            )?.style ?? "normal")
          : ["italic", "boldItalic"].includes(originalValue)
            ? "italic"
            : "normal",
      );
    if (target[0] === "axes" && target.at(-1) === "type")
      put(options, [...target.slice(0, -1), "controlType"], value);
    if (target[0] === "axes" && target.at(-1) === "rotation")
      put(options, [...target.slice(0, -1), "rotationExplicit"], true);
    if (target[0] === "axes" && target.at(-1) === "autoRotate") {
      const axis = target.slice(0, -1),
        key = `${axis.join(".")}.rotationBeforeAutoRotate`;
      if (value) {
        (next.controlValues ??= {})[key] = {
          rotation: get(model.options, [...axis, "rotation"]),
          explicit: get(model.options, [...axis, "rotationExplicit"]),
        };
        put(options, [...axis, "rotation"], 0);
        put(options, [...axis, "rotationExplicit"], false);
      } else {
        const previous = next.controlValues?.[key] as
          | { rotation?: number; explicit?: boolean }
          | undefined;
        put(options, [...axis, "rotation"], previous?.rotation ?? 0);
        put(
          options,
          [...axis, "rotationExplicit"],
          previous?.explicit ?? false,
        );
      }
    }
    if (target.at(-1) === "lineWidth")
      put(options, [...target.slice(0, -1), "line"], Number(value) > 0);
    if (field.type === "checkbox" && value && field.path[0] === "Titles") {
      const titleField = chartControlSchemas[model.chartType].fields.find(
        (candidate) =>
          candidate.path.join("/") === field.path.join("/") &&
          candidate.label === "Title",
      );
      const titlePath = titleField && controlPath(titleField);
      if (titlePath && !get(options, titlePath))
        put(
          options,
          titlePath,
          field.path[1] === "Polar Axis Title"
            ? "Axis Title"
            : titleField!.value,
        );
    }
  }
  if (path[0] === "series" && path[1] === "$field") {
    const combo = [
        "columnLineCombo",
        "areaColumnCombo",
        "customCombo",
      ].includes(model.chartType),
      family = controlStyleFamily(combo ? selectedFamily : model.chartType),
      defaults = (options.seriesDefaults ??= {}),
      style = (defaults[family] ??= {}),
      relative = path.slice(2);
    put(style, relative, value);
    if (relative.length === 1 && relative[0] === "markers")
      style.markersExplicit = true;
    if (field.label === "Weight")
      put(
        style,
        [...relative.slice(0, -1), "fontStyle"],
        originalValue === "predefined"
          ? ((
              next.controlValues?.[weightKey] as { style?: unknown } | undefined
            )?.style ?? "normal")
          : ["italic", "boldItalic"].includes(originalValue)
            ? "italic"
            : "normal",
      );
  }
  return next;
}
