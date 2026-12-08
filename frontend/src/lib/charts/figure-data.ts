import { chartHasGroupedCategoryAxis } from "./model";
import type { ChartColumn, ChartModel, ChartRow } from "./types";

export type FigureData = {
  model: ChartModel;
  rows: ChartRow[];
  columns: ChartColumn[];
  categories: FigureCategories;
};

export function prepareFigureCategories(
  model: ChartModel,
  rows: ChartRow[],
  columns: ChartColumn[],
) {
  const type = model.chartType;
  const category = model.category ?? "__category__";
  const categoryColumn = columns.find(
    (column) => (column.field ?? column.colId) === category,
  );
  const categoryIsDate = /date|time/i.test(
    String(categoryColumn?.cellDataType ?? categoryColumn?.type ?? ""),
  );
  const labels = rows.map(
    (row, index) => row[category] ?? (categoryIsDate ? undefined : index + 1),
  );
  const groupedCategory =
    model.groupedCategory === true && chartHasGroupedCategoryAxis(type);
  const categoryDomainLabels: unknown[] = [];
  const groupedIndices = new Map<string, number>();
  const categoryCoordinates = labels.map((label, index) => {
    if (!groupedCategory) {
      categoryDomainLabels.push(label);
      return String(index);
    }
    const grouped = label as { id?: number; value?: unknown[] };
    const key = JSON.stringify([grouped?.id, grouped?.value ?? label]);
    if (!groupedIndices.has(key)) {
      groupedIndices.set(key, categoryDomainLabels.length);
      categoryDomainLabels.push(label);
    }
    return String(groupedIndices.get(key));
  });
  const categoryDomainCoordinates = categoryDomainLabels.map((_, index) =>
    String(index),
  );
  return {
    field: category,
    column: categoryColumn,
    isDate: categoryIsDate,
    labels,
    grouped: groupedCategory,
    coordinates: categoryCoordinates,
    domainLabels: categoryDomainLabels,
    domainCoordinates: categoryDomainCoordinates,
  };
}
export type FigureCategories = ReturnType<typeof prepareFigureCategories>;
