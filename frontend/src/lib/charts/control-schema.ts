import { cartesianSchemas } from "./control-schema/cartesian";
import { hierarchySchemas } from "./control-schema/hierarchy";
import { polarSchemas } from "./control-schema/polar";
import { scatterSchemas } from "./control-schema/scatter";
import { sectorSchemas } from "./control-schema/sector";
import { stageSchemas } from "./control-schema/stage";
import { statisticalSchemas } from "./control-schema/statistical";
import type { ChartControlSchema } from "./control-schema/types";
import type { ChartType } from "./types";

export type { ChartControlSchema, ChartControlSpec } from "./control-schema/types";

export const chartControlSchemas: Record<ChartType, ChartControlSchema> = {
  groupedColumn: cartesianSchemas.groupedColumn,
  stackedColumn: cartesianSchemas.stackedColumn,
  normalizedColumn: cartesianSchemas.normalizedColumn,
  groupedBar: cartesianSchemas.groupedBar,
  stackedBar: cartesianSchemas.stackedBar,
  normalizedBar: cartesianSchemas.normalizedBar,
  line: cartesianSchemas.line,
  stackedLine: cartesianSchemas.stackedLine,
  normalizedLine: cartesianSchemas.normalizedLine,
  area: cartesianSchemas.area,
  stackedArea: cartesianSchemas.stackedArea,
  normalizedArea: cartesianSchemas.normalizedArea,
  pie: sectorSchemas.pie,
  donut: sectorSchemas.donut,
  scatter: scatterSchemas.scatter,
  bubble: scatterSchemas.bubble,
  histogram: statisticalSchemas.histogram,
  radarLine: polarSchemas.radarLine,
  radarArea: polarSchemas.radarArea,
  radialColumn: polarSchemas.radialColumn,
  radialBar: polarSchemas.radialBar,
  nightingale: polarSchemas.nightingale,
  rangeBar: statisticalSchemas.rangeBar,
  rangeArea: statisticalSchemas.rangeArea,
  boxPlot: statisticalSchemas.boxPlot,
  waterfall: statisticalSchemas.waterfall,
  treemap: hierarchySchemas.treemap,
  sunburst: hierarchySchemas.sunburst,
  heatmap: hierarchySchemas.heatmap,
  funnel: stageSchemas.funnel,
  coneFunnel: stageSchemas.coneFunnel,
  pyramid: stageSchemas.pyramid,
  columnLineCombo: cartesianSchemas.columnLineCombo,
  areaColumnCombo: cartesianSchemas.areaColumnCombo,
  customCombo: cartesianSchemas.customCombo,
};
