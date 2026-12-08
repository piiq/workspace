import type { ChartControlSpec } from "./types";

export const treemapGroupsFields: ChartControlSpec[] = [
  {
    label: "Padding",
    max: "10",
    min: "0",
    path: ["Series", "Group"],
    step: "1",
    type: "range",
    value: "4",
  },
  {
    label: "Spacing",
    max: "10",
    min: "0",
    path: ["Series", "Group"],
    step: "1",
    type: "range",
    value: "2",
  },
];
export const treemapTilesFields: ChartControlSpec[] = [
  {
    label: "Padding",
    max: "10",
    min: "0",
    path: ["Series", "Tile"],
    step: "1",
    type: "range",
    value: "3",
  },
  {
    label: "Spacing",
    max: "10",
    min: "0",
    path: ["Series", "Tile"],
    step: "1",
    type: "range",
    value: "1",
  },
];
