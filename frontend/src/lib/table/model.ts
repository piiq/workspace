export type Row = Record<string, unknown>;
export type Column = {
  sortable?: boolean;
  resizable?: boolean;
  suppressAutoSize?: boolean;
  cellRenderer?: any;
  rowGroupIndex?: number;
  pivotIndex?: number;
  sort?: "asc" | "desc";
  field: string;
  label: string;
  type: "string" | "float" | "integer" | "boolean" | "date" | "datetime";
  width: number;
  flex?: number;
  minWidth?: number;
  maxWidth?: number;
  align?: "left" | "center" | "right";
  groupPath?: string[];
  hide?: boolean;
  pinned?: "left" | "right" | null;
  rowGroup?: boolean;
  pivot?: boolean;
  aggFunc?: string | null;
  enableRowGroup?: boolean;
  enableValue?: boolean;
  enablePivot?: boolean;
  allowedAggFuncs?: string[];
  format?:
    | "currency"
    | "percent"
    | "magnitude"
    | "date"
    | "link"
    | "sparkline"
    | "boolean";
  color?: boolean;
  action?: boolean;
  formatterFn?:
    | "int"
    | "none"
    | "percent"
    | "normalized"
    | "normalizedPercent"
    | "dateToYear";
  decimalPlaces?: number;
  prefix?: string;
  suffix?: string;
  filterType?: "text" | "number" | "date" | "set";
  cellDataType?:
    | "text"
    | "number"
    | "boolean"
    | "date"
    | "dateString"
    | "object";
  chartDataType?: "category" | "series" | "time" | "excluded";
  headerTooltip?: string;
  enableCellChangeWs?: boolean;
  exportRaw?: boolean;
  cellRendererParams?:
    | Record<string, any>
    | ((params: any) => Record<string, any>);
  renderFn?: (
    | "greenRed"
    | "titleCase"
    | "hoverCard"
    | "cellOnClick"
    | "columnColor"
    | "showCellChange"
  )[];
  renderFnParams?: {
    actionType?: "groupBy" | "sendToAgent";
    groupBy?: { forceUpdate?: boolean; paramName: string; valueField?: string };
    sendToAgent?: { markdown?: string; agentId?: string };
    hoverCard?: { cellField?: string; title?: string; markdown?: string };
    colorValueKey?: string;
    colorRules?: {
      condition:
        | "eq"
        | "ne"
        | "gt"
        | "lt"
        | "gte"
        | "lte"
        | "between"
        | "contains"
        | "notContains";
      value?: string | number;
      range?: { min: number; max: number };
      color: string;
      fill?: boolean;
    }[];
  };
  sparkline?: {
    type: "line" | "area" | "bar";
    dataField?: string;
    options?: {
      padding?: {
        top?: number;
        right?: number;
        bottom?: number;
        left?: number;
      };
      stroke?: string;
      strokeWidth?: number;
      fill?: string;
      fillOpacity?: number;
      min?: number;
      max?: number;
      direction?: "vertical" | "horizontal";
      xKey?: string;
      yKey?: string;
      tooltip?: { enabled?: boolean; renderer?: string };
      axis?: {
        type?: "number" | "category" | "time";
        stroke?: string;
        strokeWidth?: number;
        paddingInner?: number;
        paddingOuter?: number;
      };
      markers?: {
        enabled?: boolean;
        shape?: "circle" | "diamond" | "square" | "plus" | "cross" | "triangle";
        size?: number;
        fill?: string;
        stroke?: string;
        strokeWidth?: number;
        highlightSize?: number;
      };
      highlightStyle?: { fill?: string; stroke?: string; strokeWidth?: number };
      pointsOfInterest?: {
        firstLast?: {
          size?: number;
          fill?: string;
          stroke?: string;
          strokeWidth?: number;
        };
        minimum?: {
          size?: number;
          fill?: string;
          stroke?: string;
          strokeWidth?: number;
        };
        maximum?: {
          size?: number;
          fill?: string;
          stroke?: string;
          strokeWidth?: number;
        };
        positiveNegative?: {
          positive?: {
            size?: number;
            fill?: string;
            stroke?: string;
            strokeWidth?: number;
          };
          negative?: {
            size?: number;
            fill?: string;
            stroke?: string;
            strokeWidth?: number;
          };
        };
        highlighted?: {
          size?: number;
          fill?: string;
          stroke?: string;
          strokeWidth?: number;
        };
      };
      customFormatter?:
        | string
        | ((params: { yValue: number; [key: string]: unknown }) => {
            fill?: string;
            stroke?: string;
            strokeWidth?: number;
            size?: number;
          });
      label?: {
        enabled?: boolean;
        fontWeight?: string;
        fontStyle?: string;
        fontSize?: number;
        fontFamily?: string;
        color?: string;
        placement?:
          | "inside"
          | "outside"
          | "inside-center"
          | "inside-start"
          | "inside-end"
          | "outside-center"
          | "outside-end";
      };
    };
  };
};

export function inferColumns(rows: Row[]): Column[] {
  return Object.keys(rows[0] ?? {}).map((field) => {
    const values = rows
        .slice(0, 100)
        .map((row) => row[field])
        .filter((value) => value != null),
      value = values[0],
      date =
        typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value),
      type: Column["type"] =
        typeof value === "number"
          ? "float"
          : typeof value === "boolean"
            ? "boolean"
            : date
              ? "date"
              : "string";
    return {
      field,
      label: field
        .replace(/([a-z\d])([A-Z])/g, "$1 $2")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (char) => char.toUpperCase()),
      type,
      width: 150,
      cellDataType:
        type === "float"
          ? "number"
          : type === "boolean"
            ? "boolean"
            : date
              ? "dateString"
              : typeof value === "object"
                ? "object"
                : "text",
      chartDataType:
        type === "float" &&
        !/(^|_)(year|date|day)/i.test(field) &&
        field.toLowerCase() !== "index"
          ? "series"
          : "category",
    };
  });
}
