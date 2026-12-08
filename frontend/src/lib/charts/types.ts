export const chartTypes = [
  ["groupedColumn", "Grouped Column"],
  ["stackedColumn", "Stacked Column"],
  ["normalizedColumn", "100% Stacked Column"],
  ["groupedBar", "Grouped Bar"],
  ["stackedBar", "Stacked Bar"],
  ["normalizedBar", "100% Stacked Bar"],
  ["line", "Line"],
  ["stackedLine", "Stacked Line"],
  ["normalizedLine", "100% Stacked Line"],
  ["area", "Area"],
  ["stackedArea", "Stacked Area"],
  ["normalizedArea", "100% Stacked Area"],
  ["pie", "Pie"],
  ["donut", "Doughnut"],
  ["scatter", "Scatter"],
  ["bubble", "Bubble"],
  ["histogram", "Histogram"],
  ["radarLine", "Radar Line"],
  ["radarArea", "Radar Area"],
  ["radialColumn", "Radial Column"],
  ["radialBar", "Radial Bar"],
  ["nightingale", "Nightingale"],
  ["rangeBar", "Range Bar"],
  ["rangeArea", "Range Area"],
  ["boxPlot", "Box Plot"],
  ["waterfall", "Waterfall"],
  ["treemap", "Treemap"],
  ["sunburst", "Sunburst"],
  ["heatmap", "Heatmap"],
  ["funnel", "Funnel"],
  ["coneFunnel", "Cone Funnel"],
  ["pyramid", "Pyramid"],
  ["columnLineCombo", "Column Line Combo"],
  ["areaColumnCombo", "Area Column Combo"],
  ["customCombo", "Custom Combination"],
] as const;
export type ChartType = (typeof chartTypes)[number][0];
export type ChartTypeExCombo = Exclude<
  ChartType,
  "columnLineCombo" | "areaColumnCombo" | "customCombo"
>;
export type ChartThemeOverrides = Record<string, any>;
export type ChartRow = Record<string, unknown>;
export type Aggregation =
  | "none"
  | "sum"
  | "avg"
  | "min"
  | "max"
  | "count"
  | "median"
  | "first"
  | "last";
export type ChartColumn = {
  field?: string;
  colId?: string;
  headerName?: string;
  label?: string;
  type?: unknown;
  cellDataType?: string | false;
  chartDataType?: "category" | "series" | "time" | "excluded";
  hide?: boolean;
  [key: string]: unknown;
};
export type CellRange = {
  startRow?: number | { rowIndex: number };
  endRow?: number | { rowIndex: number };
  rowStartIndex?: number;
  rowEndIndex?: number;
  columns: (string | { getColId: () => string })[];
};
export type ChartFont = {
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight?: string | number;
  fontStyle?: "normal" | "italic";
};
export type ChartAxis = {
  type: "category" | "number" | "time";
  groupedCategory?: boolean;
  enabled: boolean;
  position: "left" | "right" | "top" | "bottom";
  title: string;
  titleEnabled: boolean;
  min?: number;
  max?: number;
  reverse: boolean;
  grid: boolean;
  line: boolean;
  ticks: boolean;
  rotation: number;
  labelSpacing: number;
  labelMinSpacing?: number;
  labelAvoidCollisions?: boolean;
  format?: string;
  font: ChartFont;
  titleFont: ChartFont;
  gridColor?: string;
  lineColor?: string;
  tickSize: number;
  crosshair: boolean;
  lineWidth?: number;
  gridWidth?: number;
  gridDashLength?: number;
  tickColor?: string;
  tickWidth?: number;
  autoRotate?: boolean;
  rotationExplicit?: boolean;
  titleSpacing?: number;
  controlType?: string;
};
export type SeriesOptions = {
  type?: string;
  fill?: string;
  stroke?: string;
  fillOpacity: number;
  strokeOpacity: number;
  strokeWidth: number;
  lineDash: string;
  markers: boolean;
  markersExplicit?: boolean;
  markerShape: string;
  markerSize: number;
  markerMaxSize: number;
  markerStrokeWidth: number;
  labels: boolean;
  labelFont: ChartFont;
  labelPlacement: string;
  tooltip: boolean;
  visible: boolean;
  secondaryAxis: boolean;
  shadow: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowX: number;
  shadowY: number;
  capRatio: number;
  whiskerWidth: number;
  innerRadius: number;
  calloutLabels: boolean;
  sectorLabels: boolean;
  sectorPosition: number;
  calloutLength: number;
  calloutOffset: number;
  sectorSpacing: number;
  stageLabels: boolean;
  stageFont?: ChartFont;
  dropoffOpacity?: number;
  dropoff: boolean;
  cornerRadius: number;
  lineTension: number;
  reverse?: boolean;
  calloutFont?: ChartFont;
  sectorFont?: ChartFont;
  calloutStrokeWidth?: number;
  calloutStrokeColor?: string;
  lineDashLength?: number;
  lineDashOffset?: number;
  whiskerColor?: string;
  whiskerOpacity?: number;
  whiskerDashLength?: number;
  whiskerDashOffset?: number;
  connectorColor?: string;
  connectorWidth?: number;
  connectorOpacity?: number;
  connectorDashLength?: number;
  dropoffStrokeWidth?: number;
  dropoffStrokeOpacity?: number;
  dropoffDashLength?: number;
  labelPadding?: number;
  groupPadding?: number;
  groupSpacing?: number;
  tilePadding?: number;
  tileSpacing?: number;
  items?: Record<string, Partial<SeriesOptions>>;
};
export type ChartThemeName = string;
export type ChartTheme = {
  baseTheme?: ChartThemeName;
  palette?: { fills?: string[]; strokes?: string[] };
  params?: Record<string, unknown>;
  backgroundImage?: {
    enabled?: boolean;
    url: string;
    width?: number;
    height?: number;
    left?: number;
    right?: number;
    top?: number;
    bottom?: number;
    opacity?: number;
  };
  overrides?: Record<string, any>;
};
export type ChartOptions = {
  title: { enabled: boolean; text: string; font: ChartFont; spacing: number };
  subtitle: {
    enabled: boolean;
    text: string;
    font: ChartFont;
    spacing: number;
  };
  padding: { top: number; right: number; bottom: number; left: number };
  background: string;
  backgroundVisible: boolean;
  legend: {
    enabled: boolean;
    enabledExplicit?: boolean;
    position: "top" | "bottom" | "left" | "right";
    font: ChartFont;
    spacing: number;
    itemPaddingX: number;
    itemPaddingY: number;
    markerSize: number;
    markerStrokeWidth?: number;
    markerPadding: number;
    maxHeight: number;
  };
  axes: { x: ChartAxis; y: ChartAxis };
  series: Record<string, SeriesOptions>;
  seriesDefaults?: Record<string, Partial<SeriesOptions>>;
  palette: string[];
  strokes: string[];
  direction: "vertical" | "horizontal";
  grouping: "grouped" | "stacked" | "normalized";
  tooltip: boolean;
  tooltipMode: "single" | "shared" | "compact";
  histogramBins: number;
  navigator: {
    enabled: boolean;
    miniChart: boolean;
    height: number;
    min: number;
    max: number;
  };
  zoom: {
    enabled: boolean;
    selecting?: boolean;
    scrolling?: boolean;
    step: number;
    minVisibleItems: number;
    rangeX?: [number | string, number | string];
    rangeY?: [number | string, number | string];
  };
  animation: { enabled: boolean; duration: number; durationCustom?: boolean };
  crosshair?: { label: boolean; snap: boolean; color: string };
  polarInnerRadius: number;
  polarShape: "circle" | "polygon";
  polarOrientation: "fixed" | "parallel" | "perpendicular";
  polarTitle?: {
    enabled: boolean;
    text: string;
    font: ChartFont;
    spacing: number;
  };
  polarAxis?: {
    font?: ChartFont;
    lineColor?: string;
    lineWidth?: number;
    groupPadding?: number;
    seriesPadding?: number;
  };
  gradientLegend: {
    enabled: boolean;
    position: "top" | "bottom" | "left" | "right";
    reverse: boolean;
    thickness: number;
    length: number;
    spacing: number;
    font: ChartFont;
  };
  backgroundImage?: ChartTheme["backgroundImage"];
  themeParams: Record<string, unknown>;
  showToolbar: boolean;
  hiddenItems: string[];
  distinctBars?: boolean;
};
export type ChartModel = {
  pivotChart?: boolean;
  seriesContext?: string;
  profile?: "workspace" | "stock";
  controlValues?: Record<string, unknown>;
  chartId?: string;
  chartType: ChartType;
  chartThemeName?: string;
  chartOptions?: Record<string, any>;
  options?: Partial<ChartOptions>;
  category?: string;
  categoryExplicit?: boolean;
  categories?: string[];
  series?: string[];
  seriesExplicit?: boolean;
  cellRange?: CellRange;
  aggFunc?: Aggregation;
  switchCategorySeries?: boolean;
  paired?: boolean;
  unlinkChart?: boolean;
  seriesChartTypes?: {
    colId: string;
    chartType: string;
    secondaryAxis?: boolean;
  }[];
  savedCustomSeriesChartTypes?: {
    colId: string;
    chartType: string;
    secondaryAxis?: boolean;
  }[];
  seriesGroupType?: "grouped" | "stacked" | "normalized";
  snapshot?: ChartRow[];
  rawSnapshot?: ChartRow[];
  [key: string]: unknown;
};
export type ChartProjection = {
  pivotChart?: boolean;
  seriesContext?: string;
  prepared?: boolean;
  data: ChartRow[];
  category: string;
  series: string[];
  columns: ChartColumn[];
  categories?: string[];
  groupedCategory?: boolean;
};
export type ChartInput = {
  data: ChartRow[];
  rawData?: ChartRow[];
  columns?: ChartColumn[];
  model?: Partial<ChartModel>;
  theme?: "dark" | "light" | ChartTheme;
  uiTheme?: import("../table/theme").TableTheme;
  uiThemeSource?: HTMLElement;
  themes?: Record<string, ChartTheme>;
  themeNames?: string[];
  onModelChange?: (model: ChartModel) => void;
  onReady?: (ref: ChartRef) => void;
  onDatumClick?: (row: ChartRow, field: string) => void;
  className?: string;
  settingsOpen?: boolean;
  presentation?: "integrated" | "standalone" | "artifact" | "preview";
};
export type ChartRenderOptions = {
  tooltip?: {
    enabled?: boolean;
    mode?: "single" | "shared" | "compact";
    [key: string]: unknown;
  };
  data?: ChartRow[];
  series?: Record<string, any>[];
  axes?: Record<string, any>[];
  theme?: ChartTheme;
  legend?: Record<string, any>;
  padding?: { top?: number; right?: number; bottom?: number; left?: number };
  background?: {
    visible?: boolean;
    fill?: string;
    image?: Record<string, any>;
  };
  title?: Record<string, any>;
  subtitle?: Record<string, any>;
  [key: string]: unknown;
};
export interface ChartRef {
  chartId: string;
  chartElement: HTMLElement;
  ready: Promise<void>;
  update(
    options: Partial<ChartModel> & {
      chartThemeOverrides?: Record<string, any>;
      chartThemeName?: string;
    },
  ): void;
  setData(
    data: ChartRow[],
    columns?: ChartColumn[],
    projection?: Omit<ChartProjection, "data">,
  ): void;
  getModel(): ChartModel;
  getData(): ChartRow[];
  openSettings(open?: boolean): void;
  export(format: "png" | "svg", name?: string): Promise<void>;
  destroyChart(): void;
}
export type TableChartOptions = Partial<ChartModel> & {
  chartType?: ChartType;
  chartContainer?: HTMLElement;
  chartThemeOverrides?: Record<string, any>;
  suppressChartRanges?: boolean;
  onModelChange?: (model: ChartModel) => void;
};
export type ChartDataSource = {
  forEachNodeAfterFilterAndSort?: (
    callback: (node: {
      displayed?: boolean;
      group?: boolean;
      rowIndex: number | null;
      data?: ChartRow;
    }) => void,
  ) => void;
  getColumnDefs?: () => ChartColumn[];
  getData?: (options?: {
    raw?: boolean;
    filtered?: boolean;
  }) => Promise<ChartRow[]>;
  grid?: { el: HTMLElement };
  getGridOption?: (key: string) => any;
  getChartProjection: (
    range?: CellRange,
    model?: Partial<ChartModel>,
  ) => Promise<ChartProjection>;
  getSelectionSnapshot?: () => Promise<{
    rows: ChartRow[];
    rawRows?: ChartRow[];
    columns: ChartColumn[];
    ranges?: CellRange[];
  }>;
  subscribe?: (listener: (event?: any) => void) => () => void;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
};
