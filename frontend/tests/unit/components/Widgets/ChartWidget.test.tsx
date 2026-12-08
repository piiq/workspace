import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ChartWidget from "~/components/Widgets/ChartWidget";

vi.mock("~/lib/charts/WorkspaceChart", () => ({
  ChartOptionsView: ({ options }: any) => (
    <div data-testid="workspace-chart" data-options={JSON.stringify(options)}>
      Workspace Chart
    </div>
  ),
}));

vi.mock("~/lib/state/theme", () => ({
  useShallowThemeStore: () => ({
    theme: "dark",
  }),
}));

vi.mock("~/components/Widget.context", () => ({
  useWidgetContext: () => ({
    widget: {
      storage: {
        content: [
          { date: "2024-01-01", value: 100 },
          { date: "2024-01-02", value: 150 },
        ],
        chart_params: {
          chartType: "bar",
          xKey: "date",
          yKey: ["value"],
        },
      },
    },
  }),
}));

vi.mock("~/components/DraggableCard", () => ({
  default: ({ children }: any) => (
    <div data-testid="draggable-card">{children}</div>
  ),
  SetLoadingOnResize: ({ children }: any) => (
    <div data-testid="set-loading-on-resize">{children}</div>
  ),
}));

describe("ChartWidget", () => {
  it("renders chart container", () => {
    render(<ChartWidget />);

    expect(screen.getByTestId("draggable-card")).toBeInTheDocument();
  });

  it("renders Workspace Chart component", () => {
    render(<ChartWidget />);

    expect(screen.getByTestId("workspace-chart")).toBeInTheDocument();
  });

  it("wraps chart in SetLoadingOnResize", () => {
    render(<ChartWidget />);

    expect(screen.getByTestId("set-loading-on-resize")).toBeInTheDocument();
  });

  it("passes options to Workspace Chart", () => {
    render(<ChartWidget />);

    const chart = screen.getByTestId("workspace-chart");
    const options = JSON.parse(chart.getAttribute("data-options") || "{}");

    expect(options.data).toEqual([
      { date: "2024-01-01", value: 100 },
      { date: "2024-01-02", value: 150 },
    ]);
  });

  it("uses dark theme when theme is dark", () => {
    render(<ChartWidget />);

    const chart = screen.getByTestId("workspace-chart");
    const options = JSON.parse(chart.getAttribute("data-options") || "{}");

    expect(options.theme.baseTheme).toBe("dark");
  });

  it("configures series based on yKey", () => {
    render(<ChartWidget />);

    const chart = screen.getByTestId("workspace-chart");
    const options = JSON.parse(chart.getAttribute("data-options") || "{}");

    expect(options.series).toHaveLength(1);
    expect(options.series[0].type).toBe("bar");
    expect(options.series[0].xKey).toBe("date");
    expect(options.series[0].yKey).toBe("value");
  });

  it("configures legend", () => {
    render(<ChartWidget />);

    const chart = screen.getByTestId("workspace-chart");
    const options = JSON.parse(chart.getAttribute("data-options") || "{}");

    expect(options.legend.enabled).toBe(true);
    expect(options.legend.position).toBe("top");
  });
});
