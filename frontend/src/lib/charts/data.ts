import type { Table } from "@perspective-dev/client";
import type { ChartModel, ChartRow } from "./types";

export function categoryValue(value: unknown): string | number | Date {
  if (value instanceof Date) return value;
  if (value && typeof value === "object") {
    if ("value" in value && Array.isArray(value.value))
      return value.value.filter(Boolean).join(" - ");
    return JSON.stringify(value);
  }
  return typeof value === "number" ? value : String(value ?? "");
}
export function categoryText(value: unknown): string {
  return value instanceof Date
    ? value.toISOString()
    : String(categoryValue(value));
}
export class ChartPerspectiveSession {
  private table?: Table;
  private source?: ChartRow[];
  private schema = "";
  private queue: Promise<void> = Promise.resolve();
  run(rows: ChartRow[], model: ChartModel): Promise<ChartRow[]> {
    const result = this.queue.then(() =>
      perspectiveChartData(rows, model, this),
    );
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
  async acquire(data: Record<string, unknown>[], rows: ChartRow[]) {
    const schema = JSON.stringify(
      Object.keys(data[0]).map((field) => [
        field,
        typeof data.find((row) => row[field] != null)?.[field],
      ]),
    );
    if (!this.table || schema !== this.schema) {
      await this.table?.delete();
      const { getPerspectiveWorker } = await import("~/lib/table/engine");
      this.table = await (await getPerspectiveWorker()).table(data);
      this.schema = schema;
    } else if (this.source !== rows) await this.table.replace(data);
    this.source = rows;
    return this.table!;
  }
  dispose() {
    const result = this.queue.then(async () => {
      await this.table?.delete();
      this.table = undefined;
      this.source = undefined;
      this.schema = "";
    });
    this.queue = result;
    return result;
  }
}
export async function perspectiveChartData(
  rows: ChartRow[],
  model: ChartModel,
  session?: ChartPerspectiveSession,
): Promise<ChartRow[]> {
  if (!rows.length) return [];
  const category = model.category ?? "__category__",
    dimensions = model.categories?.length ? model.categories : [category],
    fields = [
      ...new Set([
        ...dimensions,
        ...(model.series ?? []),
        ...(
          (model.renderSeries as Record<string, unknown>[] | undefined) ?? []
        ).flatMap((series) =>
          Object.entries(series)
            .filter(
              ([key, value]) =>
                key.endsWith("Key") && typeof value === "string",
            )
            .map(([, value]) => String(value)),
        ),
      ]),
    ],
    data = rows.map((row, index) =>
      Object.fromEntries([
        ...fields.map((field) => {
          const value =
            field === "__category__" || field === "AG-GRID-DEFAULT-CATEGORY"
              ? index + 1
              : row[field];
          return [
            field,
            value instanceof Date
              ? value.getTime()
              : value && typeof value === "object"
                ? categoryText(value)
                : typeof value === "number" && !Number.isFinite(value)
                  ? null
                  : (value ?? null),
          ];
        }),
        ["__chart_order__", index],
      ]),
    );
  const owner = session ?? new ChartPerspectiveSession(),
    table = await owner.acquire(data, rows);
  let view: Awaited<ReturnType<typeof table.view>> | undefined;
  try {
    if (model.aggFunc && model.aggFunc !== "none" && dimensions.length) {
      const aggregates = Object.fromEntries(
        (model.series ?? []).map((field) => [field, model.aggFunc]),
      );
      view = await table.view({
        group_by: dimensions,
        aggregates: { ...aggregates, __chart_order__: "min" },
        sort: [["__chart_order__", "asc"]],
      });
      const result = (await view.to_json()) as ChartRow[];
      return result
        .filter(
          (row) =>
            Array.isArray(row.__ROW_PATH__) &&
            row.__ROW_PATH__.length === dimensions.length,
        )
        .map((row) => ({
          ...Object.fromEntries(
            (model.series ?? []).map((field) => [field, row[field]]),
          ),
          ...Object.fromEntries(
            dimensions.map((field, index) => {
              const value = (row.__ROW_PATH__ as unknown[])[index],
                key = (value: unknown) =>
                  value instanceof Date
                    ? value.getTime()
                    : typeof value === "string" &&
                        /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)
                      ? new Date(value).getTime()
                      : value && typeof value === "object"
                        ? categoryText(value)
                        : value,
                original = rows.find(
                  (source) => key(source[field]) === key(value),
                );
              return [field, original ? original[field] : value];
            }),
          ),
        }));
    }
    view = await table.view({ columns: fields });
    const result = (await view.to_json()) as ChartRow[];
    return result.map((row, index) => ({
      ...row,
      ...Object.fromEntries(
        dimensions
          .filter(
            (field) =>
              field !== "__category__" && field !== "AG-GRID-DEFAULT-CATEGORY",
          )
          .map((field) => [field, rows[index][field]]),
      ),
    }));
  } finally {
    await view?.delete();
    if (!session) await owner.dispose();
  }
}
export function transposeChartRows(
  rows: ChartRow[],
  model: ChartModel,
): { rows: ChartRow[]; model: ChartModel } {
  if (!model.switchCategorySeries) return { rows, model };
  const category = model.category ?? "__category__",
    inputFields = (model.series ?? []).slice(
      0,
      model.chartType === "waterfall"
        ? 1
        : ["treemap", "sunburst"].includes(model.chartType)
          ? 2
          : undefined,
    ),
    fields = rows.map((_, index) => `__series_${index}`),
    labels = rows.map((row, index) => categoryText(row[category] ?? index + 1));
  return {
    rows: inputFields.map((field) => ({
      [category]: field,
      ...Object.fromEntries(
        fields.map((key, index) => [key, rows[index][field]]),
      ),
    })),
    model: {
      ...model,
      series: fields,
      options: {
        ...model.options!,
        series: Object.fromEntries(
          fields.map((field, index) => [
            field,
            {
              ...(model.options!.series[inputFields[0]] ?? {}),
              ...(model.options!.series[field] ?? {}),
              name: labels[index],
            },
          ]),
        ),
      } as ChartModel["options"],
    },
  };
}
export function statistics(rows: ChartRow[], category: string, field: string) {
  const groups = new Map<
    string,
    { category: unknown; values: number[]; row: ChartRow }
  >();
  for (const row of rows) {
    const key = categoryText(row[category]),
      group = groups.get(key) ?? { category: row[category], values: [], row };
    if (row[field] != null && Number.isFinite(Number(row[field])))
      group.values.push(Number(row[field]));
    groups.set(key, group);
  }
  const quantile = (values: number[], fraction: number) => {
    const index = (values.length - 1) * fraction,
      lo = Math.floor(index);
    return values[lo] + (values[Math.ceil(index)] - values[lo]) * (index - lo);
  };
  return [...groups.values()]
    .filter((group) => group.values.length)
    .map((group) => {
      group.values.sort((a, b) => a - b);
      return {
        ...group,
        min: group.values[0],
        max: group.values.at(-1)!,
        q1: quantile(group.values, 0.25),
        median: quantile(group.values, 0.5),
        q3: quantile(group.values, 0.75),
      };
    });
}

export function seriesValueLabel(
  model: ChartModel,
  row: ChartRow,
  field: string,
  value: unknown,
  fallback: string,
) {
  const formatter = (
    model.options!.series[field] as
      | { labelFormatter?: (params: Record<string, unknown>) => unknown }
      | undefined
  )?.labelFormatter;
  if (!formatter) return fallback;
  const result = formatter({
    value,
    datum: row,
    xKey: model.category,
    yKey: field,
    yName: field,
  });
  return result == null ? fallback : String(result);
}
