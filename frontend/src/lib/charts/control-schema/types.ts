export type ChartControlSpec = {
  path: string[];
  label: string;
  type: string;
  value?: string | boolean;
  min?: string;
  max?: string;
  step?: string;
};
export type ChartControlSchema = {
  groups: { title: string; path: string[]; expanded: string | null }[];
  fields: ChartControlSpec[];
};
