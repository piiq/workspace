export const chartPalette = [
  "#5090dc",
  "#ffa03a",
  "#459d55",
  "#34bfe1",
  "#e1cc00",
  "#9669cb",
  "#b5b5b5",
  "#bd5aa7",
  "#8a6224",
  "#ef5452",
];
export const chartStrokes = [
  "#74a8e6",
  "#ffbe70",
  "#6cb176",
  "#75d4ef",
  "#f6e559",
  "#aa86d8",
  "#a1a1a1",
  "#ce7ab9",
  "#997b52",
  "#ff7872",
];
export const lightChartStrokes = [
  "#2b5c95",
  "#cc6f10",
  "#1e652e",
  "#18859e",
  "#a69400",
  "#603c88",
  "#575757",
  "#7d2f6d",
  "#4f3508",
  "#a82529",
];
export const chartColors = {
  dark: {
    background: "#151518",
    text: "#fff",
    subtleText: "#7a7a7b",
    gridLine: "#515151",
    axis: "#bfbfc2",
    plotGridLine: "#515153",
    plotAxis: "#c1c1c2",
    chrome: "#252528",
    panel: "#202023",
    border: "#48484a",
    input: "#252528",
    inputBorder: "#68686a",
    toolbar: "#252528",
    toolbarBorder: "#48484a",
    tooltip: "#252528",
    popupShadow: "0 0 16px rgba(0,0,0,0.33)",
  },
  light: {
    background: "#ffffff",
    text: "#181d1f",
    subtleText: "#707374",
    gridLine: "#dddddd",
    axis: "#bfbfc2",
    plotGridLine: "#e6e6e6",
    plotAxis: "#bfbfbf",
    chrome: "#f8f8f8",
    panel: "#f8f8f8",
    border: "#b7b7b7",
    input: "#ffffff",
    inputBorder: "#68686a",
    toolbar: "#fafafb",
    toolbarBorder: "rgba(24,29,31,.15)",
    tooltip: "#fafafa",
    popupShadow: "0 0 16px rgba(0,0,0,0.15)",
  },
};

export const chartColorsForBackground = (background: string) =>
  chartColors[background === chartColors.light.background ? "light" : "dark"];

export const stockChartColors = {
  background: "#ffffff",
  text: "#181d1f",
  subtleText: "#707374",
  axis: "#b4b6b6",
  gridLine: "#e8e8e9",
  chrome: "#fafafb",
  border: "rgba(24,29,31,0.15)",
  themeBorder: "rgba(24, 29, 31, 0.15)",
  labelOnFill: "white",
  hierarchyStroke: "#ffffff",
  boxPlotBlend: "#ffffff",
  popupShadow: "0 0 16px rgba(0, 0, 0, 0.15)",
};

export const seriesColors = {
  shadow: "#00000080",
  waterfallConnector: "#a1a1a1",
  stockWaterfallConnector: "#575757",
};

export const chartInteractionColors = {
  accent: "#337dba",
  tick: "#7f8389",
  zoomFill: "rgba(255,255,255,.33)",
  zoomStroke: "rgba(0,0,0,.4)",
};

export const hierarchyColors = {
  heatmap: ["#ffa03a", "#e1cc00", "#459d55"],
  groupFills: {
    light: ["#fff", "#e0e5ea", "#c1ccd5", "#a3b4c1", "#859cad"],
    dark: ["#192834", "#253746", "#324859", "#3f596c", "#4d6a80"],
  },
  groupStrokes: {
    light: ["#fff", "#c5cbd1", "#a4b1bd", "#8498a9", "#648096"],
    dark: ["#192834", "#3b5164", "#496275", "#577287", "#668399"],
  },
};

export const funnelBlueScale = [
  "#5090dc",
  "#4882c6",
  "#4073b0",
  "#38659a",
  "#305684",
  "#28486e",
  "#203a58",
  "#182b42",
];

export const galleryGradientEndpoints = {
  start: [80, 144, 220],
  end: [255, 160, 58],
};

export const chartControlColors = {
  background: "#151518",
  text: "#FFFFFF",
  subtitle: "#7A7A7B",
  axis: "#C1C1C2",
  gridLine: "#515153",
  labelOnFill: "#151518",
  heatmapStroke: "#151518",
  whisker: "#74A8E6",
  waterfallConnector: "#A1A1A1",
  funnelStageLabel: "#575757",
};
