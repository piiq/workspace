import dayjs from "dayjs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChartRef, ChartRenderOptions } from "~/lib/charts/types";
import { ChartOptionsView } from "~/lib/charts/WorkspaceChart";
import { useShallowThemeStore } from "~/lib/state/theme";
import { formatNumberMagnitude } from "~/lib/utils";
import DraggableCard, { SetLoadingOnResize } from "../DraggableCard";
import { useWidgetContext } from "../Widget.context";

export default function AgChart() {
  const { widget } = useWidgetContext();
  const [settingsOpen, setSettingsOpen] = useState(false),
    chartRef = useRef<ChartRef>(),
    listened = useRef<HTMLElement>(),
    onSettings = useCallback(
      (event: Event) =>
        setSettingsOpen((event as CustomEvent<{ open: boolean }>).detail.open),
      [],
    ),
    onReady = useCallback(
      (chart: ChartRef) => {
        chartRef.current = chart;
        if (listened.current === chart.chartElement) return;
        listened.current?.removeEventListener(
          "workspace-chart-settings",
          onSettings,
        );
        listened.current = chart.chartElement;
        chart.chartElement.addEventListener(
          "workspace-chart-settings",
          onSettings,
        );
      },
      [onSettings],
    );
  useEffect(
    () => () =>
      listened.current?.removeEventListener(
        "workspace-chart-settings",
        onSettings,
      ),
    [onSettings],
  );
  const { theme } = useShallowThemeStore((state) => ({
    theme: state.theme,
  }));
  const options = useMemo(() => {
    return {
      data: widget.storage.content,
      background: {
        visible: false,
      },
      theme: {
        baseTheme: theme === "dark" ? "dark" : "light",
        overrides: {
          common: {
            title: {
              fontSize: 12,
            },
          },
        },
      },
      series: widget.storage.chart_params.yKey.map((key) => ({
        type: widget.storage.chart_params.chartType,
        xKey: widget.storage.chart_params.xKey,
        yKey: key,
        tooltip: {
          enabled: true,
          renderer: (params) => {
            return {
              content: `<b>${params.datum[params.xKey]}:</b>  ${params.datum[
                params.yKey
              ]?.toLocaleString()}`,
            };
          },
        },
      })),
      padding: {
        top: 20,
        bottom: 5,
        left: 40,
        right: 40,
      },
      axes: [
        {
          type: "category",
          position: "bottom",
          label: {
            avoidCollisions: true,
            fontSize: 11,
            autoRotate: true,
            formatter: (params) => {
              if (
                dayjs(params.value).startOf("day").format("MMM DD\n YYYY") ===
                "Invalid Date"
              ) {
                return `${params.value}`.split(" ").reduce((acc, word, i) => {
                  if (i % 2 === 0 && `${acc} ${word}`.length < 20) {
                    return `${acc} ${word}`;
                  }
                  return `${acc} ${word}\n`;
                });
              }
              if (params.value.length <= 6) {
                return params.value;
              }
              return dayjs(params.value).startOf("day").format("MMM DD\n YYYY");
            },
          },
        },
        {
          type: "number",
          position: "left",
          label: {
            fontSize: 11,
            autoRotate: false,
            avoidCollisions: true,
            formatter: (params) => formatNumberMagnitude(params.value, 2),
          },
        },
      ],
      legend: {
        enabled: true,
        position: "top",
        maxHeight: 50,
        maxWidth: 500,
        spacing: 20,
        item: {
          paddingX: 10,
          paddingY: 3,
          marker: {
            shape: "square",
            size: 11,
          },
        },
      },
    } as ChartRenderOptions;
  }, [widget.storage, theme]);

  return (
    <DraggableCard
      extraSettings={[
        {
          id: "open-chart-settings-button",
          label: "Chart settings",
          icon: "chart-rounded",
          onClick: () => {
            chartRef.current?.openSettings(!settingsOpen);
          },
        },
      ]}
    >
      <SetLoadingOnResize>
        <ChartOptionsView
          options={options}
          onReady={onReady}
          settingsOpen={settingsOpen}
        />
      </SetLoadingOnResize>
    </DraggableCard>
  );
}
