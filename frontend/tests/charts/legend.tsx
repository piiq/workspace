import { createRoot } from "react-dom/client";
import { ChartLegend, deriveChartLegendItems } from "../../src/lib/charts/ChartLegend";
import { normalizeModel } from "../../src/lib/charts/model";
import type { ChartModel } from "../../src/lib/charts/types";
const columns = [
    { field: "sector", headerName: "Sector", chartDataType: "category" as const },
    ...["price", "volume", "change"].map((field) => ({
      field,
      headerName: field[0].toUpperCase() + field.slice(1),
      chartDataType: "series" as const,
      cellDataType: "number",
    })),
  ],
  data = [
    { sector: "Alpha", price: 10, volume: 100, change: 3 },
    { sector: "Beta", price: -5, volume: 200, change: -2 },
    { sector: "Gamma", price: 20, volume: 300, change: 4 },
  ],
  root = createRoot(document.getElementById("root")!);
function render(input: ChartModel) {
  const model = normalizeModel(input, columns, data, "dark"),
    items = deriveChartLegendItems(model, data, columns);
  root.render(
    <ChartLegend
      items={items}
      options={model.options!.legend}
      background={model.options!.background}
      padding={model.options!.padding}
      onToggle={(item, isolate) => {
        Object.assign(window, { lastToggle: { item, isolate } });
        if (item.index !== undefined)
          model.options!.hiddenItems = model.options!.hiddenItems.includes(
            `${item.field}:${item.index}`,
          )
            ? []
            : [`${item.field}:${item.index}`];
        else
          for (const [field, style] of Object.entries(model.options!.series))
            if (isolate) style.visible = field === item.field;
            else if (field === item.field) style.visible = !style.visible;
        render(model);
      }}
    />,
  );
}
Object.assign(window, { legendFixture: { render } });
render({
  chartType: "groupedColumn",
  category: "sector",
  series: ["price", "volume", "change"],
});
