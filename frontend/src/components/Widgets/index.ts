import { lazy } from "react";
import { registerBuiltinRenderers } from "~/lib/plugins/api";
import { builtinWidgets } from "~/lib/plugins/builtinWidgets";
import { widgetRegistry } from "~/lib/plugins/registry";

const ChartWidgetFC = lazy(() => import("./ChartWidget"));
const StreamingTableFC = lazy(() => import("../General/Table/StreamingTable"));
const MarkdownFC = lazy(() => import("./custom/Markdown"));
const ChartFromTableFC = lazy(() => import("../General/Table/ChartFromTable"));
const FileTableFC = lazy(() => import("../General/Table/FileTable"));
const SQLTableFC = lazy(() => import("../General/Table/SQLTable"));
const DataTableFC = lazy(() => import("../General/Table/DataTable"));
const ServerSideTableFC = lazy(() => import("./ServerSideTable"));
const AdvancedServerSideTableFC = lazy(() =>
  import("./ServerSideTable").then((module) => ({
    default: module.AdvancedServerSideTable,
  })),
);
const ChartFC = lazy(() => import("./Chart"));
const ChartVegaLiteFC = lazy(() => import("./charting/ChartVegaLite"));

const MetricWidgetFC = lazy(() => import("./Metric"));
const FileViewerWidgetFC = lazy(() => import("./FileView"));
const OmniWidgetFC = lazy(() => import("./OmniWidget"));
const ClockWidgetFC = lazy(() => import("./Clock"));
const CopilotTableFC = lazy(() => import("./AI/CopilotTable"));
const CustomNewsFC = lazy(() => import("./custom/News"));
const IframeFC = lazy(() => import("./Iframe"));
const YouTubeFC = lazy(() => import("./YouTube"));
const MarkdownEditorFC = lazy(() => import("./Misc/Editing/MarkdownEditor"));
const RSSViewerFC = lazy(() => import("./RssViewer"));
const XMLViewerFC = lazy(() => import("./XmlViewer"));
const NavigationBarFC = lazy(() => import("./ui/NavigationBar"));
const PdfViewerFC = lazy(() => import("./PdfViewer"));
const ImageViewerFC = lazy(() => import("./ImageViewer"));
const HtmlViewerFC = lazy(() => import("./custom/HtmlViewer"));
const MultiFileViewerFC = lazy(() => import("./MultiFileViewer"));

export const TableComponents = {
  ssrm_table: "ServerSideTable",
  ssrm_advanced: "AdvancedServerSideTable",
  ag_grid_file: "FileTable",
  ag_grid_sql: "SQLTable",
  ag_grid_table: "DataTable",
  xml_viewer: "XMLViewer",
  copilot_table: "CopilotTable",
  live_grid: "StreamingTable",
  omni: "OmniWidget",
} as const;

export const NonTableComponents = {
  chart: "Chart",
  "chart-vegalite": "ChartVegaLite",
  clock: "ClockWidget",
  metric: "MetricWidget",
  file_viewer: "FileViewerWidget",
  iframe: "Iframe",
  youtube: "YouTube",
  rss_viewer: "RSSViewer",
  rich_note: "MarkdownEditor",
  markdown: "Markdown",
  pdf: "PdfViewer",
  html: "HtmlViewer",
  navigation_bar: "NavigationBar",
  ag_chart_from_table: "ChartFromTable",
  ag_chart: "ChartWidget",
  multi_file_viewer: "MultiFileViewer",
  newsfeed: "CustomNews",
} as const;

export const Widgets = {
  ServerSideTable: ServerSideTableFC,
  AdvancedServerSideTable: AdvancedServerSideTableFC,
  ChartWidget: ChartWidgetFC,
  StreamingTable: StreamingTableFC,
  Markdown: MarkdownFC,
  ChartFromTable: ChartFromTableFC,
  FileTable: FileTableFC,
  SQLTable: SQLTableFC,
  DataTable: DataTableFC,
  Chart: ChartFC,
  ChartVegaLite: ChartVegaLiteFC,
  MetricWidget: MetricWidgetFC,
  FileViewerWidget: FileViewerWidgetFC,
  OmniWidget: OmniWidgetFC,
  ClockWidget: ClockWidgetFC,
  CopilotTable: CopilotTableFC,
  CustomNews: CustomNewsFC,
  Iframe: IframeFC,
  YouTube: YouTubeFC,
  MarkdownEditor: MarkdownEditorFC,
  RSSViewer: RSSViewerFC,
  XMLViewer: XMLViewerFC,
  NavigationBar: NavigationBarFC,
  PdfViewer: PdfViewerFC,
  ImageViewer: ImageViewerFC,
  HtmlViewer: HtmlViewerFC,
  MultiFileViewer: MultiFileViewerFC,
} as const;

export default Widgets;

export type WidgetComponentName = keyof typeof Widgets;
export type WidgetComponent<T extends WidgetComponentName> = (typeof Widgets)[T];

export const WidgetComponentMap = {
  ...TableComponents,
  ...NonTableComponents,
};

registerBuiltinRenderers(
  Object.entries(WidgetComponentMap).map(([id, componentName]) => ({
    id,
    title:
      builtinWidgets[id]?.name ?? componentName.replace(/([a-z])([A-Z])/g, "$1 $2"),
    description: builtinWidgets[id]?.description,
    widget: builtinWidgets[id],
    Component: Widgets[componentName],
    kind: id in TableComponents ? "table" : "content",
    wrapper: id in TableComponents ? "table" : undefined,
  })),
);

export type WidgetId = string;

export type WidgetComponentMapT = {
  [key in WidgetId]: WidgetComponentName;
};

export const getWidgetComponent = (widgetId: string) => {
  const state = widgetRegistry.getRendererState(widgetId);
  if (state.status === "pending") throw state.ready;
  return state.status === "ready" ? state.renderer.Component : undefined;
};

export const isTableWidget = (widgetId: string): boolean => {
  const state = widgetRegistry.getRendererState(widgetId);
  return state.status === "ready" && state.renderer.wrapper === "table";
};
