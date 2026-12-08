import { useState } from "react";
import Icon from "~/components/Icon";
import { gridIcon } from "../table/grid-icons";
import { toast } from "../table/ui";
import { ChartCustomize } from "./ChartCustomize";
import { ChartGallery } from "./ChartGallery";
import { ChartSetup } from "./ChartSetup";
import type { ChartColumn, ChartModel, ChartRow, ChartType } from "./types";

type Props = {
  model: ChartModel;
  rows: ChartRow[];
  columns: ChartColumn[];
  change: (next: ChartModel) => void;
  close: () => void;
  themeNames?: string[];
  actions?: {
    id: string;
    label: string;
    icon: string;
    run: () => void | Promise<void>;
  }[];
};
export function ChartControls({
  model,
  rows,
  columns,
  change,
  close,
  themeNames = ["dark", "light"],
  actions,
}: Props) {
  const [tab, setTab] = useState("Chart");
  const chooseType = (value: string) =>
    change({
      ...model,
      chartType: value as ChartType,
      ...(value === "customCombo" && model.savedCustomSeriesChartTypes?.length
        ? { seriesChartTypes: model.savedCustomSeriesChartTypes }
        : {}),
      options: {
        ...model.options!,
        direction: ["groupedBar", "stackedBar", "normalizedBar"].includes(value)
          ? "horizontal"
          : "vertical",
        grouping: value.startsWith("normalized")
          ? "normalized"
          : value.startsWith("stacked") || value === "nightingale"
            ? "stacked"
            : "grouped",
      },
      switchCategorySeries: false,
    });
  const moveTheme = (direction: number) => {
    const index = Math.max(
      0,
      themeNames.indexOf(model.chartThemeName ?? themeNames[0]),
    );
    change({
      ...model,
      chartThemeName:
        themeNames[(index + themeNames.length + direction) % themeNames.length],
    });
  };
  return (
    <aside className="workspace-chart-controls" aria-label="Chart settings">
      <div
        className={`workspace-chart-tabs${actions ? " with-actions" : ""}`}
        role="tablist"
      >
        <button
          type="button"
          title="Close Chart Edit Menu"
          aria-label="Close Chart Edit Menu"
          className="workspace-chart-panel-close"
          onClick={close}
        >
          <Icon id="x-close" />
        </button>
        {["Chart", "Set Up", "Customize", ...(actions ? ["Actions"] : [])].map(
          (name) => (
            <button
              type="button"
              key={name}
              role="tab"
              aria-selected={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ),
        )}
      </div>
      <div className="workspace-chart-controls-body" role="tabpanel">
        {tab === "Chart" && <ChartGallery model={model} change={chooseType} />}
        {tab === "Set Up" && (
          <ChartSetup
            model={model}
            rows={rows}
            columns={columns}
            change={change}
          />
        )}
        {tab === "Customize" && (
          <ChartCustomize model={model} rows={rows} change={change} />
        )}
        {tab === "Actions" && actions && (
          <section
            className="workspace-chart-actions"
            aria-label="Chart actions"
          >
            {actions.map((action) => (
              <button
                type="button"
                key={action.id}
                onClick={() => {
                  try {
                    Promise.resolve(action.run()).catch((error) =>
                      toast(String(error), true),
                    );
                  } catch (error) {
                    toast(String(error), true);
                  }
                }}
              >
                <span
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: gridIcon(action.icon) }}
                />
                {action.label}
              </button>
            ))}
          </section>
        )}
      </div>
      {tab === "Chart" && (
        <div className="workspace-chart-palette" aria-label="Chart themes">
          <button
            type="button"
            aria-label="Previous chart theme"
            title="Previous chart theme"
            onClick={() => moveTheme(-1)}
          >
            <Icon id="chevron-left" />
          </button>
          <div>
            {themeNames.map((name) => (
              <button
                type="button"
                key={name}
                aria-label={`${name.replace(/^(openbb-|custom-)/, "").replace(/^./, (letter) => letter.toUpperCase())} chart theme`}
                title={`${name.replace(/^(openbb-|custom-)/, "").replace(/^./, (letter) => letter.toUpperCase())} chart theme`}
                aria-pressed={(model.chartThemeName ?? themeNames[0]) === name}
                onClick={() => change({ ...model, chartThemeName: name })}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label="Next chart theme"
            title="Next chart theme"
            onClick={() => moveTheme(1)}
          >
            <Icon id="chevron-right" />
          </button>
        </div>
      )}
    </aside>
  );
}
