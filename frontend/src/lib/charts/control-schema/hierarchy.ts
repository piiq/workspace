import type { ChartType } from "../types";
import {
  heatmapHorizontalAxisFields,
  heatmapVerticalAxisFields,
  horizontalLabelsFields,
  horizontalTicksFields,
  verticalCategoryLabelsFields,
  verticalTicksFields,
} from "./axis-fields";
import {
  chartBackgroundFields,
  chartTitleFields,
  gradientLegendFields,
  hierarchyPaddingFields,
  horizontalTitleFields,
  subtitleFields,
  verticalTitleFields,
} from "./chart-fields";
import { heatmapGroups, sunburstGroups, treemapGroups } from "./groups";
import { treemapGroupsFields, treemapTilesFields } from "./hierarchy-fields";
import {
  enabledLabelsFields,
  heatmapStrokeFields,
  singleTooltipFields,
} from "./series-fields";
import type { ChartControlSchema } from "./types";

export const hierarchySchemas = {
  treemap: {
    groups: treemapGroups,
    fields: [
      ...hierarchyPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...gradientLegendFields,
      ...singleTooltipFields,
      ...treemapGroupsFields,
      ...treemapTilesFields,
    ],
  },
  sunburst: {
    groups: sunburstGroups,
    fields: [
      ...hierarchyPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...gradientLegendFields,
      ...singleTooltipFields,
    ],
  },
  heatmap: {
    groups: heatmapGroups,
    fields: [
      ...hierarchyPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...horizontalTitleFields,
      ...verticalTitleFields,
      ...gradientLegendFields,
      ...singleTooltipFields,
      ...enabledLabelsFields,
      ...heatmapStrokeFields,
      ...heatmapHorizontalAxisFields,
      ...horizontalTicksFields,
      ...horizontalLabelsFields,
      ...heatmapVerticalAxisFields,
      ...verticalTicksFields,
      ...verticalCategoryLabelsFields,
    ],
  },
} satisfies Partial<Record<ChartType, ChartControlSchema>>;
