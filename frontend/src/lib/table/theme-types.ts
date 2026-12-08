export type TableThemeMode = "light" | "dark";
export type TableIconSet = "iconSetAlpine" | "iconSetQuartz" | "iconSetMaterial";
export type TableThemeValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly string[]
  | {
      ref?: string;
      calc?: string;
      mix?: number;
      onto?: string;
      svg?: string;
      width?: number | string;
      style?: string;
      color?: string | { ref: string; mix?: number; onto?: string };
      offsetX?: number;
      offsetY?: number;
      radius?: number;
      spread?: number;
    };
export interface TableThemeParams {
  [key: string]: TableThemeValue;
  fontFamily?: string;
  fontSize?: string | number;
  headerFontFamily?: string;
  headerFontSize?: string | number;
  headerFontWeight?: string | number;
  backgroundColor?: string;
  chromeBackgroundColor?: string;
  headerBackgroundColor?: string;
  altHeaderBackgroundColor?: string;
  headerTextColor?: string;
  cellTextColor?: string;
  evenRowBackgroundColor?: string;
  oddRowBackgroundColor?: string;
  borderColor?: string;
  accentColor?: string;
  spacing?: string | number;
  wrapperBorderRadius?: string | number;
  borderRadius?: string | number;
  cellHorizontalPadding?: string | number;
  iconSize?: string | number;
  rowVerticalPaddingScale?: number;
  headerVerticalPaddingScale?: number;
  cellHorizontalPaddingScale?: number;
}
export type TableTheme = {
  mode: TableThemeMode;
  iconSet: TableIconSet;
  params: TableThemeParams;
};
