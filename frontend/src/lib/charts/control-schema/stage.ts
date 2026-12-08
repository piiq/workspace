import type { ChartType } from "../types";
import {
  chartBackgroundFields,
  chartPaddingFields,
  chartTitleFields,
  horizontalTitleFields,
  subtitleFields,
  verticalTitleFields,
} from "./chart-fields";
import { coneFunnelGroups, funnelGroups, pyramidGroups } from "./groups";
import {
  barStrokeFields,
  darkLabelsFields,
  labelsFields,
  shadowFields,
  singleTooltipFields,
} from "./series-fields";
import {
  funnelDropOffFields,
  funnelStageLabelsFields,
  pyramidStageLabelsFields,
} from "./stage-fields";
import type { ChartControlSchema } from "./types";

export const stageSchemas = {
  funnel: {
    groups: funnelGroups,
    fields: [
      ...chartPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...horizontalTitleFields,
      ...verticalTitleFields,
      ...singleTooltipFields,
      ...barStrokeFields,
      ...darkLabelsFields,
      ...funnelDropOffFields,
      ...funnelStageLabelsFields,
      ...shadowFields,
    ],
  },
  coneFunnel: {
    groups: coneFunnelGroups,
    fields: [
      ...chartPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...horizontalTitleFields,
      ...verticalTitleFields,
      ...singleTooltipFields,
      ...barStrokeFields,
      ...labelsFields,
      ...funnelStageLabelsFields,
    ],
  },
  pyramid: {
    groups: pyramidGroups,
    fields: [
      ...chartPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...singleTooltipFields,
      ...barStrokeFields,
      ...darkLabelsFields,
      ...pyramidStageLabelsFields,
      ...shadowFields,
    ],
  },
} satisfies Partial<Record<ChartType, ChartControlSchema>>;
