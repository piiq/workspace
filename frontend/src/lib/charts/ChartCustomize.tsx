import { useMemo, useRef, useState } from "react";
import {
  ControlAngle,
  ControlCheck,
  ControlColor,
  ControlGroup,
  ControlNumber,
  ControlSelect,
  ControlText,
  useChartControlTheme,
  type ControlChoice,
} from "./ChartControlFields";
import {
  changeControl,
  controlKey,
  predefinedWeightKey,
  readControl,
  seriesFamily,
} from "./control-bindings";
import {
  chartControlSchemas,
  type ChartControlSchema,
  type ChartControlSpec,
} from "./control-schema";
import { resolveHistogramBins } from "./figure";
import type { ChartModel, ChartRow } from "./types";

const fontFamilies = [
  "Arial, sans-serif",
  "Aria Black, sans-serif",
  "Book Antiqua,  serif",
  "Charcoal, sans-serif",
  "Comic Sans MS, cursive",
  "Courier, monospace",
  "Courier New, monospace",
  "Gadget, sans-serif",
  "Geneva, sans-serif",
  "Helvetica, sans-serif",
  "Impact, sans-serif",
  "Lucida Console, monospace",
  "Lucida Grande, sans-serif",
  "Lucida Sans Unicode,  sans-serif",
  "Monaco, monospace",
  "Palatino Linotype, serif",
  "Palatino, serif",
  "Times New Roman, serif",
  "Times, serif",
  "Verdana, sans-serif",
].sort();
const titleCase = (value: string) =>
  value.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
function choices(
  field: ChartControlSpec,
  value: unknown,
  families: string[],
  predefinedWeight = false,
): ControlChoice[] {
  switch (field.label) {
    case "Font":
      return fontFamilies.includes(String(value))
        ? fontFamilies
        : [...fontFamilies, String(value)].sort();
    case "Weight":
      return [
        ...(String(field.value).toLowerCase() === "predefined" ||
        value === "predefined" ||
        predefinedWeight
          ? [{ value: "predefined", label: "Predefined" }]
          : []),
        { value: "normal", label: "Normal" },
        { value: "bold", label: "Bold" },
        { value: "italic", label: "Italic" },
        { value: "boldItalic", label: "Bold Italic" },
      ];
    case "Size":
      return [
        ...new Set([
          8,
          10,
          12,
          14,
          16,
          18,
          20,
          22,
          24,
          26,
          28,
          30,
          32,
          34,
          36,
          String(value) === "undefined" ? "undefined" : Number(value),
        ]),
      ]
        .sort((a, b) => Number(a) - Number(b))
        .map(String);
    case "Series Type":
      return ["Area", "Column", "Line"].filter((family) =>
        families.includes(family),
      );
    case "Item Type":
      return ["positive", "negative"].map((value) => ({
        value,
        label: titleCase(value),
      }));
    case "Tooltip Mode":
      return [
        { value: "single", label: "Single" },
        { value: "shared", label: "Multiple" },
        { value: "compact", label: "Compact" },
      ];
    case "Position":
      return (
        field.path[0] === "Legend"
          ? ["top", "right", "bottom", "left"]
          : field.path[0] === "Horizontal Axis"
            ? ["top", "bottom"]
            : ["left", "right"]
      ).map((value) => ({ value, label: titleCase(value) }));
    case "Axis Type":
      return ["category", "number", "time"].map((value) => ({
        value,
        label: titleCase(value),
      }));
    case "Time Format":
      return [
        ["%d/%m/%Y", "DD/MM/YYYY"],
        ["%m/%d/%Y", "MM/DD/YYYY"],
        ["%d/%m/%y", "DD/MM/YY"],
        ["%m/%d/%y", "MM/DD/YY"],
        ["%d.%e.%y", "DD.M.YY"],
        ["%e.%d.%y", "M.DD.YY"],
        ["%Y-%m-%d", "YYYY-MM-DD"],
        ["%d %B %Y", "DD MMMM YYYY"],
        ["%H:%M:%S", "HH:MM:SS"],
        ["%I:%M:%S %p", "HH:MM:SS AM/PM"],
      ].map(([value, label]) => ({ value, label }));
    case "Shape":
      return (
        field.path[0] === "Polar Axis"
          ? ["circle", "polygon"]
          : [
              "square",
              "circle",
              "cross",
              "diamond",
              "plus",
              "triangle",
              "heart",
            ]
      ).map((value) => ({ value, label: titleCase(value) }));
    case "Orientation":
      return ["fixed", "parallel", "perpendicular"].map((value) => ({
        value,
        label: titleCase(value),
      }));
    case "Placement":
      return ["inside", "outside"].map((value) => ({
        value,
        label: titleCase(value),
      }));
    default:
      throw new Error(`Unknown chart select: ${controlKey(field)}`);
  }
}
type GroupNode = {
  title: string;
  path: string[];
  collapsible: boolean;
  fields: ChartControlSpec[];
  children: GroupNode[];
  order: number;
};
function tree(schema: ChartControlSchema) {
  const nodes = new Map<string, GroupNode>();
  for (const group of schema.groups) {
    const key = group.path.join("/");
    if (!nodes.has(key))
      nodes.set(key, {
        title: group.title,
        path: group.path,
        collapsible: group.expanded !== null,
        fields: [],
        children: [],
        order: Infinity,
      });
  }
  for (const [index, field] of schema.fields.entries()) {
    const node = nodes.get(field.path.join("/"));
    if (!node)
      throw new Error(`Chart field has no group: ${controlKey(field)}`);
    node.fields.push(field);
    for (const parent of nodes.values())
      if (
        field.path.slice(0, parent.path.length).join("/") ===
        parent.path.join("/")
      )
        parent.order = Math.min(parent.order, index);
  }
  const roots: GroupNode[] = [];
  for (const node of nodes.values()) {
    const parent = nodes.get(node.path.slice(0, -1).join("/"));
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots.sort((a, b) => a.order - b.order);
}
export function ChartCustomize({
  model,
  change,
  rows,
}: {
  model: ChartModel;
  change: (model: ChartModel) => void;
  rows: ChartRow[];
}) {
  const root = useRef<HTMLDivElement>(null),
    [selected, setSelected] = useState(""),
    [itemType, setItemType] = useState("positive"),
    available = [
      ...new Set(
        (model.series ?? []).map((field, index) =>
          seriesFamily(
            model.seriesChartTypes?.find((value) => value.colId === field)
              ?.chartType ??
              (model.chartType === "columnLineCombo"
                ? index < Math.ceil((model.series?.length ?? 0) / 2)
                  ? "groupedColumn"
                  : "line"
                : model.chartType === "areaColumnCombo"
                  ? index < Math.ceil((model.series?.length ?? 0) / 2)
                    ? "stackedArea"
                    : "groupedColumn"
                  : model.chartType === "customCombo"
                    ? "line"
                    : model.chartType),
          ),
        ),
      ),
    ],
    baseSchema = chartControlSchemas[model.chartType],
    defaultSelected = String(
      baseSchema.fields.find((field) => field.label === "Series Type")?.value ??
        available[0] ??
        "",
    ),
    family = available.includes(selected)
      ? selected
      : available.includes(defaultSelected)
        ? defaultSelected
        : (available[0] ?? defaultSelected),
    schema = useMemo(() => {
      if (
        !["columnLineCombo", "areaColumnCombo", "customCombo"].includes(
          model.chartType,
        )
      )
        return baseSchema;
      const source =
          chartControlSchemas[
            family === "Column"
              ? "groupedColumn"
              : family === "Area"
                ? "area"
                : "line"
          ],
        seriesFields = source.fields.filter(
          (field) => field.path[0] === "Series",
        ),
        originalSeriesType = baseSchema.fields.find(
          (field) => field.label === "Series Type",
        )!,
        before = baseSchema.fields.filter(
          (field) => field.path[0] !== "Series",
        );
      const fields: ChartControlSpec[] = [];
      let inserted = false;
      for (const field of baseSchema.fields) {
        if (field.path[0] !== "Series") fields.push(field);
        else if (!inserted) {
          fields.push(originalSeriesType, ...seriesFields);
          inserted = true;
        }
      }
      const index = baseSchema.groups.findIndex(
          (group) => group.path[0] === "Series",
        ),
        groups = baseSchema.groups.filter(
          (group) => group.path[0] !== "Series",
        );
      groups.splice(
        index,
        0,
        ...source.groups.filter((group) => group.path[0] === "Series"),
      );
      return { groups, fields };
    }, [baseSchema, model.chartType, family]),
    roots = useMemo(() => tree(schema), [schema]);
  useChartControlTheme(root);
  const changed = (field: ChartControlSpec, value: unknown) => {
    if (field.label === "Series Type") {
      setSelected(String(value));
      return;
    }
    if (field.label === "Item Type") {
      setItemType(String(value));
      return;
    }
    change(changeControl(model, field, value, family, itemType));
  };
  const fieldNode = (field: ChartControlSpec) => {
    if (field.path[0].endsWith("Axis") && field.path[0] !== "Polar Axis") {
      const axis =
        model.options!.axes[field.path[0] === "Horizontal Axis" ? "x" : "y"];
      if (field.label === "Time Format" && axis.type !== "time") return null;
      if (field.label === "Axis Type") {
        const categoryAxis =
            (model.options!.direction === "horizontal"
              ? "Vertical Axis"
              : "Horizontal Axis") === field.path[0],
          dimensions = model.categories?.length
            ? model.categories
            : [model.category ?? "__category__"],
          numeric = dimensions.every(
            (field) =>
              ["__category__", "AG-GRID-DEFAULT-CATEGORY"].includes(field) ||
              Number.isFinite(Number.parseFloat(String(rows[0]?.[field]))),
          );
        if (
          !categoryAxis ||
          !numeric ||
          model.groupedCategory ||
          model.switchCategorySeries ||
          [
            "heatmap",
            "histogram",
            "boxPlot",
            "rangeBar",
            "scatter",
            "bubble",
          ].includes(model.chartType)
        )
          return null;
      }
      const categoryAxis =
        (model.options!.direction === "horizontal"
          ? "Vertical Axis"
          : "Horizontal Axis") === field.path[0];
      if (
        field.label === "Auto Rotate" &&
        model.groupedCategory &&
        categoryAxis
      )
        return null;
      if (
        field.label === "Rotation °" &&
        (axis.autoRotate ??
          (axis.type === "category" && !model.groupedCategory)) &&
        !axis.rotationExplicit &&
        !axis.rotation
      )
        return null;
    }
    let value = readControl(model, field, family, itemType);
    if (field.label === "Bin count" && !model.options!.histogramBins)
      value = resolveHistogramBins(
        rows.map((row) => row[model.series?.[0] ?? ""]),
      ).length;
    if (field.label === "Tooltip Mode")
      value =
        String(value).toLowerCase() === "multiple"
          ? "shared"
          : String(value).toLowerCase();
    if (["Position", "Shape", "Orientation", "Placement"].includes(field.label))
      value = String(value).toLowerCase();
    const label = field.label,
      onChange = (value: unknown) => changed(field, value),
      key = controlKey(field);
    const content =
      field.label === "Rotation °" ? (
        <ControlAngle
          label={label}
          value={Number(value) || 0}
          onChange={onChange}
        />
      ) : field.type === "checkbox" ? (
        <ControlCheck label={label} value={!!value} onChange={onChange} />
      ) : field.type === "color" ? (
        <ControlColor label={label} value={String(value)} onChange={onChange} />
      ) : field.type === "range" || field.type === "number" ? (
        <ControlNumber
          label={label}
          numberLabel={label}
          value={value as number | string}
          min={field.min === undefined ? undefined : Number(field.min)}
          max={field.max === undefined ? undefined : Number(field.max)}
          step={field.step === undefined ? 1 : Number(field.step)}
          range={field.type === "range"}
          onChange={onChange}
        />
      ) : field.type === "combobox" ? (
        <ControlSelect
          label={label}
          value={String(value)}
          choices={choices(
            field,
            value,
            available,
            Object.hasOwn(
              model.controlValues ?? {},
              predefinedWeightKey(model, field, family),
            ),
          )}
          onChange={onChange}
        />
      ) : (
        <ControlText label={label} value={String(value)} onChange={onChange} />
      );
    return (
      <div key={key} data-chart-control={key}>
        {content}
      </div>
    );
  };
  const groupNode = (node: GroupNode): React.ReactNode => {
    const header = node.fields.find(
        (field) => field.type === "checkbox" && field.label === node.title,
      ),
      fields = node.fields.filter((field) => field !== header),
      entries = [
        ...fields.map((field) => ({
          order: schema.fields.indexOf(field),
          field,
        })),
        ...node.children.map((group) => ({ order: group.order, group })),
      ].sort((a, b) => a.order - b.order),
      output: React.ReactNode[] = [];
    for (const [index, entry] of entries.entries()) {
      if ("group" in entry) {
        output.push(groupNode(entry.group));
        continue;
      }
      const field = entry.field;
      const previous = entries[index - 1];
      if (
        field.label === "Color" &&
        index > 0 &&
        "field" in previous &&
        previous.field.label === "Size"
      )
        continue;
      const next = entries[index + 1];
      if (
        field.label === "Size" &&
        next &&
        "field" in next &&
        next.field.label === "Color"
      )
        output.push(
          <div
            className="chart-control-font-size-color"
            key={controlKey(field)}
          >
            {fieldNode(field)}
            {fieldNode(next.field)}
          </div>,
        );
      else output.push(fieldNode(field));
    }
    return (
      <ControlGroup
        key={node.path.join("/")}
        path={node.path.join("/")}
        title={node.title}
        level={node.path.length === 1 ? "top" : "sub"}
        collapsible={node.collapsible}
        toggle={
          header
            ? {
                value: !!readControl(model, header, family, itemType),
                onChange: (value) => changed(header, value),
              }
            : undefined
        }
      >
        {output}
      </ControlGroup>
    );
  };
  return (
    <div ref={root} className="workspace-chart-customize">
      {roots.map(groupNode)}
    </div>
  );
}
