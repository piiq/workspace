import { useRef } from "react";
import { gridIcon } from "../table/grid-icons";
import {
  ControlCheck,
  ControlGroup,
  ControlSelect,
  ControlToggle,
} from "./ChartControlFields";
import { columnField, columnLabel } from "./model";
import type { ChartColumn, ChartModel, ChartRow } from "./types";
import { chartTypes } from "./types";

type Props = {
  model: ChartModel;
  rows: ChartRow[];
  columns: ChartColumn[];
  change: (model: ChartModel) => void;
};
export function ChartSetup({ model, rows, columns, change }: Props) {
  const type = model.chartType,
    xy = ["scatter", "bubble"].includes(type),
    hierarchy = ["treemap", "sunburst"].includes(type),
    fields = columns.map(columnField).filter(Boolean),
    numberFields = columns
      .filter(
        (column) =>
          column.chartDataType === "series" ||
          (column.chartDataType !== "excluded" &&
            column.chartDataType !== "category" &&
            (column.cellDataType === "number" ||
              ["integer", "float"].includes(String(column.type)) ||
              rows.some(
                (row) => typeof row[columnField(column)] === "number",
              ))),
      )
      .map(columnField),
    dimensions = columns
      .filter(
        (column) =>
          column.chartDataType === "category" ||
          column.chartDataType === "time" ||
          !numberFields.includes(columnField(column)),
      )
      .map(columnField),
    selected = model.series ?? [],
    category = model.category ?? "__category__",
    categories = model.categories ?? [category],
    lastAggregation = useRef<ChartModel["aggFunc"]>(
      model.aggFunc !== "none" ? model.aggFunc : "sum",
    );
  const maxSeries = [
      "pie",
      "histogram",
      "waterfall",
      "funnel",
      "coneFunnel",
      "pyramid",
    ].includes(type)
      ? 1
      : hierarchy
        ? 2
        : Infinity,
    showSwitch =
      !model.groupedCategory &&
      ![
        "pie",
        "histogram",
        "scatter",
        "bubble",
        "rangeBar",
        "rangeArea",
        "boxPlot",
        "treemap",
        "sunburst",
        "heatmap",
        "waterfall",
        "funnel",
        "coneFunnel",
        "pyramid",
        "columnLineCombo",
        "areaColumnCombo",
        "customCombo",
      ].includes(type),
    label = (field: string) => columnLabel(columns, field),
    hasCategory = (hierarchy ? categories : [category]).some(
      (field) => !["__category__", "AG-GRID-DEFAULT-CATEGORY"].includes(field),
    );
  const setSeries = (series: string[]) => change({ ...model, series });
  const remove = (field: string) =>
    setSeries(selected.filter((value) => value !== field));
  const roleLabel = (field: string, index: number) =>
    `${label(field)}${xy ? ` (${model.paired !== false ? ["X", "Y", "size"][index % (type === "bubble" ? 3 : 2)] : index === 0 ? "X" : type === "bubble" && index % 2 === 0 ? "size" : "Y"})` : ""}`;
  const pill = (field: string, index: number, categoryPill = false) => {
    const values = categoryPill ? categories : selected,
      set = (values: string[]) =>
        categoryPill
          ? change({
              ...model,
              categories: values,
              category: values[0] ?? "__category__",
            })
          : setSeries(values);
    return (
      <div
        role="option"
        aria-label={`${categoryPill ? label(field) : roleLabel(field, index)}. Press DELETE to remove`}
        tabIndex={0}
        key={field}
        draggable={values.length > 1}
        aria-posinset={index + 1}
        aria-setsize={values.length}
        onDragStart={(event) => event.dataTransfer.setData("text/plain", field)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const source = event.dataTransfer.getData("text/plain");
          if (!values.includes(source)) return;
          const reordered = values.filter((value) => value !== source);
          reordered.splice(index, 0, source);
          set(reordered);
        }}
        onKeyDown={(event) => {
          if (["Delete", "Backspace"].includes(event.key)) {
            event.preventDefault();
            set(values.filter((value) => value !== field));
          }
          if (event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) {
            event.preventDefault();
            const target = index + (event.key === "ArrowUp" ? -1 : 1);
            if (target >= 0 && target < values.length) {
              const moved = [...values];
              [moved[index], moved[target]] = [moved[target], moved[index]];
              set(moved);
            }
          }
        }}
      >
        {values.length > 1 && (
          <span
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: gridIcon("grip") }}
          />
        )}
        <span className="workspace-chart-pill-text">
          {categoryPill ? label(field) : roleLabel(field, index)}
        </span>
        <button
          aria-label={`Remove ${categoryPill ? "category " : ""}${label(field)}`}
          onClick={() => set(values.filter((value) => value !== field))}
        >
          <span
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: gridIcon("cancel") }}
          />
        </button>
      </div>
    );
  };
  return (
    <div className="workspace-chart-setup">
      <details open>
        <summary>
          <span
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: gridIcon("tree-closed") }}
          />
          {xy ? "Labels" : "Categories"}
        </summary>
        <div className="workspace-chart-setup-fields">
          {hierarchy ? (
            <>
              <div
                className="workspace-chart-pills"
                role="listbox"
                aria-label="Selected categories"
              >
                {categories.map((field, index) => pill(field, index, true))}
              </div>
              <ControlSelect
                label="Add category"
                icon="plus"
                pickerGap={0}
                hideLabel
                value=""
                choices={[
                  { value: "", label: "Add category..." },
                  ...["__category__", ...dimensions]
                    .filter((field) => !categories.includes(field))
                    .map((field) => ({ value: field, label: label(field) })),
                ]}
                onChange={(value) => {
                  if (value)
                    change({
                      ...model,
                      categories: [...categories, value],
                    });
                }}
              />
            </>
          ) : (
            <ControlSelect
              label="Category"
              pickerGap={0}
              hideLabel
              choices={[
                { value: "__category__", label: "(None)" },
                ...dimensions.map((field) => ({
                  value: field,
                  label: label(field),
                })),
              ]}
              value={category}
              onChange={(value) =>
                change({
                  ...model,
                  category: value,
                  categories: [value],
                  ...(["__category__", "AG-GRID-DEFAULT-CATEGORY"].includes(
                    value,
                  )
                    ? { aggFunc: "none" as const }
                    : {}),
                })
              }
            />
          )}
          {hasCategory && (
            <>
              <Toggle
                label="Aggregate"
                checked={!!model.aggFunc && model.aggFunc !== "none"}
                change={(enabled) =>
                  change({
                    ...model,
                    aggFunc: enabled ? lastAggregation.current : "none",
                  })
                }
              />
              {model.aggFunc && model.aggFunc !== "none" && (
                <ControlSelect
                  label="Aggregation"
                  pickerGap={0}
                  hideLabel
                  choices={[
                    "sum",
                    "first",
                    "last",
                    "min",
                    "max",
                    "count",
                    "avg",
                  ].map((value) => ({
                    value,
                    label:
                      value === "avg"
                        ? "Average"
                        : value[0].toUpperCase() + value.slice(1),
                  }))}
                  value={model.aggFunc}
                  onChange={(value) => {
                    lastAggregation.current = value as ChartModel["aggFunc"];
                    change({ ...model, aggFunc: lastAggregation.current });
                  }}
                />
              )}
            </>
          )}
        </div>
      </details>
      <details open>
        <summary>
          <span
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: gridIcon("tree-closed") }}
          />
          {xy ? "X Y Values" : "Series"}
        </summary>
        <div className="workspace-chart-setup-fields">
          {xy && (
            <Toggle
              label="Paired Mode"
              checked={model.paired !== false}
              change={(paired) => change({ ...model, paired })}
            />
          )}
          {maxSeries === 1 ? (
            <ControlSelect
              hideLabel
              label="Series"
              pickerGap={0}
              value={selected[0] ?? ""}
              choices={numberFields.map((field) => ({
                value: field,
                label: label(field),
              }))}
              onChange={(value) => setSeries([value])}
            />
          ) : (
            <>
              <div
                className="workspace-chart-pills"
                role="listbox"
                aria-label="Selected series"
              >
                {selected.map((field, index) => pill(field, index))}
              </div>
              {selected.length < maxSeries &&
                numberFields.some((field) => !selected.includes(field)) && (
                  <ControlSelect
                    label="Add a series"
                    icon="plus"
                    pickerGap={0}
                    hideLabel
                    choices={[
                      { value: "", label: "Add a series" },
                      ...numberFields
                        .filter((field) => !selected.includes(field))
                        .map((field) => ({
                          value: field,
                          label: label(field),
                        })),
                    ]}
                    value=""
                    onChange={(value) => {
                      if (value) setSeries([...selected, value]);
                    }}
                  />
                )}
            </>
          )}
          {showSwitch && (
            <Toggle
              label="Switch Category / Series"
              checked={!!model.switchCategorySeries}
              change={(switchCategorySeries) =>
                change({ ...model, switchCategorySeries })
              }
            />
          )}
        </div>
      </details>
      {type.includes("Combo") && (
        <details open>
          <summary>
            <span
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: gridIcon("tree-closed") }}
            />
            Series Chart Type
          </summary>
          <div className="workspace-chart-setup-fields">
            {selected.map((field, index) => {
              const chartType =
                  model.seriesChartTypes?.find((item) => item.colId === field)
                    ?.chartType ??
                  (type === "columnLineCombo"
                    ? index < Math.ceil(selected.length / 2)
                      ? "groupedColumn"
                      : "line"
                    : type === "areaColumnCombo"
                      ? index < Math.ceil(selected.length / 2)
                        ? "stackedArea"
                        : "groupedColumn"
                      : "line"),
                secondaryAxis =
                  model.options!.series[field]?.secondaryAxis ?? false;
              const set = (chartType: string, secondaryAxis: boolean) => {
                const seriesChartTypes = selected.map((colId, index) =>
                  colId === field
                    ? { colId, chartType, secondaryAxis }
                    : (model.seriesChartTypes?.find(
                        (item) => item.colId === colId,
                      ) ?? {
                        colId,
                        chartType:
                          type === "columnLineCombo"
                            ? index < Math.ceil(selected.length / 2)
                              ? "groupedColumn"
                              : "line"
                            : type === "areaColumnCombo"
                              ? index < Math.ceil(selected.length / 2)
                                ? "stackedArea"
                                : "groupedColumn"
                              : "line",
                        secondaryAxis:
                          model.options!.series[colId]?.secondaryAxis ?? false,
                      }),
                );
                change({
                  ...model,
                  chartType: "customCombo",
                  seriesChartTypes,
                  savedCustomSeriesChartTypes: seriesChartTypes,
                  options: {
                    ...model.options!,
                    series: {
                      ...model.options!.series,
                      [field]: {
                        ...model.options!.series[field],
                        secondaryAxis,
                      },
                    },
                  },
                });
              };
              return (
                <ControlGroup title={label(field)} key={field}>
                  <ControlCheck
                    label="Secondary Axis"
                    value={secondaryAxis}
                    disabled={[
                      "groupedColumn",
                      "stackedColumn",
                      "stackedArea",
                    ].includes(chartType)}
                    onChange={(value) => set(chartType, value)}
                  />
                  <ControlSelect
                    hideLabel
                    label={`${label(field)} chart type`}
                    value={chartType}
                    choices={[
                      { value: "line", label: "Line" },
                      { value: "area", label: "Area" },
                      { value: "stackedArea", label: "Stacked Area" },
                      { value: "groupedColumn", label: "Grouped Column" },
                      { value: "stackedColumn", label: "Stacked Column" },
                    ]}
                    onChange={(value) => set(value, secondaryAxis)}
                  />
                </ControlGroup>
              );
            })}
          </div>
        </details>
      )}
      {[
        "rangeBar",
        "boxPlot",
        "waterfall",
        "funnel",
        "coneFunnel",
        "pyramid",
        "radialColumn",
        "radialBar",
        "nightingale",
      ].includes(type) && (
        <ControlGroup
          title={chartTypes.find(([value]) => value === type)![1]}
          level="top"
          open
        >
          {[
            "rangeBar",
            "boxPlot",
            "waterfall",
            "funnel",
            "coneFunnel",
            "pyramid",
          ].includes(type) && (
            <ControlSelect
              label="Direction"
              value={model.options!.direction}
              choices={[
                { value: "horizontal", label: "Horizontal" },
                { value: "vertical", label: "Vertical" },
              ]}
              onChange={(direction) =>
                change({
                  ...model,
                  options: {
                    ...model.options!,
                    direction: direction as "horizontal" | "vertical",
                  },
                })
              }
            />
          )}
          {type === "pyramid" && (
            <ControlToggle
              label="Reverse"
              labelPosition="left"
              value={!!model.options!.series[selected[0]]?.reverse}
              onChange={(reverse) =>
                change({
                  ...model,
                  options: {
                    ...model.options!,
                    series: Object.fromEntries(
                      Object.entries(model.options!.series).map(
                        ([field, style]) => [field, { ...style, reverse }],
                      ),
                    ),
                  },
                })
              }
            />
          )}
          {["radialColumn", "radialBar", "nightingale"].includes(type) && (
            <ControlSelect
              label="Group Type"
              value={model.options!.grouping}
              choices={[
                { value: "grouped", label: "Grouped" },
                { value: "stacked", label: "Stacked" },
                { value: "normalized", label: "100% Stacked" },
              ]}
              onChange={(grouping) =>
                change({
                  ...model,
                  seriesGroupType: grouping as
                    | "grouped"
                    | "stacked"
                    | "normalized",
                  options: {
                    ...model.options!,
                    grouping: grouping as "grouped" | "stacked" | "normalized",
                  },
                })
              }
            />
          )}
        </ControlGroup>
      )}
    </div>
  );
}
function Toggle({
  label,
  checked,
  change,
}: {
  label: string;
  checked: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <ControlToggle
      label={label}
      value={checked}
      onChange={change}
      labelPosition="left"
    />
  );
}
