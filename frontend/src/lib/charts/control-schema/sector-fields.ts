import { chartControlColors } from "../theme-colors";
import type { ChartControlSpec } from "./types";

export const sectorStrokeFields: ChartControlSpec[] = [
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
export const calloutLabelsFields: ChartControlSpec[] = [
  {
    label: "Callout Labels",
    path: ["Series", "Callout Labels"],
    type: "checkbox",
    value: true,
  },
  {
    label: "Font",
    path: ["Series", "Callout Labels"],
    type: "combobox",
    value: "Verdana, sans-serif",
  },
  {
    label: "Weight",
    path: ["Series", "Callout Labels"],
    type: "combobox",
    value: "Predefined",
  },
  {
    label: "Size",
    path: ["Series", "Callout Labels"],
    type: "combobox",
    value: "12",
  },
  {
    label: "Color",
    path: ["Series", "Callout Labels"],
    type: "color",
    value: chartControlColors.text,
  },
];
export const calloutLinesFields: ChartControlSpec[] = [
  {
    label: "Length",
    max: "40",
    min: "0",
    path: ["Series", "Callout Labels", "Callout"],
    step: "1",
    type: "range",
    value: "10",
  },
  {
    label: "Stroke Width",
    max: "10",
    min: "0",
    path: ["Series", "Callout Labels", "Callout"],
    step: "1",
    type: "range",
    value: "2",
  },
  {
    label: "Offset",
    max: "30",
    min: "0",
    path: ["Series", "Callout Labels", "Callout"],
    step: "1",
    type: "range",
    value: "3",
  },
];
export const sectorLabelsFields: ChartControlSpec[] = [
  {
    label: "Sector Labels",
    path: ["Series", "Sector Labels"],
    type: "checkbox",
    value: true,
  },
  {
    label: "Font",
    path: ["Series", "Sector Labels"],
    type: "combobox",
    value: "Verdana, sans-serif",
  },
  {
    label: "Weight",
    path: ["Series", "Sector Labels"],
    type: "combobox",
    value: "Predefined",
  },
  {
    label: "Size",
    path: ["Series", "Sector Labels"],
    type: "combobox",
    value: "12",
  },
  {
    label: "Color",
    path: ["Series", "Sector Labels"],
    type: "color",
    value: chartControlColors.labelOnFill,
  },
  {
    label: "Position Ratio",
    max: "1",
    min: "0",
    path: ["Series", "Sector Labels"],
    step: "0.05",
    type: "range",
    value: "0.5",
  },
];
