import type {
  Filter,
  Table,
  View,
  ViewConfig,
  ViewConfigUpdate,
} from "@perspective-dev/client";
import clientWasm from "@perspective-dev/client/dist/wasm/perspective-js.wasm?url";
import serverWasm from "@perspective-dev/server/dist/wasm/perspective-server.wasm?url";
import { aggregateLikeWorkspace } from "./grid-aggregation";
import { type Column, inferColumns, type Row } from "./model";

let worker: Promise<any> | undefined;
export const getPerspectiveWorker = () =>
  (worker ??= import("@perspective-dev/client").then(
    async ({ default: perspective }) => {
      await perspective.init({
        client: () => fetch(clientWasm),
        server: () => fetch(serverWasm),
      });
      return perspective.worker();
    },
  ));

export type Formula = {
  id?: string;
  name: string;
  expression: string;
  tokens?: import("./types").FormulaToken[];
};
export type ChartDisplayColumn = {
  key: string;
  field: string;
  label: string;
  pivotPath?: string[];
  headerPath?: string[];
  totalDepth?: number;
  totalSourceKey?: string;
  groupLevel?: number;
};
export type ChartViewProjection = {
  data: Row[];
  category: string;
  series: string[];
  columns: Column[];
  categories?: string[];
  groupedCategory?: boolean;
};
export type ChartSelectionNode = {
  path?: unknown[];
  data?: Row;
  aggData?: Row;
  groupData?: Row;
  group: boolean;
  displayed: boolean;
  expanded: boolean;
  rowIndex: number | null;
  level: number;
  key?: unknown;
  field?: string;
  groupValue?: unknown;
  rowGroupColumn?: { getColId: () => string };
  parent?: ChartSelectionNode;
  childrenAfterSort?: ChartSelectionNode[];
  childrenAfterFilter?: ChartSelectionNode[];
};
export async function columnPaths(view: View): Promise<string[]> {
  const levels = await view.column_paths();
  return (levels[0] ?? [])
    .map((_, i) => levels.map((level) => String(level[i])).join("|"))
    .filter((path) => path.split("|").at(-1) !== "__psp_id__");
}
export type Condition = {
  column: string;
  operator: string;
  value: string;
  value2?: string;
  values?: (string | number | boolean | null)[];
  join?: "and" | "or";
};
export type State = {
  order: string[];
  secondaryOrder?: string[];
  flexPinnedWidths?: Record<string, number>;
  hidden: string[];
  widths: Record<string, number>;
  pinned: Record<string, "left" | "right">;
  sort: [string, "asc" | "desc"][];
  filters: Condition[];
  filterOp: "and" | "or";
  group: string[];
  pivot: string[];
  pivotMode: boolean;
  pivotExpandedGroups: string[];
  aggregates: Record<string, string>;
  formulas: Formula[];
  decimals: number;
  pagination: boolean;
  pageSize: number;
  advanced: boolean;
  stats: boolean;
  showFormulas: boolean;
  panel: string;
  chart: boolean;
  chartType: string;
  chartCategory: string;
  chartSeries: string[];
  chartCategories?: string[];
  chartTitle: string;
  chartLegend: boolean;
  chartLabels: boolean;
  chartPalette: string;
  query: string;
  params: Record<string, unknown>;
  transpose: boolean;
  period: string;
  sheet: string;
  expandedGroups: string[];
  chartSnapshot?: Row[];
  chartSnapshotRaw?: Row[];
  chartPivot?: boolean;
  chartPivotMode?: boolean;
  chartCategoryExplicit?: boolean;
  chartSeriesExplicit?: boolean;
  chartSnapshotProjection?: any;
  chartOptions?: any;
  sqlParamDefs: unknown[];
  refreshData: Record<string, unknown>;
  isEditorExpanded: boolean;
  connectorFilters?: Condition[];
  parameterDefinitions?: unknown[];
  metadata?: {
    name: string;
    description?: string;
    category?: string;
    subCategory?: string;
    source?: string;
    autoUpdateMetadataOnRun?: boolean;
  };
  minimized?: boolean;
  periodOptions?: string[];
  transposeSource?: {
    rows: Row[];
    columns: Column[];
    order: string[];
    hidden: string[];
  };
};

export function initialState(cols: Column[], advanced = false): State {
  return {
    order: cols.map((column) => column.field),
    hidden: cols.filter((column) => column.hide).map((column) => column.field),
    widths: {},
    pinned: Object.fromEntries(
      cols.flatMap((column) =>
        column.pinned ? [[column.field, column.pinned]] : [],
      ),
    ),
    sort: [],
    filters: [],
    filterOp: "and",
    group: cols
      .filter((column) => column.rowGroup)
      .map((column) => column.field),
    pivot: cols.filter((column) => column.pivot).map((column) => column.field),
    pivotMode: false,
    pivotExpandedGroups: [],
    aggregates: Object.fromEntries(
      cols
        .filter((column) => column.aggFunc && column.aggFunc !== "none")
        .map((column) => [column.field, column.aggFunc!]),
    ),
    formulas: [],
    decimals: 2,
    pagination: false,
    pageSize: 100,
    advanced,
    stats: false,
    showFormulas: false,
    panel: "",
    chart: false,
    chartType: "groupedColumn",
    chartCategory:
      cols.find((column) => column.chartDataType !== "series")?.field ??
      cols[0]?.field ??
      "",
    chartSeries: cols
      .filter((column) => column.chartDataType === "series")
      .map((column) => column.field),
    chartTitle: "",
    chartLegend: true,
    chartLabels: false,
    chartPalette: "",
    query: "",
    params: {},
    transpose: false,
    period: "",
    sheet: "",
    expandedGroups: [],
    sqlParamDefs: [],
    refreshData: {},
    isEditorExpanded: false,
  };
}

export function translateFormula(
  text: string,
  columns: Column[],
  formulas: Formula[] = [],
  active = new Set<string>(),
  reference: (column: Column) => string = (column) =>
    JSON.stringify(column.field),
  divide: (left: string, right: string) => string = (left, right) =>
    `(${left} / ${right})`,
  persistedTokens?: Formula["tokens"],
  missingReference = "float(null)",
): string {
  const labels = [
    ...columns.flatMap((column) => [column.label, column.field]),
    ...formulas.flatMap((formula) => [
      formula.name,
      formula.id ?? formula.name,
      `formula_${formula.id}`,
    ]),
  ].sort((a, b) => b.length - a.length);
  const tokens: string[] =
    persistedTokens?.map((token) =>
      token.type === "column" ? `[${token.value}]` : token.value,
    ) ?? [];
  let remaining = text;
  while (!persistedTokens && remaining.trim()) {
    remaining = remaining.trimStart();
    const label = remaining.startsWith("[")
      ? labels.find((label) => remaining.startsWith(`[${label}]`))
      : undefined;
    const token = label
      ? `[${label}]`
      : remaining.match(
          /^\[[^\]]+\]|^\d*\.?\d+(?:e[+-]?\d+)?|^[A-Za-z_]+|^\S/i,
        )?.[0];
    if (!token) throw new Error("Invalid formula.");
    tokens.push(token);
    remaining = remaining.slice(token.length);
  }
  let position = 0;
  function parse(minPrecedence = 0): string {
    let token = tokens[position++];
    if (!token) throw new Error("Expected a column, number or function.");
    let left: string;
    if (token === "-") left = `(-${parse(3)})`;
    else if (token === "(") {
      left = parse();
      if (tokens[position++] !== ")")
        throw new Error("Missing closing parenthesis.");
    } else if (token.startsWith("[")) {
      const label = token.slice(1, -1);
      const col = columns.find(
        (c) => c.field === label || (!persistedTokens && c.label === label),
      );
      const formula = formulas.find(
        (formula) =>
          `formula_${formula.id}` === label ||
          (!persistedTokens &&
            (formula.name === label || formula.id === label)),
      );
      if (formula) {
        if (active.has(formula.name))
          throw new Error(`Circular formula reference: ${formula.name}`);
        left = `(${translateFormula(formula.expression, columns, formulas, new Set([...active, formula.name]), reference, divide, formula.tokens, missingReference)})`;
      } else {
        if (!col && !persistedTokens)
          throw new Error(`Unknown column: ${label}`);
        left = col ? reference(col) : missingReference;
      }
    } else if (/^(SUM|AVG)$/i.test(token)) {
      const fn = token.toUpperCase();
      if (tokens[position++] !== "(")
        throw new Error(`${fn} requires parentheses.`);
      const args: string[] = [parse()];
      while (tokens[position] === ",") {
        position++;
        args.push(parse());
      }
      if (tokens[position++] !== ")")
        throw new Error("Missing closing parenthesis.");
      left = `(${args.join(" + ")})${fn === "AVG" ? ` / ${args.length}` : ""}`;
    } else if (/^\d*\.?\d+(?:e[+-]?\d+)?$/i.test(token)) left = token;
    else throw new Error(`Unexpected token: ${token}`);
    while (position < tokens.length) {
      token = tokens[position];
      const precedence =
        ({ "+": 1, "-": 1, "*": 2, "/": 2 } as Record<string, number>)[token] ??
        -1;
      if (precedence < minPrecedence) break;
      position++;
      const right = parse(precedence + 1);
      left =
        token === "/" ? divide(left, right) : `(${left} ${token} ${right})`;
    }
    return left;
  }
  const expression = parse();
  if (position !== tokens.length)
    throw new Error(`Unexpected token: ${tokens[position]}`);
  return expression;
}

const formulaEvaluators = new Map<string, (row: Row) => unknown>();
export function evaluateFormula(
  formula: Formula,
  row: Row,
  columns: Column[],
  formulas: Formula[],
): unknown {
  const expression = translateFormula(
    formula.expression,
    columns,
    formulas,
    new Set([formula.name]),
    (column) => `row[${JSON.stringify(column.field)}]`,
    (left, right) => `(${left} / ${right})`,
    formula.tokens,
    "null",
  );
  let evaluator = formulaEvaluators.get(expression);
  if (!evaluator) {
    evaluator = new Function("row", `return ${expression};`) as (
      row: Row,
    ) => unknown;
    formulaEvaluators.set(expression, evaluator);
  }
  return evaluator(row);
}
const formulaPresence = (column: Column) => `__psp_present_${column.field}`;
const normalizeTemporalValue = (column: Column, value: unknown) => {
  if (column.type !== "date" && column.type !== "datetime") return value;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const field = column.renderFnParams?.hoverCard?.cellField ?? "value";
    value = (value as Row)[field];
  }
  if (value == null || value === "") return null;
  const timestamp =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : Date.parse(String(value));
  // Perspective's string parser does not accept ISO timestamps with UTC offsets.
  // The worker receives epoch milliseconds; source rows retain the original text.
  return Number.isFinite(timestamp) ? timestamp : null;
};
const formulaReference = (column: Column) =>
  /float|integer|boolean/.test(column.type)
    ? `((${JSON.stringify(column.field)} == null and ${JSON.stringify(formulaPresence(column))}) ? 0 : ${JSON.stringify(column.field)})`
    : JSON.stringify(column.field);

export type ServerRequest = {
  startRow: number;
  endRow: number;
  sortModel: { colId: string; sort: string }[];
  filterModel: Record<string, unknown>;
  rowGroupCols: { id: string; field: string }[];
  valueCols: { id: string; field: string; aggFunc: string }[];
  pivotCols: { id: string; field: string }[];
  pivotMode: boolean;
  groupKeys: string[];
  query?: string;
};

export class DataEngine {
  table!: Table;
  view?: View;
  columns: Column[];
  rows: Row[];
  revision = 0;
  total = 0;
  rawTotal = 0;
  closedPaths = new Set<string>();
  private configKey = "";
  private operations: Promise<unknown> = Promise.resolve();
  private pivotTotalCache = new Map<string, Row[]>();
  private sourceRows = new Map<unknown, Row>();
  private sourceAggregateCache = new Map<string, unknown>();
  private pivotMembers?: {
    key: string;
    paths: Map<string, unknown[]>;
    pivotKeys: string[][];
  };

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.operations.then(operation, operation);
    this.operations = result.catch(() => {});
    return result;
  }

  constructor(
    rows: Row[],
    columns: Column[],
    readonly server = false,
  ) {
    this.rows = rows;
    this.columns = columns;
  }

  async initialize() {
    await this.replace(this.rows, this.columns);
  }

  replace(rows: Row[], columns = inferColumns(rows)) {
    return this.exclusive(() => this.replaceTable(rows, columns));
  }

  update(rows: Row[]) {
    return this.exclusive(async () => {
      this.rows = rows;
      this.sourceRows = new Map(rows.map((row, id) => [id, row]));
      await this.table.update(
        rows.map((row, id) => ({
          ...Object.fromEntries(
            this.columns.map((column) => {
              const value = normalizeTemporalValue(column, row[column.field]);
              if (column.type === "string" && value instanceof Date)
                return [column.field, JSON.stringify(value)];
              if (column.type === "boolean" && value != null)
                return [
                  column.field,
                  typeof value === "boolean"
                    ? value
                    : value === 1 || value === "1" || value === "true",
                ];
              if (
                value &&
                typeof value === "object" &&
                !(value instanceof Date)
              ) {
                const field =
                  column.renderFnParams?.hoverCard?.cellField ?? "value";
                return [
                  column.field,
                  !Array.isArray(value) && field in value
                    ? (value as Record<string, unknown>)[field]
                    : JSON.stringify(value),
                ];
              }
              return [column.field, value ?? null];
            }),
          ),
          ...Object.fromEntries(
            this.columns
              .filter((column) => /float|integer|boolean/.test(column.type))
              .map((column) => [
                formulaPresence(column),
                row[column.field] !== undefined,
              ]),
          ),
          __psp_id__: id,
        })),
      );
      this.revision++;
      this.pivotTotalCache.clear();
      this.sourceAggregateCache.clear();
    });
  }

  private async replaceTable(rows: Row[], columns: Column[]) {
    if (this.view) {
      await this.view.delete();
      this.view = undefined;
    }
    if (this.table) await this.table.delete();
    this.rows = rows;
    this.pivotTotalCache.clear();
    this.sourceAggregateCache.clear();
    this.sourceRows = new Map(rows.map((row, id) => [id, row]));
    this.columns = columns;
    this.configKey = "";
    const schema = Object.fromEntries(
      columns
        .filter(
          (column) =>
            !column.field.startsWith("formula_") ||
            typeof (column as any).valueGetter !== "string",
        )
        .map((c) => [c.field, c.type]),
    );
    this.table = await (
      await getPerspectiveWorker()
    ).table(
      {
        __psp_id__: "integer",
        ...schema,
        ...Object.fromEntries(
          columns
            .filter((column) => /float|integer|boolean/.test(column.type))
            .map((column) => [formulaPresence(column), "boolean"]),
        ),
      },
      { index: "__psp_id__" },
    );
    if (rows.length)
      await this.table.update(
        rows.map((row, id) => ({
          ...Object.fromEntries(
            columns.map((column) => {
              const value = normalizeTemporalValue(column, row[column.field]);
              if (column.type === "string" && value instanceof Date)
                return [column.field, JSON.stringify(value)];
              if (column.type === "boolean" && value != null)
                return [
                  column.field,
                  typeof value === "boolean"
                    ? value
                    : value === 1 || value === "1" || value === "true",
                ];
              if (
                value &&
                typeof value === "object" &&
                !Array.isArray(value) &&
                !(value instanceof Date)
              ) {
                const field =
                  column.renderFnParams?.hoverCard?.cellField ?? "value";
                return [
                  column.field,
                  field in value
                    ? (value as Record<string, unknown>)[field]
                    : JSON.stringify(value),
                ];
              }
              if (Array.isArray(value))
                return [column.field, JSON.stringify(value)];
              return [column.field, value ?? null];
            }),
          ),
          ...Object.fromEntries(
            columns
              .filter((column) => /float|integer|boolean/.test(column.type))
              .map((column) => [
                formulaPresence(column),
                row[column.field] !== undefined,
              ]),
          ),
          __psp_id__: id,
        })),
      );
    this.rawTotal = rows.length;
    this.revision++;
  }

  private pivotValueFields(state: State) {
    return Object.keys(state.aggregates).filter((field) =>
      this.columns.some((column) => column.field === field),
    );
  }

  config(state: State): ViewConfigUpdate {
    const expressions = Object.fromEntries(
      state.formulas.map((f) => [
        f.name,
        translateFormula(
          f.expression,
          this.columns,
          state.formulas,
          new Set([f.name]),
          formulaReference,
          (left, right) =>
            `((${right}) == 0 ? float(null) : (${left} / ((${right}) == 0 ? 1 : (${right}))))`,
          f.tokens,
        ),
      ]),
    );
    const roleField = (field: string) => {
      const column = this.columns.find((column) => column.field === field);
      if (column?.type !== "string" && column?.type !== "date") return field;
      const name = `__psp_group_${field}`,
        ref = JSON.stringify(field);
      expressions[name] =
        column.type === "date"
          ? `(is_null(${ref}) ? '-' : string(${ref}))`
          : `((is_null(${ref}) or length(${ref}) == 0) ? substring('a', 0, 0) : ${ref})`;
      return name;
    };
    const groupFields = state.group.map(roleField),
      pivotFields = state.pivot.map(roleField);
    const allColumns = [
      ...new Set([
        ...this.columns.map((c) => c.field),
        ...(state.pivotMode ? [] : state.formulas.map((f) => f.name)),
      ]),
    ];
    const cols = state.order.filter(
      (c) => allColumns.includes(c) && !state.hidden.includes(c),
    );
    for (const f of state.pivotMode ? [] : state.formulas)
      if (!cols.includes(f.name) && !state.hidden.includes(f.name))
        cols.push(f.name);
    const groups = new Map<string, Condition[]>();
    for (const condition of state.filters)
      groups.set(condition.column, [
        ...(groups.get(condition.column) ?? []),
        condition,
      ]);
    for (const condition of state.connectorFilters ?? [])
      groups.set(`connector_${condition.column}`, [
        ...(groups.get(`connector_${condition.column}`) ?? []),
        condition,
      ]);
    const filters: Filter[] = [...groups].flatMap(([key, conditions]) => {
      const field = conditions[0].column;
      const definition = this.columns.find((column) => column.field === field);
      const needsExpression =
        definition?.type === "string" ||
        definition?.cellDataType === "text" ||
        (definition?.chartDataType === "category" &&
          !definition?.cellDataType) ||
        conditions.some((condition) =>
          [
            "contains",
            "not contains",
            "not contain",
            "begins with",
            "ends with",
          ].includes(condition.operator),
        ) ||
        conditions.some(
          (condition) =>
            condition.join === "or" ||
            condition.operator === "in" ||
            condition.operator === "not in",
        );
      if (needsExpression) {
        const name = `__filter_${key}`;
        expressions[name] = conditions
          .map((condition) => `(${this.filterExpression(condition)})`)
          .join(` ${conditions[0].join ?? "and"} `);
        return [[name, "==", true]] as Filter[];
      }
      return conditions.flatMap((condition) => {
        const col = this.columns.find((c) => c.field === condition.column);
        const value =
          col?.type === "float" || col?.type === "integer"
            ? Number(condition.value)
            : col?.type === "boolean"
              ? condition.value === "true"
              : condition.value;
        const value2 =
          col?.type === "float" || col?.type === "integer"
            ? Number(condition.value2)
            : (condition.value2 ?? "");
        if (condition.operator === "between")
          return [
            [condition.column, ">=", value],
            [condition.column, "<=", value2],
          ] as Filter[];
        return [
          [
            condition.column,
            condition.operator === "not contain"
              ? "not contains"
              : condition.operator,
            value,
          ],
        ] as Filter[];
      });
    });
    const aggregates = Object.fromEntries(
      allColumns.map((field) => {
        const numeric =
          this.columns
            .find((c) => c.field === field)
            ?.type.match(/float|integer/) || expressions[field];
        return [
          field,
          (state.aggregates[field] === "none"
            ? undefined
            : state.aggregates[field]) ??
            (numeric ? (field === "price" ? "avg" : "sum") : "last"),
        ];
      }),
    );
    aggregates.__psp_id__ = "min";
    if (state.pivotMode && !state.group.length)
      expressions.__pivot_root = "'total'";
    const selected = state.pivotMode ? this.pivotValueFields(state) : cols;
    return {
      columns: [
        ...(selected.length ? selected : allColumns.slice(0, 1)),
        ...(state.group.length && !state.pivotMode ? ["__psp_id__"] : []),
      ],
      expressions,
      sort:
        !state.group.length &&
        state.sort.some(
          ([field]) =>
            !state.pivotMode ||
            selected.includes(field) ||
            state.group.includes(field),
        )
          ? state.sort.filter(
              ([field]) =>
                !state.pivotMode ||
                selected.includes(field) ||
                state.group.includes(field),
            )
          : [["__psp_id__", "asc"]],
      filter: filters,
      filter_op: state.filterOp,
      group_by: state.pivotMode
        ? state.group.length
          ? groupFields
          : ["__pivot_root"]
        : state.group.length
          ? [...groupFields, "__psp_id__"]
          : [],
      split_by: state.pivotMode ? pivotFields : [],
      aggregates: aggregates as ViewConfig["aggregates"],
    };
  }

  private filterExpression(condition: Condition): string {
    const column = this.columns.find((c) => c.field === condition.column);
    const ref = JSON.stringify(condition.column);
    const text =
      column?.type === "string" ||
      column?.cellDataType === "text" ||
      (column?.chartDataType === "category" && !column?.cellDataType) ||
      [
        "contains",
        "not contains",
        "not contain",
        "begins with",
        "ends with",
      ].includes(condition.operator);
    const quote = (value: string) =>
      `'${value.replaceAll("\\", "\\\\").replaceAll("'", "\\'").replaceAll("\n", "\\n")}'`;
    const operand = (value: string) => {
      if (text) return quote(value.toLowerCase());
      if (column?.type === "float" || column?.type === "integer")
        return String(Number(value));
      if (column?.type === "boolean")
        return value === "true" ? "true" : "false";
      if (column?.type === "date") {
        const [year, month, day] = value.slice(0, 10).split("-").map(Number);
        return `date(${year}, ${month}, ${day})`;
      }
      return quote(value.toLowerCase());
    };
    const subject = text
      ? `lower(${column?.type === "string" ? ref : `string(${ref})`})`
      : ref;
    const value = operand(condition.value);
    if (condition.operator === "is null")
      return column?.type === "string"
        ? `(is_null(${ref}) or length(${ref}) == 0)`
        : `is_null(${ref})`;
    if (condition.operator === "is not null")
      return column?.type === "string"
        ? `(is_not_null(${ref}) and length(${ref}) != 0)`
        : `is_not_null(${ref})`;
    if (condition.operator === "in" || condition.operator === "not in") {
      const items =
        condition.values ??
        condition.value
          .split("\n")
          .map((item) =>
            item === "(Blanks)" || item === "null" ? null : item,
          );
      if (!items.length)
        return condition.operator === "not in" ? "true" : "false";
      const parts = items.map((item) =>
        item === null
          ? column?.type === "string"
            ? `(is_null(${ref}) or length(${ref}) == 0)`
            : `is_null(${ref})`
          : text && item === ""
            ? `length(${ref}) == 0`
            : `${subject} == ${operand(column?.type === "date" && typeof item === "number" ? new Date(item).toISOString().slice(0, 10) : String(item))}`,
      );
      const expression = `(${parts.join(" or ")})`;
      return condition.operator === "not in" ? `not ${expression}` : expression;
    }
    if (condition.operator === "between")
      return `${subject} >= ${value} and ${subject} <= ${operand(condition.value2 ?? "")}`;
    if (condition.operator === "contains")
      return `contains(${subject}, ${value})`;
    if (
      condition.operator === "not contains" ||
      condition.operator === "not contain"
    )
      return `is_not_null(${ref}) and not contains(${subject}, ${value})`;
    if (
      condition.operator === "begins with" ||
      condition.operator === "ends with"
    ) {
      const regex = condition.value
        .toLowerCase()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return `match(${subject}, ${quote(condition.operator === "begins with" ? `^${regex}` : `${regex}$`)})`;
    }
    return `${subject} ${condition.operator} ${value}`;
  }

  private async configureView(state: State) {
    const config = this.config(state);
    const key = JSON.stringify(config);
    if (key !== this.configKey || !this.view) {
      const next = await this.table.view(config);
      if (state.group.length || state.pivotMode) {
        await next.set_depth(0);
        for (const path of [...state.expandedGroups].sort(
          (a, b) => JSON.parse(a).length - JSON.parse(b).length,
        )) {
          const rows = await next.to_json();
          const index = rows.findIndex(
            (row) => JSON.stringify(row.__ROW_PATH__) === path,
          );
          if (index >= 0) await next.expand(index);
        }
      }
      if (this.view) await this.view.delete();
      this.view = next;
      this.configKey = key;
    }
    if (state.pivotMode && this.pivotValueFields(state).length)
      await this.ensurePivotMembers(state);
    this.total =
      state.pivotMode &&
      !this.pivotValueFields(state).length &&
      !state.group.length
        ? 0
        : Math.max(
            0,
            (await this.view.num_rows()) -
              (state.group.length || state.pivotMode ? 1 : 0),
          );
    return this.view;
  }

  async describe(state: State) {
    return this.exclusive(async () => {
      const view = await this.configureView(state);
      if (state.pivotMode && !this.pivotValueFields(state).length)
        return { paths: [], total: this.total };
      return { paths: await columnPaths(view), total: this.total };
    });
  }

  async setDepth(state: State, depth: number) {
    return this.exclusive(async () => {
      const view = await this.configureView(state);
      await view.set_depth(depth);
      const rows = await view.to_json();
      state.expandedGroups = rows
        .filter(
          (row) =>
            row.__ROW_PATH__?.length > 0 && row.__ROW_PATH__.length <= depth,
        )
        .map((row) => JSON.stringify(row.__ROW_PATH__));
      this.total = Math.max(
        0,
        (await view.num_rows()) -
          (state.group.length || state.pivotMode ? 1 : 0),
      );
    });
  }

  async toggleGroup(state: State, row: number, expand: boolean) {
    return this.exclusive(async () => {
      const view = await this.configureView(state);
      const position = row + (state.group.length || state.pivotMode ? 1 : 0),
        ordered = await this.pivotSortedRows(state, view);
      const index = ordered ? ordered[position].index : position;
      const [record] = await view.to_json({
        start_row: index,
        end_row: index + 1,
      });
      const key = JSON.stringify(record.__ROW_PATH__);
      if (expand) {
        await view.expand(index);
        state.expandedGroups.push(key);
      } else {
        await view.collapse(index);
        state.expandedGroups = state.expandedGroups.filter(
          (path) => path !== key,
        );
      }
      this.total = Math.max(
        0,
        (await view.num_rows()) -
          (state.group.length || state.pivotMode ? 1 : 0),
      );
    });
  }

  request(state: State, start: number, end: number): ServerRequest {
    const operators: Record<string, string> = {
      "==": "equals",
      "!=": "notEqual",
      ">": "greaterThan",
      ">=": "greaterThanOrEqual",
      "<": "lessThan",
      "<=": "lessThanOrEqual",
      contains: "contains",
      "not contains": "notContains",
      "not contain": "notContains",
      "begins with": "startsWith",
      "ends with": "endsWith",
      between: "inRange",
      "is null": "blank",
      "is not null": "notBlank",
    };
    const groups = new Map<string, Condition[]>();
    for (const condition of state.filters)
      groups.set(condition.column, [
        ...(groups.get(condition.column) ?? []),
        condition,
      ]);
    const filterModel = Object.fromEntries(
      [...groups].map(([field, conditions]) => {
        const column = this.columns.find((column) => column.field === field),
          filterType =
            column?.type === "date" || column?.type === "datetime"
              ? "date"
              : column && /float|integer/.test(column.type)
                ? "number"
                : "text";
        const models = conditions.map((condition) =>
          column?.type === "boolean" && condition.operator === "=="
            ? {
                filterType: "text",
                type: condition.value === "true" ? "true" : "false",
              }
            : condition.operator === "in" || condition.operator === "not in"
              ? {
                  filterType: "set",
                  values: condition.values ?? condition.value.split("\n"),
                }
              : {
                  filterType,
                  type: operators[condition.operator] ?? condition.operator,
                  ...(filterType === "date"
                    ? {
                        dateFrom: condition.value
                          ? `${condition.value} 00:00:00`
                          : null,
                        dateTo: condition.value2
                          ? `${condition.value2} 00:00:00`
                          : null,
                      }
                    : {
                        filter:
                          filterType === "number"
                            ? Number(condition.value)
                            : condition.value,
                        ...(condition.value2 !== undefined
                          ? {
                              filterTo:
                                filterType === "number"
                                  ? Number(condition.value2)
                                  : condition.value2,
                            }
                          : {}),
                      }),
                },
        );
        return [
          field,
          models.length === 1
            ? models[0]
            : {
                filterType,
                operator: (conditions[0].join ?? "and").toUpperCase(),
                conditions: models,
              },
        ];
      }),
    );
    return {
      startRow: start,
      endRow: end,
      sortModel: state.sort.map(([colId, sort]) => ({ colId, sort })),
      filterModel,
      rowGroupCols: state.group.map((field) => ({ id: field, field })),
      pivotCols: state.pivot.map((field) => ({ id: field, field })),
      valueCols: Object.entries(state.aggregates).map(([field, aggFunc]) => ({
        id: field,
        field,
        aggFunc,
      })),
      pivotMode: !!state.pivotMode,
      groupKeys: [],
      ...(state.query ? { query: state.query } : {}),
    };
  }

  private pivotPrefixRows(state: State, depth: number): Promise<Row[]> {
    return (async () => {
      if (!state.pivotMode || depth < 1 || depth >= state.pivot.length)
        return [];
      await this.ensurePivotMembers(state);
      const config = {
          ...this.config(state),
          split_by: (this.config(state).split_by ?? []).slice(0, depth),
        },
        key = JSON.stringify([this.revision, config]);
      const cached = this.pivotTotalCache.get(key);
      if (cached) return cached;
      const view = await this.table.view(config),
        rows = this.sourceRecords(
          (await view.to_json({ index: true })) as Row[],
          state,
        );
      await view.delete();
      this.pivotTotalCache.set(key, rows);
      return rows;
    })();
  }

  pivotTotals(state: State, depth: number): Promise<Row[]> {
    return this.exclusive(() => this.pivotPrefixRows(state, depth));
  }

  private pivotSortCache?: { key: string; rows: { row: Row; index: number }[] };
  private async pivotSortedRows(
    state: State,
    view: View,
  ): Promise<{ row: Row; index: number }[] | undefined> {
    const secondary =
        state.pivotMode && state.sort.some(([field]) => field.includes("|")),
      aggregateSort = state.group.length > 0 && state.sort.length > 0,
      blankOrder = state.group.some(
        (field) =>
          this.columns.find((column) => column.field === field)?.type ===
            "string" &&
          this.rows.some((row) => row[field] == null || row[field] === ""),
      );
    if (!secondary && !aggregateSort && !blankOrder) return;
    const key = JSON.stringify([
      this.revision,
      this.config(state),
      state.sort,
      state.expandedGroups,
      await view.num_rows(),
    ]);
    if (this.pivotSortCache?.key === key) return this.pivotSortCache.rows;
    const rows = ((await view.to_json({ index: true })) as Row[]).map(
        (row, index) => {
          this.restoreSourceAggregates(row, state);
          return { row, index };
        },
      ),
      prefixes = new Map<string, Map<string, Row>>();
    for (const [field] of state.sort) {
      const match = field.match(/^__pivot_total_(.+)\|(.+)$/);
      if (!match) continue;
      const prefix = JSON.parse(match[1]) as string[],
        depth = prefix.length;
      if (!prefixes.has(String(depth)))
        prefixes.set(
          String(depth),
          new Map(
            (await this.pivotPrefixRows(state, depth)).map((row) => [
              JSON.stringify(row.__ROW_PATH__),
              row,
            ]),
          ),
        );
    }
    let totals: Map<string, Row> | undefined;
    if (
      state.pivotMode &&
      state.sort.some(
        ([field]) => !field.includes("|") && !state.group.includes(field),
      )
    ) {
      const totalView = await this.table.view({
        ...this.config(state),
        split_by: [],
      });
      totals = new Map(
        ((await totalView.to_json({ index: true })) as Row[]).map((row) => {
          this.restoreSourceAggregates(row, state);
          return [JSON.stringify(row.__ROW_PATH__), row];
        }),
      );
      await totalView.delete();
    }
    const value = (row: Row, field: string) => {
      const path = row.__ROW_PATH__ as unknown[],
        match = field.match(/^__pivot_total_(.+)\|(.+)$/);
      if (match) {
        const prefix = JSON.parse(match[1]) as string[];
        return prefixes.get(String(prefix.length))?.get(JSON.stringify(path))?.[
          [...prefix, match[2]].join("|")
        ];
      }
      const level = state.group.indexOf(field);
      if (level >= 0) return path[level];
      if (
        path.length <= state.group.length &&
        !field.includes("|") &&
        !state.aggregates[field]
      )
        return undefined;
      if (path.length > state.group.length) {
        const ids = this.aggregateIds(row, state),
          source = ids?.length === 1 ? this.sourceRows.get(ids[0]) : undefined;
        if (source) {
          const formula = state.formulas.find(
            (formula) => formula.name === field,
          );
          return formula
            ? evaluateFormula(formula, source, this.columns, state.formulas)
            : source[field];
        }
      }
      return field.includes("|")
        ? row[field]
        : (totals?.get(JSON.stringify(path))?.[field] ?? row[field]);
    };
    const compare = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
      if (blankOrder) {
        const ap = a.row.__ROW_PATH__ as unknown[],
          bp = b.row.__ROW_PATH__ as unknown[];
        if (
          ap.length <= state.group.length &&
          !state.sort.some(
            ([field]) =>
              field === state.group[ap.length - 1] ||
              !!state.aggregates[field] ||
              (state.pivotMode && field.includes("|")),
          )
        ) {
          const ab = ap.at(-1) == null || ap.at(-1) === "",
            bb = bp.at(-1) == null || bp.at(-1) === "";
          if (ab !== bb) return ab ? 1 : -1;
        }
      }
      for (const [field, direction] of state.sort) {
        const av = value(a.row, field),
          bv = value(b.row, field);
        const delta =
          av == null
            ? bv == null
              ? 0
              : -1
            : bv == null
              ? 1
              : av > bv
                ? 1
                : av < bv
                  ? -1
                  : 0;
        if (delta) return direction === "desc" ? -delta : delta;
      }
      return a.index - b.index;
    };
    const children = new Map<string, typeof rows>();
    let root: (typeof rows)[number] | undefined;
    for (const item of rows) {
      const path = item.row.__ROW_PATH__ as unknown[];
      if (!path?.length) {
        root = item;
        continue;
      }
      const parent = JSON.stringify(path.slice(0, -1));
      const list = children.get(parent) ?? [];
      list.push(item);
      children.set(parent, list);
    }
    const ordered: typeof rows = root ? [root] : [],
      append = (parent: unknown[]) => {
        const siblings = children.get(JSON.stringify(parent)) ?? [];
        siblings.sort(compare);
        for (const item of siblings) {
          ordered.push(item);
          append(item.row.__ROW_PATH__ as unknown[]);
        }
      };
    append([]);
    this.pivotSortCache = { key, rows: ordered };
    return ordered;
  }

  private async ensurePivotMembers(state: State) {
    const config = this.config(state),
      fields = (config.group_by ?? []).slice(0, state.group.length),
      key = JSON.stringify([
        this.revision,
        fields,
        state.pivot,
        config.expressions,
        config.filter,
        config.filter_op,
      ]);
    if (this.pivotMembers?.key === key) return;
    const view = await this.table.view({
        ...config,
        columns: ["__psp_id__", ...fields],
        group_by: [],
        split_by: [],
        sort: [["__psp_id__", "asc"]],
      }),
      records = (await view.to_json()) as Row[];
    await view.delete();
    const paths = new Map<string, unknown[]>(),
      pivotKeys = new Map<string, string[]>();
    for (const row of records) {
      const pivot = state.pivot.map((field) =>
        this.sourceGroupKey(this.sourceRows.get(row.__psp_id__) ?? {}, field),
      );
      pivotKeys.set(JSON.stringify(pivot), pivot);
      const path: unknown[] = [];
      for (const field of [undefined, ...fields]) {
        if (field) path.push(row[field]);
        const token = JSON.stringify(path),
          ids = paths.get(token) ?? [];
        ids.push(row.__psp_id__);
        paths.set(token, ids);
      }
    }
    this.pivotMembers = {
      key,
      paths,
      pivotKeys: [...pivotKeys.values()].sort((a, b) => {
        for (const [index, value] of a.entries())
          if (value !== b[index]) return value < b[index] ? -1 : 1;
        return 0;
      }),
    };
  }

  private aggregateIds(row: Row, state: State): unknown[] | undefined {
    const ids = row.__INDEX__ as unknown[] | undefined;
    if (ids?.length || !state.pivotMode) return ids;
    return this.pivotMembers?.paths.get(
      JSON.stringify(
        ((row.__ROW_PATH__ as unknown[]) ?? []).slice(0, state.group.length),
      ),
    );
  }

  private sourceGroupKey(row: Row, field: string): string {
    const column = this.columns.find((column) => column.field === field);
    let value = row[field];
    if (value && typeof value === "object" && !(value instanceof Date)) {
      const cellField = column?.renderFnParams?.hoverCard?.cellField ?? "value";
      value =
        !Array.isArray(value) && cellField in value
          ? (value as Row)[cellField]
          : JSON.stringify(value);
    }
    if (column?.type === "string")
      return value == null || value === "" ? "" : String(value);
    if (column?.type === "date")
      return value == null
        ? "-"
        : new Date(value as string | number | Date).toISOString().slice(0, 10);
    return String(value ?? null);
  }

  private restoreSourceAggregates(
    row: Row,
    state: State,
    pivotFields = state.pivot,
  ) {
    const ids = this.aggregateIds(row, state),
      path = row.__ROW_PATH__ as unknown[] | undefined;
    if (
      !ids?.length ||
      !path ||
      (!state.pivotMode && path.length > state.group.length)
    )
      return;
    const ordered = [...ids].sort((a, b) => Number(a) - Number(b)),
      depth = Math.min(path.length, state.group.length);
    for (const key of Object.keys(row)) {
      const parts = state.pivotMode ? key.split("|") : [key],
        field = parts.at(-1)!,
        kind = state.aggregates[field];
      if (!kind) continue;
      const prefix = parts.slice(0, -1),
        selected = prefix.length
          ? ordered.filter((id) => {
              const source = this.sourceRows.get(id) ?? {};
              return prefix.every(
                (part, index) =>
                  this.sourceGroupKey(source, pivotFields[index]) === part,
              );
            })
          : ordered;
      const cacheKey = JSON.stringify([
        this.revision,
        kind,
        field,
        depth,
        state.group,
        state.pivot,
        prefix,
        state.formulas,
        selected,
      ]);
      if (this.sourceAggregateCache.has(cacheKey)) {
        row[key] = this.sourceAggregateCache.get(cacheKey);
        continue;
      }
      const formula = state.formulas.find((formula) => formula.name === field);
      const fold = (
        members: unknown[],
        level: number,
        allMembers = ordered,
      ): unknown => {
        if (level >= state.group.length)
          return aggregateLikeWorkspace(
            kind,
            members.map((id) => {
              const source = this.sourceRows.get(id) ?? {};
              return formula
                ? evaluateFormula(formula, source, this.columns, state.formulas)
                : source[field];
            }),
          );
        const children = new Map<string, unknown[]>();
        for (const id of allMembers) {
          const group = this.sourceGroupKey(
              this.sourceRows.get(id) ?? {},
              state.group[level],
            ),
            groupIds = children.get(group) ?? [];
          groupIds.push(id);
          children.set(group, groupIds);
        }
        const selectedIds = new Set(members),
          values = [...children]
            .sort(([a], [b]) =>
              a === "" ? (b === "" ? 0 : 1) : b === "" ? -1 : 0,
            )
            .map(([, ids]) =>
              fold(
                ids.filter((id) => selectedIds.has(id)),
                level + 1,
                ids,
              ),
            );
        return aggregateLikeWorkspace(kind, values);
      };
      const totals =
        state.pivotMode && prefix.length < state.pivot.length
          ? this.pivotMembers?.pivotKeys.filter((keys) =>
              prefix.every((part, index) => keys[index] === part),
            )
          : undefined;
      const aggregate = totals
          ? aggregateLikeWorkspace(
              kind,
              totals.map((keys) =>
                fold(
                  ordered.filter((id) => {
                    const source = this.sourceRows.get(id) ?? {};
                    return keys.every(
                      (part, index) =>
                        this.sourceGroupKey(source, state.pivot[index]) ===
                        part,
                    );
                  }),
                  depth,
                ),
              ),
            )
          : fold(selected, depth),
        value =
          (kind === "avg" || kind === "count") &&
          aggregate &&
          typeof aggregate === "object"
            ? (aggregate as { value: unknown }).value
            : aggregate;
      row[key] = value;
      this.sourceAggregateCache.set(cacheKey, value);
    }
  }

  private sourceRecords(records: Row[], state: State): Row[] {
    for (const row of records) {
      const ids = this.aggregateIds(row, state),
        path = row.__ROW_PATH__ as unknown[] | undefined;
      const source =
        ids?.length === 1 &&
        !state.pivotMode &&
        (!path || path.length > state.group.length)
          ? this.sourceRows.get(ids[0])
          : undefined;
      delete row.__INDEX__;
      delete row.__psp_id__;
      if (!source) {
        const aggregateRow: Row = { ...row, __INDEX__: ids };
        this.restoreSourceAggregates(aggregateRow, state);
        for (const key of Object.keys(row)) row[key] = aggregateRow[key];
        continue;
      }
      for (const field of Object.keys(row))
        if (Object.hasOwn(source, field)) row[field] = source[field];
      for (const formula of state.formulas)
        if (Object.hasOwn(row, formula.name))
          row[formula.name] = evaluateFormula(
            formula,
            source,
            this.columns,
            state.formulas,
          );
      Object.defineProperty(row, "__source", {
        value: source,
        enumerable: false,
      });
    }
    return records;
  }

  async viewport(
    state: State,
    start: number,
    end: number,
  ): Promise<{ rows: Row[]; paths: string[]; total: number }> {
    return this.exclusive(async () => {
      const view = await this.configureView(state);
      if (
        state.pivotMode &&
        !this.pivotValueFields(state).length &&
        !state.group.length
      )
        return { rows: [], paths: [], total: 0 };
      const offset = state.group.length || state.pivotMode ? 1 : 0;
      const ordered = await this.pivotSortedRows(state, view);
      const rows = ordered
        ? structuredClone(
            ordered.slice(start + offset, end + offset).map((item) => item.row),
          )
        : ((await view.to_json({
            start_row: start + offset,
            end_row: end + offset,
            index: true,
          })) as Row[]);
      this.sourceRecords(rows, state);
      return {
        rows,
        paths:
          state.pivotMode && !this.pivotValueFields(state).length
            ? []
            : await columnPaths(view),
        total: this.total,
      };
    });
  }

  async export(state: State) {
    return this.exclusive(async () => {
      if (
        state.pivotMode &&
        !this.pivotValueFields(state).length &&
        !state.group.length
      )
        return [];
      if (!state.group.length && !state.pivotMode) {
        const view = await this.configureView(state);
        return this.sourceRecords(
          (await view.to_json({ index: true })) as Row[],
          state,
        );
      }
      if (state.pivotMode) await this.ensurePivotMembers(state);
      const view = await this.table.view(this.config(state));
      const ordered = await this.pivotSortedRows(state, view);
      const rows = this.sourceRecords(
        ordered
          ? structuredClone(ordered.slice(1).map((item) => item.row))
          : ((await view.to_json({ start_row: 1, index: true })) as Row[]),
        state,
      );
      await view.delete();
      return rows;
    });
  }

  async visibleData(state: State) {
    return this.exclusive(async () => {
      const view = await this.configureView(state);
      if (
        state.pivotMode &&
        !this.pivotValueFields(state).length &&
        !state.group.length
      )
        return [];
      const offset = state.group.length || state.pivotMode ? 1 : 0,
        ordered = await this.pivotSortedRows(state, view);
      return this.sourceRecords(
        ordered
          ? structuredClone(ordered.slice(offset).map((item) => item.row))
          : ((await view.to_json({ start_row: offset, index: true })) as Row[]),
        state,
      );
    });
  }

  async rawData(state: State) {
    return this.exclusive(async () => {
      const config = this.config(state);
      const view = await this.table.view({
        ...config,
        columns: [
          ...new Set([
            ...this.columns.map((column) => column.field),
            ...state.formulas.map((formula) => formula.name),
          ]),
        ],
        group_by: [],
        split_by: [],
      });
      const data = (await view.to_json({ index: true })) as Row[];
      const rows = data.map((row) => {
        const ids = row.__INDEX__ as unknown[] | undefined;
        delete row.__INDEX__;
        const source =
          ids?.length === 1 ? this.sourceRows.get(ids[0]) : undefined;
        return source
          ? {
              ...row,
              ...source,
              ...Object.fromEntries(
                state.formulas.map((formula) => [
                  formula.name,
                  evaluateFormula(
                    formula,
                    source,
                    this.columns,
                    state.formulas,
                  ),
                ]),
              ),
            }
          : row;
      });
      await view.delete();
      return rows;
    });
  }

  async chartProjection(
    state: State,
    displayed?: ChartDisplayColumn[],
    range?: { startRow: number; endRow: number },
  ): Promise<ChartViewProjection | undefined> {
    if (!state.group.length && !state.pivotMode) return;
    return this.exclusive(() =>
      this.materializedChartView(state, displayed, range),
    );
  }

  displayKey(field: string) {
    return field;
  }
  sourceKey(field: string) {
    return field;
  }
  chartFieldId(state: State, field: string, pivotPath: string[] = []) {
    const formula = state.formulas.find((item) => item.name === field),
      base = formula?.id ? `formula_${formula.id}` : field;
    return state.pivotMode && state.pivot.length
      ? `pivot_${state.pivot.join("-")}_${pivotPath.join("-")}_${base}`
      : base;
  }

  async chartSelectionNodes(
    state: State,
    isServerSide = this.server,
  ): Promise<ChartSelectionNode[]> {
    return this.exclusive(async () => {
      const current = await this.configureView(state),
        currentOrder = await this.pivotSortedRows(state, current),
        offset = state.group.length || state.pivotMode ? 1 : 0;
      const shown = currentOrder
        ? currentOrder.slice(offset).map((item) => item.row)
        : ((await current.to_json({
            start_row: offset,
            index: true,
          })) as Row[]);
      const token = (row: Row) =>
        state.group.length || state.pivotMode
          ? JSON.stringify(row.__ROW_PATH__)
          : JSON.stringify(row.__INDEX__);
      const positions = new Map(shown.map((row, index) => [token(row), index])),
        config = this.config(state),
        view = await this.table.view({
          ...config,
          columns: state.pivotMode
            ? config.columns
            : [
                ...new Set([
                  ...this.columns.map((column) => column.field),
                  ...state.formulas.map((formula) => formula.name),
                  "__psp_id__",
                ]),
              ],
        });
      if (state.group.length || state.pivotMode)
        await view.set_depth(state.group.length + 1);
      const fullOrder = await this.pivotSortedRows(state, view),
        source = fullOrder
          ? structuredClone(fullOrder.slice(offset).map((item) => item.row))
          : ((await view.to_json({ start_row: offset, index: true })) as Row[]);
      await view.delete();
      const tokens = source.map(token),
        records = this.sourceRecords(source, state),
        root: ChartSelectionNode = {
          group: true,
          displayed: false,
          expanded: true,
          rowIndex: null,
          level: -1,
          childrenAfterFilter: [],
          ...(isServerSide ? {} : { childrenAfterSort: [] }),
        },
        nodes: ChartSelectionNode[] = [],
        byPath = new Map<string, ChartSelectionNode>([["[]", root]]);
      for (const [index, row] of records.entries()) {
        const path = (row.__ROW_PATH__ as unknown[] | undefined) ?? [],
          group =
            !!(state.group.length || state.pivotMode) &&
            path.length <= Math.max(1, state.group.length),
          level = path.length ? path.length - 1 : 0,
          field = group ? state.group[level] : undefined,
          key =
            group && !isServerSide && path.at(-1) != null
              ? String(path.at(-1))
              : path.at(-1),
          rowIndex = positions.get(tokens[index]) ?? null;
        const aggData: Row = {};
        if (group)
          for (const [entry, value] of Object.entries(row)) {
            const parts = state.pivotMode ? entry.split("|") : [entry],
              measure = parts.at(-1)!;
            if (!state.aggregates[measure]) continue;
            aggData[this.chartFieldId(state, measure, parts.slice(0, -1))] =
              !isServerSide &&
              ["avg", "count"].includes(state.aggregates[measure])
                ? { value }
                : value;
          }
        const groupData =
          group && field
            ? {
                [isServerSide
                  ? `ag-Grid-AutoColumn-${field}`
                  : "ag-Grid-AutoColumn"]: key,
              }
            : undefined;
        const data = group
          ? isServerSide
            ? {
                ...Object.fromEntries(
                  state.group
                    .slice(0, path.length)
                    .map((field, index) => [field, path[index]]),
                ),
                ...aggData,
              }
            : undefined
          : {
              ...((row as Row & { __source?: Row }).__source ??
                Object.fromEntries(
                  Object.entries(row).filter(
                    ([field]) =>
                      !field.startsWith("__") &&
                      !state.formulas.some((formula) => formula.name === field),
                  ),
                )),
            };
        const node: ChartSelectionNode = {
          path,
          data,
          aggData: group && !isServerSide ? aggData : undefined,
          groupData,
          group,
          displayed: rowIndex !== null,
          expanded:
            group && state.expandedGroups.includes(JSON.stringify(path)),
          rowIndex,
          level,
          key,
          field,
          groupValue: key,
          ...(field ? { rowGroupColumn: { getColId: () => field } } : {}),
          childrenAfterFilter: group ? [] : undefined,
          ...(!isServerSide && group ? { childrenAfterSort: [] } : {}),
          parent: path.length
            ? (byPath.get(JSON.stringify(path.slice(0, -1))) ?? root)
            : root,
        };
        node.parent!.childrenAfterFilter?.push(node);
        node.parent!.childrenAfterSort?.push(node);
        byPath.set(JSON.stringify(path), node);
        nodes.push(node);
      }
      return nodes;
    });
  }

  private async materializedChartView(
    state: State,
    displayed?: ChartDisplayColumn[],
    range?: { startRow: number; endRow: number },
  ): Promise<ChartViewProjection> {
    const view = await this.configureView(state),
      paths = await columnPaths(view),
      ordered = await this.pivotSortedRows(state, view);
    const allRecords = ordered
        ? structuredClone(ordered.slice(1).map((item) => item.row))
        : ((await view.to_json({ start_row: 1, index: true })) as Row[]),
      rawRecords = range
        ? allRecords.slice(
            Math.min(range.startRow, range.endRow),
            Math.max(range.startRow, range.endRow) + 1,
          )
        : allRecords;
    if (!state.pivotMode)
      for (const row of rawRecords)
        for (const field of [
          ...this.columns.map((column) => column.field),
          ...state.formulas.map((formula) => formula.name),
        ])
          if (!Object.hasOwn(row, field)) row[field] = undefined;
    const records = this.sourceRecords(rawRecords, state),
      defaultCategory = state.group.length
        ? this.server
          ? `ag-Grid-AutoColumn-${state.group[0]}`
          : "ag-Grid-AutoColumn"
        : "AG-GRID-DEFAULT-CATEGORY";
    const category = state.chartCategoryExplicit
        ? state.chartCategory
        : defaultCategory,
      categories =
        ["treemap", "sunburst"].includes(state.chartType) &&
        state.chartCategories !== undefined
          ? state.chartCategories
          : [category],
      groupedCategory =
        !!state.group.length &&
        categories.some((field) => field.startsWith("ag-Grid-AutoColumn")),
      virtualCategory =
        categories.length === 1 && category === "AG-GRID-DEFAULT-CATEGORY";
    const definition = (field: string): Column =>
      this.columns.find((column) => column.field === field) ?? {
        field,
        label:
          state.formulas.find((formula) => formula.name === field)?.name ??
          field,
        type: "float",
        width: 150,
      };
    let columns = displayed?.filter(
      (column) => !column.key.startsWith("__ROW_PATH__"),
    );
    if (!columns) {
      columns = paths
        .filter(
          (key) =>
            key !== "__ROW_PATH__" &&
            (state.pivotMode
              ? !state.hidden.includes(`__pivot_hidden__:${key}`)
              : !state.hidden.includes(key)),
        )
        .map((key) => {
          const parts = key.split("|"),
            field = parts.at(-1)!,
            pivotPath = state.pivotMode ? parts.slice(0, -1) : undefined;
          return {
            key,
            field,
            label: definition(field).label,
            pivotPath,
            headerPath: pivotPath,
          };
        });
      if (state.pivotMode) {
        const projected: ChartDisplayColumn[] = [],
          seen = new Set<string>();
        for (const column of columns) {
          const path = column.pivotPath ?? [];
          let depth = 0;
          for (const level of path.keys())
            if (
              level < path.length - 1 &&
              !state.pivotExpandedGroups.includes(
                JSON.stringify(path.slice(0, level + 1)),
              )
            ) {
              depth = level + 1;
              break;
            }
          if (!depth) {
            projected.push(column);
            continue;
          }
          const prefix = path.slice(0, depth),
            key = `__pivot_total_${JSON.stringify(prefix)}|${column.field}`;
          if (seen.has(key)) continue;
          seen.add(key);
          projected.push({
            ...column,
            key,
            pivotPath: prefix,
            headerPath: prefix,
            totalDepth: depth,
            totalSourceKey: [...prefix, column.field].join("|"),
          });
        }
        columns = projected;
        const fields = Object.keys(state.aggregates);
        columns.sort((a, b) => {
          for (const [index, part] of (a.pivotPath ?? []).entries()) {
            const other = b.pivotPath?.[index] ?? "";
            if (part !== other) return part < other ? -1 : 1;
          }
          return fields.indexOf(a.field) - fields.indexOf(b.field);
        });
      }
      const order = state.pivotMode ? state.secondaryOrder : state.order,
        positions = new Map(order?.map((field, index) => [field, index]));
      columns.sort(
        (a, b) =>
          (positions.get(a.key) ?? Infinity) -
          (positions.get(b.key) ?? Infinity),
      );
      columns = [
        ...columns.filter((column) => state.pinned[column.key] === "left"),
        ...columns.filter((column) => !state.pinned[column.key]),
        ...columns.filter((column) => state.pinned[column.key] === "right"),
      ];
    }
    const nativeField = (column: ChartDisplayColumn) =>
      this.chartFieldId(state, column.field, column.pivotPath);
    const allColumns: ChartDisplayColumn[] = state.pivotMode
      ? [
          ...columns,
          ...paths
            .filter((key) => key !== "__ROW_PATH__")
            .map((key) => {
              const parts = key.split("|"),
                field = parts.at(-1)!;
              return {
                key,
                field,
                label: definition(field).label,
                pivotPath: parts.slice(0, -1),
                headerPath: parts.slice(0, -1),
              };
            }),
        ]
      : [
          ...state.order,
          ...this.columns.map((column) => column.field),
          ...state.formulas.map((formula) => formula.name),
        ]
          .filter(
            (field, index, fields) =>
              fields.indexOf(field) === index &&
              (this.columns.some((column) => column.field === field) ||
                state.formulas.some((formula) => formula.name === field)),
          )
          .map((field) => ({
            key: field,
            field,
            label: definition(field).label,
          }));
    const available = allColumns.filter(
        (column, index, list) =>
          list.findIndex(
            (other) => nativeField(other) === nativeField(column),
          ) === index,
      ),
      hasProjectedSelection =
        state.chartSeriesExplicit ||
        state.chartSeries.some((field) =>
          available.some(
            (column) =>
              nativeField(column) === field &&
              nativeField(column) !== column.field,
          ),
        );
    const selected = (state.chartSeriesExplicit ? available : columns).filter(
      (column) => {
        const meta = definition(column.field),
          numeric = meta.chartDataType
            ? meta.chartDataType === "series"
            : /float|integer|number/.test(meta.type) ||
              state.formulas.some((formula) => formula.name === column.field);
        return (
          numeric &&
          (state.pivotMode
            ? !!state.aggregates[column.field] &&
              (!hasProjectedSelection ||
                state.chartSeries.includes(nativeField(column)))
            : state.chartSeries.includes(column.field) ||
              state.chartSeries.includes(nativeField(column)))
        );
      },
    );
    if (!state.pivotMode || hasProjectedSelection)
      selected.sort((a, b) => {
        const index = (column: ChartDisplayColumn) => {
          const native = state.chartSeries.indexOf(nativeField(column));
          return native >= 0 ? native : state.chartSeries.indexOf(column.field);
        };
        return index(a) - index(b);
      });
    const totals = new Map<number, Map<string, Row>>();
    for (const column of selected)
      if (column.totalDepth && !totals.has(column.totalDepth))
        totals.set(
          column.totalDepth,
          new Map(
            (await this.pivotPrefixRows(state, column.totalDepth)).map(
              (row) => [JSON.stringify(row.__ROW_PATH__), row],
            ),
          ),
        );
    const ancestors = new Set<string>();
    for (const row of records) {
      const path = row.__ROW_PATH__ as unknown[];
      for (const depth of path.keys())
        if (depth && depth <= state.group.length)
          ancestors.add(JSON.stringify(path.slice(0, depth)));
    }
    const groupingCache = new Map<string, { value: string[]; id: number }>(),
      groupedValues = new Map<Row, Row>();
    let groupId = 0;
    for (const row of records) {
      const path = (row.__ROW_PATH__ as unknown[]) ?? [],
        leaf = path.length > state.group.length;
      if (groupedCategory) {
        const values: Row = {};
        for (const dimension of categories) {
          if (dimension === "AG-GRID-DEFAULT-CATEGORY") continue;
          const auto = dimension.startsWith("ag-Grid-AutoColumn"),
            level = this.server
              ? Math.max(
                  0,
                  state.group.findIndex(
                    (field) => dimension === `ag-Grid-AutoColumn-${field}`,
                  ),
                )
              : 0,
            raw = auto
              ? this.server
                ? leaf
                  ? ((row as Row & { __source?: Row }).__source?.[
                      state.group[level]
                    ] ?? path[level])
                  : path.length === level + 1
                    ? path[level]
                    : " "
                : leaf
                  ? " "
                  : path.at(-1)
              : !leaf && !state.aggregates[dimension]
                ? undefined
                : row[dimension],
            value = [
              ...(!this.server
                ? path.slice(
                    0,
                    leaf ? state.group.length : Math.max(0, path.length - 1),
                  )
                : []),
              raw,
            ].map((item) => (item == null || item === "" ? " " : String(item))),
            key = value.filter(Boolean).join(" - "),
            id = groupId++;
          let grouped = groupingCache.get(key);
          if (!grouped) {
            grouped = { value, id };
            Object.defineProperty(grouped, "toString", {
              value: () => value.filter(Boolean).join(" - "),
            });
            groupingCache.set(key, grouped);
          }
          values[dimension] = grouped;
        }
        groupedValues.set(row, values);
      }
    }
    const visible =
      this.server || !groupedCategory
        ? records
        : records.filter(
            (row) => !ancestors.has(JSON.stringify(row.__ROW_PATH__)),
          );
    let data = visible.map((row, index) => {
      const path = (row.__ROW_PATH__ as unknown[]) ?? [],
        leaf = path.length > state.group.length;
      const dimensions = Object.fromEntries(
        categories.map((field) => [
          field,
          field === "AG-GRID-DEFAULT-CATEGORY"
            ? index + 1
            : groupedCategory
              ? groupedValues.get(row)?.[field]
              : !leaf && !state.aggregates[field]
                ? undefined
                : row[field],
        ]),
      );
      return {
        ...dimensions,
        ...Object.fromEntries(
          selected.map((column) => {
            const aggregate =
              !state.pivotMode && !leaf && !state.aggregates[column.field]
                ? undefined
                : column.totalDepth
                  ? totals.get(column.totalDepth)?.get(JSON.stringify(path))?.[
                      column.totalSourceKey!
                    ]
                  : row[column.key];
            return [
              nativeField(column),
              aggregate &&
              typeof aggregate === "object" &&
              typeof (aggregate as { value?: unknown }).value === "number"
                ? (aggregate as { value: number }).value
                : aggregate,
            ];
          }),
        ),
      };
    });
    const aggregation = state.chartOptions?.aggregation ?? "none";
    if (
      aggregation !== "none" &&
      !virtualCategory &&
      categories.length &&
      data.length
    ) {
      const fields = selected.map(nativeField),
        chartTable = await (
          await getPerspectiveWorker()
        ).table({
          ...Object.fromEntries(categories.map((field) => [field, "string"])),
          ...Object.fromEntries(fields.map((field) => [field, "float"])),
          __chart_order__: "integer",
        });
      await chartTable.update(
        data.map((row, index) => ({
          ...row,
          ...Object.fromEntries(
            categories.map((field) => [field, String(row[field])]),
          ),
          __chart_order__: index,
        })),
      );
      const grouped = await chartTable.view({
          columns: fields,
          group_by: categories,
          sort: [["__chart_order__", "asc"]],
          aggregates: {
            ...Object.fromEntries(fields.map((field) => [field, aggregation])),
            __chart_order__: "min",
          },
        }),
        groups = (await grouped.to_json({ index: true })) as Row[];
      await grouped.delete();
      await chartTable.delete();
      data = groups
        .filter(
          (row) =>
            (row.__ROW_PATH__ as unknown[])?.length === categories.length,
        )
        .map((row) => {
          const members = [...(row.__INDEX__ as number[])]
            .sort((a, b) => a - b)
            .map((index) => data[index]);
          return {
            ...Object.fromEntries(
              categories.map((field) => [field, members[0][field]]),
            ),
            ...Object.fromEntries(
              fields.map((field) => {
                const aggregate = aggregateLikeWorkspace(
                  aggregation,
                  members.map((member) => member[field]),
                );
                return [
                  field,
                  aggregate &&
                  typeof aggregate === "object" &&
                  "value" in aggregate
                    ? (aggregate as { value: unknown }).value
                    : aggregate,
                ];
              }),
            ),
          };
        });
    }
    const autoGroups: Column[] = state.group.length
      ? this.server
        ? state.group.map((field) => ({
            field: `ag-Grid-AutoColumn-${field}`,
            label: definition(field).label,
            type: "string",
            width: 200,
            chartDataType: "category",
          }))
        : [
            {
              field: "ag-Grid-AutoColumn",
              label: "Group",
              type: "string",
              width: 200,
              chartDataType: "category",
            },
          ]
      : [];
    return {
      data,
      category,
      categories: ["treemap", "sunburst"].includes(state.chartType)
        ? categories
        : undefined,
      groupedCategory,
      series: selected.map(nativeField),
      columns: [
        ...autoGroups,
        ...available.map((column) => {
          const base = definition(column.field),
            label = column.totalDepth
              ? base.label
              : [
                  ...(column.headerPath ?? column.pivotPath ?? []),
                  base.label,
                ].join(" - ");
          return {
            ...base,
            field: nativeField(column),
            label,
            ...(state.pivotMode ? { headerName: label } : {}),
            chartDataType:
              base.chartDataType ??
              (/float|integer|number/.test(base.type) ? "series" : "category"),
          };
        }),
      ],
    };
  }

  async chartData(state: State, rows?: Row[]) {
    return this.exclusive(async () => {
      if (!rows && (state.group.length || state.pivotMode))
        return (await this.materializedChartView(state)).data;
      const flattened = { ...state, group: [], pivot: [], pivotMode: false },
        config = this.config(flattened),
        categories =
          ["treemap", "sunburst"].includes(state.chartType) &&
          state.chartCategories !== undefined
            ? state.chartCategories
            : state.chartCategory
              ? [state.chartCategory]
              : [];
      const fields = [...new Set([...categories, ...state.chartSeries])],
        aggregation = state.chartOptions?.aggregation ?? "none";
      const virtualCategories = categories.filter(
        (field) =>
          !this.columns.some((column) => column.field === field) &&
          !state.formulas.some((formula) => formula.name === field),
      );
      let records: Row[];
      if (rows)
        records = rows.map((row) =>
          Object.fromEntries(fields.map((field) => [field, row[field]])),
        );
      else {
        const source = await this.table.view({
          ...config,
          columns: fields.filter((field) => !virtualCategories.includes(field)),
          group_by: [],
          split_by: [],
          sort: config.sort,
        });
        records = this.sourceRecords(
          (await source.to_json({ index: true })) as Row[],
          flattened,
        ).map((row) =>
          Object.fromEntries(fields.map((field) => [field, row[field]])),
        );
        await source.delete();
      }
      if (virtualCategories.length)
        records = records.map((row, index) => ({
          ...row,
          ...Object.fromEntries(
            virtualCategories.map((field) => [field, index + 1]),
          ),
        }));
      if (aggregation === "none" || !categories.length) return records;
      const schema = Object.fromEntries(
        fields.map((field) => [
          field,
          this.columns.find((column) => column.field === field)?.type ??
            "float",
        ]),
      );
      const chartTable = await (
        await getPerspectiveWorker()
      ).table({ ...schema, __chart_order__: "integer" });
      if (records.length)
        await chartTable.update(
          records.map((row, index) => ({ ...row, __chart_order__: index })),
        );
      const view = await chartTable.view({
        columns: state.chartSeries,
        group_by: categories,
        sort: [["__chart_order__", "asc"]],
        aggregates: {
          ...Object.fromEntries(
            state.chartSeries.map((field) => [field, aggregation]),
          ),
          __chart_order__: "min",
        },
      });
      const data = (await view.to_json({ index: true })) as Row[];
      await view.delete();
      await chartTable.delete();
      return data
        .filter(
          (row) =>
            (row.__ROW_PATH__ as unknown[])?.length === categories.length,
        )
        .map((row) => {
          const members = [...(row.__INDEX__ as number[])]
            .sort((a, b) => a - b)
            .map((index) => records[index]);
          delete row.__INDEX__;
          return {
            ...row,
            ...Object.fromEntries(
              categories.map((field, index) => [
                field,
                members.length
                  ? members[0][field]
                  : (row.__ROW_PATH__ as unknown[])[index],
              ]),
            ),
            ...Object.fromEntries(
              state.chartSeries.map((field) => {
                const aggregate = aggregateLikeWorkspace(
                  aggregation,
                  members.map((record) => record[field]),
                );
                return [
                  field,
                  (aggregation === "avg" || aggregation === "count") &&
                  aggregate &&
                  typeof aggregate === "object"
                    ? (aggregate as { value: unknown }).value
                    : aggregate,
                ];
              }),
            ),
          };
        });
    });
  }

  async dispose() {
    await this.exclusive(async () => {
      if (this.view) await this.view.delete();
      await this.table.delete();
    });
  }
}
