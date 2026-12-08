import type { ChartType } from "../types";
import {
  chartBackgroundFields,
  chartPaddingFields,
  chartTitleFields,
  legendFields,
  subtitleFields,
} from "./chart-fields";
import { pieGroups } from "./groups";
import {
  calloutLabelsFields,
  calloutLinesFields,
  sectorLabelsFields,
  sectorStrokeFields,
} from "./sector-fields";
import { shadowFields, singleTooltipFields } from "./series-fields";
import type { ChartControlSchema } from "./types";

export const sectorSchemas = {
  pie: {
    groups: pieGroups,
    fields: [
      ...chartPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...legendFields,
      ...singleTooltipFields,
      ...sectorStrokeFields,
      ...calloutLabelsFields,
      ...calloutLinesFields,
      ...sectorLabelsFields,
      ...shadowFields,
    ],
  },
  donut: {
    groups: pieGroups,
    fields: [
      ...chartPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...legendFields,
      ...singleTooltipFields,
      ...sectorStrokeFields,
      ...calloutLabelsFields,
      ...calloutLinesFields,
      ...sectorLabelsFields,
      ...shadowFields,
    ],
  },
} satisfies Partial<Record<ChartType, ChartControlSchema>>;
