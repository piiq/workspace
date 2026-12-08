import type { ChartType } from "../types";
import {
  horizontalTicksFields,
  horizontalValueGridFields,
  horizontalValueLabelsFields,
  scatterHorizontalAxisFields,
  verticalAxisFields,
  verticalGridFields,
  verticalLabelsFields,
  verticalTicksFields,
} from "./axis-fields";
import {
  chartBackgroundFields,
  chartPaddingFields,
  chartTitleFields,
  hiddenLegendFields,
  horizontalTitleFields,
  scatterHorizontalTitleFields,
  scatterVerticalTitleFields,
  subtitleFields,
  verticalTitleFields,
} from "./chart-fields";
import { scatterGroups } from "./groups";
import {
  bubbleMarkersFields,
  labelsFields,
  scatterMarkersFields,
  singleTooltipFields,
} from "./series-fields";
import type { ChartControlSchema } from "./types";

export const scatterSchemas = {
  scatter: {
    groups: scatterGroups,
    fields: [
      ...chartPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...scatterHorizontalTitleFields,
      ...scatterVerticalTitleFields,
      ...hiddenLegendFields,
      ...singleTooltipFields,
      ...scatterMarkersFields,
      ...labelsFields,
      ...scatterHorizontalAxisFields,
      ...horizontalValueGridFields,
      ...horizontalTicksFields,
      ...horizontalValueLabelsFields,
      ...verticalAxisFields,
      ...verticalGridFields,
      ...verticalTicksFields,
      ...verticalLabelsFields,
    ],
  },
  bubble: {
    groups: scatterGroups,
    fields: [
      ...chartPaddingFields,
      ...chartBackgroundFields,
      ...chartTitleFields,
      ...subtitleFields,
      ...horizontalTitleFields,
      ...verticalTitleFields,
      ...hiddenLegendFields,
      ...singleTooltipFields,
      ...bubbleMarkersFields,
      ...labelsFields,
      ...scatterHorizontalAxisFields,
      ...horizontalValueGridFields,
      ...horizontalTicksFields,
      ...horizontalValueLabelsFields,
      ...verticalAxisFields,
      ...verticalGridFields,
      ...verticalTicksFields,
      ...verticalLabelsFields,
    ],
  },
} satisfies Partial<Record<ChartType, ChartControlSchema>>;
