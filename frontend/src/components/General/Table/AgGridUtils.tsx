import dayjs from "dayjs";
import { isCopilotAvailable } from "~/components/AI/hooks/useCopilotAvailable";
import type { AgGridEvents } from "~/components/General/Table/hooks/types";
import type { WidgetColumnDefT, WidgetContextType } from "~/components/types";
import type { Widget } from "~/lib/state/app";
import type {
  CellSelectionChangedEvent,
  ChartType,
  ColDef,
  DefaultMenuItem,
  GetContextMenuItemsParams,
  MenuItemDef,
} from "~/lib/table/types";
import { formatNumber } from "~/lib/utils/utils";
import {
  CellOnClickRenderer,
  CustomCellRenderer,
  HoverCardCellRenderer,
} from "./AgGrid";
import { getSelectedRangeData } from "./hooks/useCreateChart";

const datePattern = /^\d{4}-\d{2}-\d{2}$|^\d{1,2}\/\d{1,2}\/\d{4}$/;
const dateTimePattern = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d*)?/;
const isYearOrDateRegex = /(^|_)(year|date|day)/i;

const chartCellLimit =
  Number(import.meta.env.VITE_CHART_FROM_TABLE_CELL_LIMIT) || 200000;

export function isDate(value: any): boolean {
  return datePattern.test(value?.toString()) && dayjs(value).isValid();
}

export function isDateTime(value: any): boolean {
  return dateTimePattern.test(value?.toString()) && dayjs(value).isValid();
}

export function isDateorYearField(key: string): boolean {
  return isYearOrDateRegex.test(key);
}

export function isBigNumber(value: unknown): boolean {
  return typeof value === "number" && (value > 1000000 || value < -1000000);
}

export function isLink(value: unknown): boolean {
  return typeof value === "string" && value.startsWith("http");
}

export function formatDate(
  date: dayjs.ConfigType,
  template = "YYYY-MM-DD",
): string {
  // Use UTC mode to avoid timezone shifts when formatting dates
  return dayjs.utc(date).format(template);
}

export function formatTime(date: dayjs.ConfigType): string {
  return dayjs(date).format("hh:mm A");
}

export function getTimezoneCompact() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function convertToReadableLabel(key: string): string {
  return key
    ?.toString()
    ?.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    ?.replace(/([a-z\d])([A-Z])/g, "$1 $2")
    ?.replace(/_/g, " ")
    ?.replace(/\b\w/g, (char) => char?.toUpperCase());
}

function extractYearOrReturnInput(input: string): string {
  const pattern = /^(\d{4})-\d{2}-\d{2}$/;
  const match = input.match(pattern);
  return match ? match[1] : input;
}

export function determineFilterType(
  cellDataType: string | undefined | boolean,
  key: string,
  firstValue: unknown,
): "agNumberColumnFilter" | "agTextColumnFilter" | "agDateColumnFilter" {
  if (cellDataType) {
    if (cellDataType === "number") {
      return "agNumberColumnFilter";
    }
    if (cellDataType === "date" || key.toLocaleLowerCase().includes("date")) {
      return "agDateColumnFilter";
    }
    return "agTextColumnFilter"; // default to text filter for specified cellDataType
  }
  // if cellDataType does not exist, infer from data
  if (typeof firstValue === "number") {
    return "agNumberColumnFilter";
  }
  if (isDate(firstValue) || key.toLocaleLowerCase().includes("date")) {
    return "agDateColumnFilter";
  }
  return "agTextColumnFilter"; // default to text filter when inferring
}

function inferDataType(
  value: unknown,
  key: string,
): "number" | "object" | "boolean" | "link" | "date" | "text" {
  function processDefault(key: string): "date" | "text" {
    if (isDateorYearField(key)) {
      return "date";
    }
    return "text";
  }

  function processString(value: string): "link" | "date" | "text" {
    if (isLink(value)) {
      return "link";
    }
    // Check if the string matches a specific date pattern
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (datePattern.test(value) && isDate(value)) {
      return "date";
    }

    return processDefault(key);
  }

  switch (typeof value) {
    case "number":
      return "number";
    case "object":
      return "object";
    case "boolean":
      return "boolean";
    case "string":
      return processString(value);
    default:
      return processDefault(key);
  }
}

export function getDateFilterParams() {
  return {
    buttons: ["apply", "clear"],
    closeOnApply: true,
    defaultOption: "inRange",
    comparator: (
      filterLocalDateAtMidnight: Date,
      cellValue: string | number | Date,
    ) => {
      if (typeof cellValue === "number" && cellValue.toString().length === 4)
        cellValue = new Date(cellValue, 0, 1);

      if (!dayjs(cellValue).isValid()) {
        return 0;
      }
      const cellDate = dayjs(cellValue).toDate();
      if (cellDate < filterLocalDateAtMidnight) {
        return -1;
      }
      if (cellDate > filterLocalDateAtMidnight) {
        return 1;
      }
      return 0;
    },
  };
}

export function formatObjectValue<T>(value: T): string | T {
  if (typeof value === "object" && !Array.isArray(value)) {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return value
      ?.map((v) => (typeof v === "object" ? JSON.stringify(v) : v))
      ?.join(", ");
  }

  return value;
}

export function inferChartDataType(
  value: unknown,
  { isDateCol, isIndex }: { isDateCol?: boolean; isIndex?: boolean } = {},
): "category" | "series" {
  if (isDateCol || isIndex || typeof value === "string") {
    return "category";
  }
  if (typeof value === "number") {
    return "series";
  }

  return "category";
}

const CellRendererTypes = {
  hoverCard: HoverCardCellRenderer,
  cellOnClick: CellOnClickRenderer,
};

const ChartTypeToCellType = { category: "text" } as const;

const RendererPriority = [
  "hoverCard",
  "cellOnClick",
] as const;

function CellRendererComponent(renderFn: WidgetColumnDefT["renderFn"]) {
  if (!renderFn?.length) return undefined;

  const type = RendererPriority.find((type) => renderFn?.includes(type));

  if (type) return CellRendererTypes[type];
  if (renderFn.includes("showCellChange")) return undefined;
  return CustomCellRenderer;
}

const getCellClass = (align: "left" | "center" | "right") => {
  if (align === "center") return "text-center";
  if (align === "right") return "ag-right-aligned-cell";
  if (align === "left") return "ag-left-aligned-cell";
};

export function getColumnDefs(
  data: object[] | object,
  widget: Pick<
    Partial<Widget & { widgetId?: Widget["widgetId"] }>,
    "data" | "widgetId" | "external" | "storage"
  >,
  decimalPlaces = 3,
  considerHide = true,
): ColDef[] {
  if (!data) return [];
  const newColumnDefs: ColDef[] = [];

  const globalFormatterFn = widget?.data?.table?.formatterFn;

  const columnDefs = Object.fromEntries(
    widget?.data?.table?.columnsDefs?.map((column) => {
      return [
        column.field,
        {
          field: column.field,
          headerName: column.headerName,
          cellDataType: column.cellDataType,
          chartDataType: column.chartDataType,
          renderFn: column.renderFn,
          renderFnParams: column.renderFnParams ?? {},
          formatterFn: column.formatterFn || globalFormatterFn,
          decimalPlaces: column.decimalPlaces,
          prefix: column.prefix,
          suffix: column.suffix,
          rowGroup: column.rowGroup,
          hide: column.hide,
          headerTooltip: column.headerTooltip,
          width: column.width,
          maxWidth: column.maxWidth,
          minWidth: column.minWidth,
          aggFunc: column.aggFunc,
          pinned: column.pinned,
          sparkline: column.sparkline,
          align: column.align,
        } as Partial<ColDef> & {
          renderFn?: WidgetColumnDefT["renderFn"];
          formatterFn?: WidgetColumnDefT["formatterFn"];
          decimalPlaces?: WidgetColumnDefT["decimalPlaces"];
          renderFnParams?: WidgetColumnDefT["renderFnParams"];
          prefix?: WidgetColumnDefT["prefix"];
          suffix?: WidgetColumnDefT["suffix"];
          sparkline?: WidgetColumnDefT["sparkline"];
          align?: WidgetColumnDefT["align"];
        },
      ];
    }) ?? [],
  );

  const fullData = Array.isArray(data) ? data : [data];

  data = fullData[0];

  const transpose = widget?.data?.table?.transpose;

  const typeCheckData = [
    fullData?.[Math.floor(fullData.length / 2)],
    fullData?.[Math.floor(fullData.length / 3)],
    fullData?.[Math.floor(fullData.length / 4)],
    fullData?.[fullData.length - 1],
    ...(fullData?.slice(0, 100) || []),
  ];

  for (const key in data) {
    const type = typeCheckData
      .filter((item) => item?.[key] !== null && item?.[key] !== undefined)
      .map((item) => typeof item?.[key])
      .reduce(
        (a, b, _i, arr) =>
          arr.filter((v) => v === a).length >= arr.filter((v) => v === b).length
            ? a
            : b,
        null,
      );

    const colDef = columnDefs?.[key];

    if (!colDef && globalFormatterFn) {
      columnDefs[key] = { formatterFn: globalFormatterFn };
    }

    const nonNullValue = fullData?.find(
      (item) => typeof item?.[key] === type,
    )?.[key];
    const cellDataType =
      colDef?.cellDataType?.toString() ||
      ChartTypeToCellType?.[colDef?.chartDataType];

    const dataType =
      cellDataType || inferDataType(nonNullValue, colDef?.headerName ?? key);

    const isIndex = key.toLocaleLowerCase() === "index";

    const isDateCol =
      dataType === "date" ||
      (colDef?.chartDataType !== "series" && isDateorYearField(key));

    const chartDataType =
      colDef?.chartDataType ||
      inferChartDataType(nonNullValue, { isDateCol, isIndex });

    const isNumericType =
      (transpose && !isIndex) || typeof nonNullValue === "number";

    if (columnDefs?.[key]) {
      columnDefs[key].chartDataType = chartDataType;
      columnDefs[key].cellDataType = dataType;
    }

    const cellClass = getCellClass(colDef?.align);

    const columnConfig = {
      workspaceColumn: colDef,
      colId: key,
      field: key,
      headerName: transpose
        ? extractYearOrReturnInput(colDef?.headerName ?? key)
        : (colDef?.headerName ?? convertToReadableLabel(key)),
      aggFunc: colDef?.aggFunc ?? null,
      pinned: isIndex ? "left" : (colDef?.pinned ?? null),
      suppressAutoSize: false,
      chartDataType,
      cellDataType: dataType.replace("link", "text"),
      rowGroup: colDef?.rowGroup ?? false,
      ...((colDef?.minWidth || colDef?.width) && {
        width: colDef?.width ?? colDef?.minWidth,
      }),
      minWidth: isIndex ? 120 : 50,
      maxWidth: isIndex ? 500 : (colDef?.maxWidth ?? null),
      type: isNumericType ? "numericColumn" : "",
      filter: determineFilterType(
        dataType,
        colDef?.headerName ?? key,
        nonNullValue,
      ),
      filterParams: {
        ...(dataType === "date" ? getDateFilterParams() : {}),
      },
      hide: considerHide
        ? transpose
          ? false
          : (colDef?.hide ?? false)
        : false,
      headerTooltip: colDef?.headerTooltip,
      ...(cellClass && { cellClass }),
      // Add filterValueGetter for columns with hoverCard renderFn to ensure filtering works correctly
      // This extracts the numeric value for filtering without affecting cell rendering
      ...(colDef?.renderFn?.includes("hoverCard") && {
        filterValueGetter: (params) => {
          const cellData = params.getValue(params.column.getColId());

          // Handle aggregated values that come as objects
          const value = cellData?.value || cellData;

          if (
            colDef?.renderFn?.includes("hoverCard") &&
            typeof cellData === "object"
          ) {
            const { cellField = "value" } =
              colDef?.renderFnParams?.hoverCard ?? {};

            return cellData?.[cellField] ?? null;
          }

          return value;
        },
      }),
      valueFormatter: (params) => {
        // Handle aggregated values that come as objects
        const value = params.value?.value || params.value;

        if (
          colDef?.renderFn?.includes("hoverCard") &&
          typeof params.value === "object"
        ) {
          const { cellField = "value" } =
            colDef?.renderFnParams?.hoverCard ?? {};

          return params?.value?.[cellField] ?? "";
        }

        if (params.colDef?.field === "Index" && transpose)
          return (
            columnDefs?.[params.value]?.headerName ??
            convertToReadableLabel(params.value || "")
          );

        if (typeof value === "number" && !isDateCol) {
          return formatNumber(value, colDef?.decimalPlaces ?? decimalPlaces);
        }
        return formatObjectValue(value) ?? "-";
      },
      cellRenderer: colDef?.sparkline
        ? "workspaceSparkline"
        : CellRendererComponent(colDef?.renderFn),
      cellRendererParams: {
        transpose,
        widgetColDefs: columnDefs,
        decimalPlacesToUse: decimalPlaces,
        ...colDef?.renderFnParams,
      },
      ...(widget?.storage?.enableAdvanced && {
        enableRowGroup: chartDataType === "category",
        enableValue: dataType === "number",
        enablePivot: chartDataType === "category" || dataType === "number",
        ...(dataType === "number" && {
          allowedAggFuncs: [
            "sum",
            "min",
            "max",
            "avg",
            "count",
            "first",
            "last",
          ],
          defaultAggFunc: "sum",
        }),
      }),
    } as ColDef;

    newColumnDefs.push(columnConfig);
  }

  const colOrderMap = new Map(
    (widget?.data?.table?.columnsDefs || []).map((col, index) => [
      col.field,
      index,
    ]),
  );

  newColumnDefs.sort((a, b) => {
    const aIndex = colOrderMap.get(a.field);
    const bIndex = colOrderMap.get(b.field);

    if (aIndex !== undefined && bIndex !== undefined) {
      return aIndex - bIndex;
    }

    if (aIndex !== undefined) return -1;
    if (bIndex !== undefined) return 1;
    return 0;
  });

  return newColumnDefs;
}

export const getCellRange = (
  params: GetContextMenuItemsParams | CellSelectionChangedEvent,
) => {
  const cellRangeParams = params?.api?.getCellRanges() ?? [];
  const specificRangeParams = cellRangeParams?.[cellRangeParams.length - 1];
  const { endRow, columns, startRow } = specificRangeParams ?? {};

  return {
    columns,
    rowStartIndex: Math.min(startRow?.rowIndex, endRow?.rowIndex),
    rowEndIndex: Math.max(startRow?.rowIndex, endRow?.rowIndex),
  };
};

export function checkCellRange(
  params: GetContextMenuItemsParams | CellSelectionChangedEvent,
) {
  const cellRange = getCellRange(params);
  const { rowStartIndex, rowEndIndex, columns = [] } = cellRange ?? {};

  const selectedColumns = columns.map(
    (col) => col.getColDef()?.showRowGroup || col.getColId(),
  );
  const filterFn = (key: string, value: any) =>
    selectedColumns.includes(key) && typeof value === "number";

  const isServerSide =
    params?.api?.getGridOption("rowModelType") === "serverSide";
  const nodeFunc = isServerSide
    ? "forEachNode"
    : "forEachNodeAfterFilterAndSort";

  const selectedRowNodes = [] as Record<string, any>[];

  params.api[nodeFunc]((node) => {
    getSelectedRangeData(node, {
      rowStartIndex,
      rowEndIndex,
      selectedRowNodes,
      filterFn,
      isServerSide,
      isPivotMode: params.api.isPivotMode(),
    });
  });

  const totalSeries = selectedRowNodes.reduce(
    (acc, row) => Math.max(acc, Object.keys(row).length),
    0,
  );

  const totalSelectedCells = (rowEndIndex - rowStartIndex + 1) * columns.length;

  return { totalSeries, cellRange, totalSelectedCells };
}

export const getChartContextMenuItems = (
  params: GetContextMenuItemsParams,
  onChartCreation = () => {},
) => {
  const chartTypes = [
    { name: "Bar", subTypes: ["groupedColumn", "stackedColumn"], minSeries: 1 },
    {
      name: "Horizontal Bar",
      subTypes: ["groupedBar", "stackedBar"],
      minSeries: 1,
    },
    { name: "Line", subTypes: ["line"], minSeries: 1 },
    { name: "Scatter", subTypes: ["scatter"], minSeries: 2 },
    { name: "Bubble", subTypes: ["bubble"], minSeries: 1 },
    { name: "Pie", subTypes: ["pie"], minSeries: 1 },
    { name: "Doughnut", subTypes: ["doughnut"], minSeries: 1 },
    { name: "Area", subTypes: ["stackedArea"], minSeries: 1 },
    { name: "Histogram", subTypes: ["histogram"], minSeries: 1 },
    { name: "Column Line Combo", subTypes: ["columnLineCombo"], minSeries: 1 },
  ] as { name: string; subTypes: ChartType[]; minSeries: number }[];

  const rename = (subType: string) => {
    const listofname = [
      "groupedColumn",
      "stackedColumn",
      "groupedBar",
      "stackedBar",
    ];
    if (listofname.includes(subType)) {
      //remove Column or Bar from word and capitalize first letter
      return subType
        .split(/(?=[A-Z])/)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
        .replace(/Column|Bar/g, "");
    }
    return subType
      .split(/(?=[A-Z])/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  const { totalSeries, cellRange, totalSelectedCells } = checkCellRange(params);
  const cellLimitExceeded = totalSelectedCells > chartCellLimit;

  const menuItems = [
    "separator",
    {
      name: "Chart",
      icon: `<svg class="w-3.5 h-3.5 mr-2"><use href="/assets/icons/sprite.svg#chart-icon"></use></svg>`,
      disabled: cellLimitExceeded,
      tooltip: cellLimitExceeded
        ? `Too many cells selected (${totalSelectedCells}). Maximum ${chartCellLimit} cells allowed.`
        : "",
      subMenu: chartTypes.map((chartType) => {
        if (chartType.subTypes.length > 1) {
          return {
            name: chartType.name,
            disabled: totalSeries < chartType.minSeries,
            tooltip:
              totalSeries < chartType.minSeries
                ? `Minimum ${chartType.minSeries} numeric columns required.`
                : "",
            subMenu: chartType.subTypes.map((subType) => {
              return {
                name: rename(subType),
                action: () => {
                  const chartRef = params?.api?.createRangeChart({
                    cellRange,
                    chartType: subType,
                    suppressChartRanges: true,
                    unlinkChart: true,
                  });
                  if (onChartCreation) onChartCreation();
                  chartRef?.destroyChart();
                },
              };
            }),
          };
        }
        return {
          name: chartType.name,
          disabled: totalSeries < chartType.minSeries,
          tooltip:
            totalSeries < chartType.minSeries
              ? `Minimum ${chartType.minSeries} numeric columns required.`
              : "",
          action: () => {
            const chartRef = params?.api?.createRangeChart({
              cellRange,
              chartType: chartType.subTypes[0],
              suppressChartRanges: true,
              unlinkChart: true,
            });
            if (onChartCreation) onChartCreation();
            chartRef?.destroyChart();
          },
        };
      }),
    },
  ] as (string | MenuItemDef)[];

  return menuItems;
};

type GetContextMenuItemsProps = {
  enableChart?: boolean;
  onChartCreation?: () => void;
  widgetId?: string;
};

export const getContextMenuItems = (
  params: GetContextMenuItemsParams,
  props?: GetContextMenuItemsProps,
): (DefaultMenuItem | MenuItemDef)[] => {
  const {
    widgetId = null,
    enableChart = true,
    onChartCreation = () => {},
  } = props ?? {};

  const menuItems = [
    "autoSizeAll",
    "expandAll",
    "contractAll",
    "separator",
    "copy",
    "copyWithHeaders",
    ...(enableChart ? getChartContextMenuItems(params, onChartCreation) : []),
    "separator",
    "export",
    ...(widgetId && isCopilotAvailable()
      ? ["separator", getAddToCopilotMenuItem(params, widgetId)]
      : []),
  ] as (DefaultMenuItem | MenuItemDef)[];

  return menuItems;
};

const dispatchCopilotCommand = (
  command: string | ((prev: string) => string),
) => {
  return window.dispatchEvent(
    new CustomEvent("copilotCommand", {
      detail: { command },
    }),
  );
};

export function getAddToCopilotMenuItem(
  params: GetContextMenuItemsParams,
  _widgetId: string,
) {
  const menuItem = {
    name: "Add context to Copilot",
    icon: `<svg class="w-3.5 h-3.5 mr-2"><use href="/assets/icons/sprite.svg#message-text-square-02"></use></svg>`,
    action: () => {
      const cellRange = getCellRange(params);
      const selectedData = [];

      for (const i of Array.from(
        {
          length: Math.max(
            0,
            cellRange.rowEndIndex - cellRange.rowStartIndex + 1,
          ),
        },
        (_, index) => cellRange.rowStartIndex + index,
      )) {
        const rowData = params.api.getDisplayedRowAtIndex(i).data;
        const row = {};
        cellRange.columns.forEach((col) => {
          row[col.getColId()] = rowData[col.getColId()];
        });
        selectedData.push(row);
      }

      // Format the data as a readable table for the copilot
      const formattedData = JSON.stringify(selectedData, null, 2);

      // Paste the content directly into the copilot text area
      dispatchCopilotCommand((prev: string) => {
        const newContent = prev ? `${prev}\n\n${formattedData}` : formattedData;
        return newContent;
      });

      // Expand copilot if hidden
      document.getElementById("expand-copilot-btn")?.click();
      document.getElementById("expand-copilot-mobile-btn")?.click();
    },
  };

  return menuItem;
}

export function onPivotModeChanged(
  event: AgGridEvents,
  updateWidget: WidgetContextType["updateWidget"],
) {
  const isPivotMode = event.api.isPivotMode();
  const openedToolPanel = event.api.getOpenedToolPanel();
  queueMicrotask(() => {
    updateWidget((prev) => ({
      ...prev,
      storage: {
        ...prev.storage,
        isPivotMode,
        openedToolPanel,
      },
    }));
  });
}
