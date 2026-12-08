import { chartControlColors, seriesColors } from "../theme-colors";
import type { ChartControlSpec } from "./types";

export const multiTooltipFields: ChartControlSpec[] = [
  {
    label: "Tooltips",
    path: ["Series", "Tooltips"],
    type: "checkbox",
    value: true,
  },
  {
    label: "Tooltip Mode",
    path: ["Series", "Tooltips"],
    type: "combobox",
    value: "Multiple",
  },
];
export const barStrokeFields: ChartControlSpec[] = [
  {
    label: "Stroke Width",
    max: "10",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "0",
  },
  {
    label: "Line Dash",
    max: "30",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "0",
  },
  {
    label: "Line Opacity",
    max: "1",
    min: "0",
    path: ["Series"],
    step: "0.05",
    type: "range",
    value: "1",
  },
  {
    label: "Fill Opacity",
    max: "1",
    min: "0",
    path: ["Series"],
    step: "0.05",
    type: "range",
    value: "1",
  },
];
export const labelsFields: ChartControlSpec[] = [
  {
    label: "Labels",
    path: ["Series", "Labels"],
    type: "checkbox",
    value: false,
  },
  {
    label: "Font",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Verdana, sans-serif",
  },
  {
    label: "Weight",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Predefined",
  },
  { label: "Size", path: ["Series", "Labels"], type: "combobox", value: "12" },
  {
    label: "Color",
    path: ["Series", "Labels"],
    type: "color",
    value: chartControlColors.text,
  },
];
export const shadowFields: ChartControlSpec[] = [
  {
    label: "Shadow",
    path: ["Series", "Shadow"],
    type: "checkbox",
    value: false,
  },
  {
    label: "Color",
    path: ["Series", "Shadow"],
    type: "color",
    value: seriesColors.shadow,
  },
  {
    label: "Blur",
    max: "20",
    min: "0",
    path: ["Series", "Shadow"],
    step: "1",
    type: "range",
    value: "5",
  },
  {
    label: "X Offset",
    max: "10",
    min: "-10",
    path: ["Series", "Shadow"],
    step: "1",
    type: "range",
    value: "3",
  },
  {
    label: "Y Offset",
    max: "10",
    min: "-10",
    path: ["Series", "Shadow"],
    step: "1",
    type: "range",
    value: "3",
  },
];
export const lineStrokeFields: ChartControlSpec[] = [
  {
    label: "Line Width",
    max: "10",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "2",
  },
  {
    label: "Line Dash",
    max: "30",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "0",
  },
  {
    label: "Line Opacity",
    max: "1",
    min: "0",
    path: ["Series"],
    step: "0.05",
    type: "range",
    value: "1",
  },
];
export const lineMarkersFields: ChartControlSpec[] = [
  {
    label: "Markers",
    path: ["Series", "Markers"],
    type: "checkbox",
    value: false,
  },
  {
    label: "Shape",
    path: ["Series", "Markers"],
    type: "combobox",
    value: "Circle",
  },
  {
    label: "Size",
    max: "60",
    min: "0",
    path: ["Series", "Markers"],
    step: "1",
    type: "range",
    value: "7",
  },
  {
    label: "Stroke Width",
    max: "10",
    min: "0",
    path: ["Series", "Markers"],
    step: "1",
    type: "range",
    value: "0",
  },
];
export const areaStrokeFields: ChartControlSpec[] = [
  {
    label: "Line Width",
    max: "10",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "0",
  },
  {
    label: "Line Dash",
    max: "30",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "0",
  },
  {
    label: "Line Opacity",
    max: "1",
    min: "0",
    path: ["Series"],
    step: "0.05",
    type: "range",
    value: "1",
  },
  {
    label: "Fill Opacity",
    max: "1",
    min: "0",
    path: ["Series"],
    step: "0.05",
    type: "range",
    value: "0.8",
  },
];
export const singleTooltipFields: ChartControlSpec[] = [
  {
    label: "Tooltips",
    path: ["Series", "Tooltips"],
    type: "checkbox",
    value: true,
  },
  {
    label: "Tooltip Mode",
    path: ["Series", "Tooltips"],
    type: "combobox",
    value: "Single",
  },
];
export const scatterMarkersFields: ChartControlSpec[] = [
  { label: "Shape", path: ["Series"], type: "combobox", value: "Circle" },
  {
    label: "Size",
    max: "60",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "7",
  },
  {
    label: "Stroke Width",
    max: "10",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "1",
  },
];
export const bubbleMarkersFields: ChartControlSpec[] = [
  { label: "Shape", path: ["Series"], type: "combobox", value: "Circle" },
  {
    label: "Minimum Size",
    max: "60",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "7",
  },
  {
    label: "Maximum Size",
    max: "60",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "30",
  },
  {
    label: "Stroke Width",
    max: "10",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "1",
  },
];
export const darkLabelsFields: ChartControlSpec[] = [
  {
    label: "Labels",
    path: ["Series", "Labels"],
    type: "checkbox",
    value: false,
  },
  {
    label: "Font",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Verdana, sans-serif",
  },
  {
    label: "Weight",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Predefined",
  },
  { label: "Size", path: ["Series", "Labels"], type: "combobox", value: "12" },
  {
    label: "Color",
    path: ["Series", "Labels"],
    type: "color",
    value: chartControlColors.labelOnFill,
  },
];
export const rangeLabelsFields: ChartControlSpec[] = [
  {
    label: "Labels",
    path: ["Series", "Labels"],
    type: "checkbox",
    value: false,
  },
  {
    label: "Font",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Verdana, sans-serif",
  },
  {
    label: "Weight",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Predefined",
  },
  { label: "Size", path: ["Series", "Labels"], type: "combobox", value: "12" },
  {
    label: "Color",
    path: ["Series", "Labels"],
    type: "color",
    value: chartControlColors.labelOnFill,
  },
  {
    label: "Placement",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Inside",
  },
  {
    label: "Padding",
    max: "200",
    min: "0",
    path: ["Series", "Labels"],
    step: "1",
    type: "range",
    value: "6",
  },
];
export const enabledLabelsFields: ChartControlSpec[] = [
  {
    label: "Labels",
    path: ["Series", "Labels"],
    type: "checkbox",
    value: true,
  },
  {
    label: "Font",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Verdana, sans-serif",
  },
  {
    label: "Weight",
    path: ["Series", "Labels"],
    type: "combobox",
    value: "Predefined",
  },
  { label: "Size", path: ["Series", "Labels"], type: "combobox", value: "12" },
  {
    label: "Color",
    path: ["Series", "Labels"],
    type: "color",
    value: chartControlColors.text,
  },
];
export const heatmapStrokeFields: ChartControlSpec[] = [
  {
    label: "Line Color",
    path: ["Series"],
    type: "color",
    value: chartControlColors.heatmapStroke,
  },
  {
    label: "Line Width",
    max: "10",
    min: "0",
    path: ["Series"],
    step: "1",
    type: "range",
    value: "0",
  },
  {
    label: "Line Opacity",
    max: "1",
    min: "0",
    path: ["Series"],
    step: "0.05",
    type: "range",
    value: "1",
  },
];
export const comboLineTypeFields: ChartControlSpec[] = [
  { label: "Series Type", path: ["Series"], type: "combobox", value: "Line" },
];
export const comboAreaTypeFields: ChartControlSpec[] = [
  { label: "Series Type", path: ["Series"], type: "combobox", value: "Area" },
];
