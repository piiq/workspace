import { chartControlColors } from "../theme-colors";
import type { ChartControlSpec } from "./types";

export const funnelDropOffFields: ChartControlSpec[] = [
  {
    label: "Drop-Off",
    path: ["Series", "Drop-Off"],
    type: "checkbox",
    value: true,
  },
  {
    label: "Stroke Width",
    max: "10",
    min: "0",
    path: ["Series", "Drop-Off"],
    step: "1",
    type: "range",
    value: "0",
  },
  {
    label: "Line Dash",
    max: "30",
    min: "0",
    path: ["Series", "Drop-Off"],
    step: "1",
    type: "range",
    value: "0",
  },
  {
    label: "Line Opacity",
    max: "1",
    min: "0",
    path: ["Series", "Drop-Off"],
    step: "0.05",
    type: "range",
    value: "1",
  },
  {
    label: "Fill Opacity",
    max: "1",
    min: "0",
    path: ["Series", "Drop-Off"],
    step: "0.05",
    type: "range",
    value: "0.2",
  },
];
export const funnelStageLabelsFields: ChartControlSpec[] = [
  {
    label: "Stage Labels",
    path: ["Series", "Stage Labels"],
    type: "checkbox",
    value: true,
  },
  {
    label: "Font",
    path: ["Series", "Stage Labels"],
    type: "combobox",
    value: "Arial, sans-serif",
  },
  {
    label: "Weight",
    path: ["Series", "Stage Labels"],
    type: "combobox",
    value: "Normal",
  },
  {
    label: "Size",
    path: ["Series", "Stage Labels"],
    type: "combobox",
    value: "undefined",
  },
  {
    label: "Color",
    path: ["Series", "Stage Labels"],
    type: "color",
    value: chartControlColors.funnelStageLabel,
  },
];
export const pyramidStageLabelsFields: ChartControlSpec[] = [
  {
    label: "Stage Labels",
    path: ["Series", "Stage Labels"],
    type: "checkbox",
    value: true,
  },
  {
    label: "Font",
    path: ["Series", "Stage Labels"],
    type: "combobox",
    value: "Verdana, sans-serif",
  },
  {
    label: "Weight",
    path: ["Series", "Stage Labels"],
    type: "combobox",
    value: "Predefined",
  },
  {
    label: "Size",
    path: ["Series", "Stage Labels"],
    type: "combobox",
    value: "12",
  },
  {
    label: "Color",
    path: ["Series", "Stage Labels"],
    type: "color",
    value: chartControlColors.text,
  },
];
