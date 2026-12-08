import "./theme.css";

export type TableThemeMode = "light" | "dark";
export type TableIconSet =
  | "iconSetAlpine"
  | "iconSetQuartz"
  | "iconSetMaterial";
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

const parameterDefaults: Record<
  TableThemeMode,
  Record<string, TableThemeValue>
> = {
  dark: {
    backgroundColor: "hsl(217, 0%, 17%)",
    foregroundColor: "#FFF",
    borderColor: {
      ref: "foregroundColor",
      mix: 0.15,
    },
    chromeBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.05,
      onto: "backgroundColor",
    },
    browserColorScheme: "dark",
    textColor: {
      ref: "foregroundColor",
    },
    accentColor: "#2196f3",
    invalidColor: "#e02525",
    wrapperBorder: true,
    rowBorder: true,
    headerRowBorder: true,
    footerRowBorder: {
      ref: "rowBorder",
    },
    columnBorder: {
      style: "solid",
      width: 1,
      color: "transparent",
    },
    headerColumnBorder: false,
    headerColumnBorderHeight: "100%",
    pinnedColumnBorder: true,
    pinnedRowBorder: true,
    sidePanelBorder: true,
    sideBarPanelWidth: 250,
    sideBarBackgroundColor: {
      ref: "chromeBackgroundColor",
    },
    sideButtonBarBackgroundColor: {
      ref: "sideBarBackgroundColor",
    },
    sideButtonBarTopPadding: {
      calc: "spacing * 3",
    },
    sideButtonSelectedUnderlineWidth: 2,
    sideButtonSelectedUnderlineColor: {
      ref: "accentColor",
    },
    sideButtonSelectedUnderlineTransitionDuration: 0.3,
    sideButtonBackgroundColor: "transparent",
    sideButtonTextColor: {
      ref: "textColor",
    },
    sideButtonHoverBackgroundColor: {
      ref: "sideButtonBackgroundColor",
    },
    sideButtonHoverTextColor: {
      ref: "accentColor",
    },
    sideButtonSelectedBackgroundColor: "transparent",
    sideButtonSelectedTextColor: {
      ref: "sideButtonTextColor",
    },
    sideButtonBorder: false,
    sideButtonSelectedBorder: false,
    sideButtonLeftPadding: {
      ref: "spacing",
    },
    sideButtonRightPadding: {
      ref: "spacing",
    },
    sideButtonVerticalPadding: {
      calc: "spacing * 3",
    },
    fontFamily: [
      "-apple-system",
      "BlinkMacSystemFont",
      "Segoe UI",
      "Roboto",
      "Oxygen-Sans",
      "Ubuntu",
      "Cantarell",
      "Helvetica Neue",
      "sans-serif",
    ],
    headerBackgroundColor: {
      ref: "chromeBackgroundColor",
    },
    headerFontFamily: {
      ref: "fontFamily",
    },
    cellFontFamily: {
      ref: "fontFamily",
    },
    headerFontWeight: 700,
    headerFontSize: {
      ref: "fontSize",
    },
    dataFontSize: 14,
    headerTextColor: {
      ref: "textColor",
    },
    headerCellHoverBackgroundColor: "transparent",
    headerCellMovingBackgroundColor: {
      ref: "headerCellHoverBackgroundColor",
    },
    headerCellBackgroundTransitionDuration: "0.2s",
    cellTextColor: {
      ref: "textColor",
    },
    subtleTextColor: {
      ref: "textColor",
      mix: 0.5,
    },
    rangeSelectionBorderStyle: "solid",
    rangeSelectionBorderColor: {
      ref: "accentColor",
    },
    rangeSelectionBackgroundColor: {
      ref: "accentColor",
      mix: 0.2,
    },
    rangeSelectionChartBackgroundColor: "#0058FF1A",
    rangeSelectionChartCategoryBackgroundColor: "#00FF841A",
    rangeSelectionHighlightColor: {
      ref: "accentColor",
      mix: 0.5,
    },
    rangeHeaderHighlightColor: {
      ref: "foregroundColor",
      mix: 0.08,
      onto: "headerBackgroundColor",
    },
    rowNumbersSelectedColor: {
      ref: "accentColor",
      mix: 0.5,
    },
    rowHoverColor: {
      ref: "accentColor",
      mix: 0.15,
    },
    columnHoverColor: {
      ref: "accentColor",
      mix: 0.05,
    },
    selectedRowBackgroundColor: {
      ref: "accentColor",
      mix: 0.2,
    },
    modalOverlayBackgroundColor: {
      ref: "backgroundColor",
      mix: 0.66,
    },
    oddRowBackgroundColor: {
      ref: "backgroundColor",
    },
    borderWidth: 1,
    borderRadius: 3,
    wrapperBorderRadius: 3,
    cellHorizontalPadding: {
      calc: "spacing * 2 * cellHorizontalPaddingScale",
    },
    cellWidgetSpacing: {
      calc: "spacing * 1.5",
    },
    cellHorizontalPaddingScale: 1,
    rowGroupIndentSize: {
      calc: "cellWidgetSpacing + iconSize",
    },
    valueChangeDeltaUpColor: "#43a047",
    valueChangeDeltaDownColor: "#e53935",
    valueChangeValueHighlightBackgroundColor: "#16a08580",
    spacing: 8,
    fontSize: 13,
    rowHeight: {
      calc: "max(iconSize, dataFontSize) + spacing * 3.25 * rowVerticalPaddingScale",
    },
    rowVerticalPaddingScale: 1,
    headerHeight: {
      calc: "max(iconSize, dataFontSize) + spacing * 4 * headerVerticalPaddingScale",
    },
    headerVerticalPaddingScale: 1,
    paginationPanelHeight: {
      ref: "rowHeight",
      calc: "max(rowHeight, 22px)",
    },
    popupShadow: "0 0px 20px #000A",
    cardShadow: "0 1px 4px 1px #000A",
    dropdownShadow: {
      ref: "cardShadow",
    },
    dragAndDropImageBackgroundColor: {
      ref: "backgroundColor",
    },
    dragAndDropImageBorder: true,
    dragAndDropImageShadow: {
      ref: "popupShadow",
    },
    dragHandleColor: {
      ref: "foregroundColor",
      mix: 0.7,
    },
    focusShadow: {
      radius: 2,
      spread: 1.6,
      color: {
        ref: "accentColor",
        mix: 0.4,
      },
    },
    focusErrorShadow: {
      spread: 3,
      color: {
        ref: "invalidColor",
        onto: "backgroundColor",
        mix: 0.5,
      },
    },
    headerColumnResizeHandleHeight: "30%",
    headerColumnResizeHandleWidth: 2,
    headerColumnResizeHandleColor: {
      ref: "borderColor",
    },
    widgetContainerHorizontalPadding: {
      calc: "spacing * 1.5",
    },
    widgetContainerVerticalPadding: {
      calc: "spacing * 1.5",
    },
    widgetHorizontalSpacing: {
      calc: "spacing * 1.5",
    },
    widgetVerticalSpacing: {
      ref: "spacing",
    },
    listItemHeight: {
      calc: "max(iconSize, dataFontSize) + widgetVerticalSpacing",
    },
    iconSize: 16,
    iconColor: "inherit",
    iconButtonColor: {
      ref: "iconColor",
    },
    iconButtonBackgroundColor: "transparent",
    iconButtonBackgroundSpread: 4,
    iconButtonBorderRadius: 1,
    iconButtonHoverColor: {
      ref: "accentColor",
    },
    iconButtonHoverBackgroundColor: "transparent",
    iconButtonActiveColor: {
      ref: "accentColor",
    },
    iconButtonActiveBackgroundColor: "transparent",
    iconButtonActiveIndicatorColor: {
      ref: "accentColor",
    },
    toggleButtonWidth: 28,
    toggleButtonHeight: 18,
    toggleButtonOnBackgroundColor: {
      ref: "accentColor",
    },
    toggleButtonOffBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.4,
      onto: "backgroundColor",
    },
    toggleButtonSwitchBackgroundColor: {
      ref: "backgroundColor",
    },
    toggleButtonSwitchInset: 1,
    menuBorder: {
      color: {
        ref: "foregroundColor",
        mix: 0.2,
      },
    },
    menuBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.1,
      onto: "backgroundColor",
    },
    menuTextColor: {
      ref: "foregroundColor",
      mix: 0.95,
      onto: "backgroundColor",
    },
    menuShadow: {
      ref: "popupShadow",
    },
    menuSeparatorColor: {
      ref: "borderColor",
    },
    setFilterIndentSize: {
      ref: "iconSize",
    },
    chartMenuPanelWidth: 260,
    chartMenuLabelColor: {
      ref: "foregroundColor",
      mix: 0.8,
    },
    dialogShadow: {
      ref: "popupShadow",
    },
    cellEditingBorder: {
      color: {
        ref: "accentColor",
      },
    },
    cellEditingShadow: {
      ref: "cardShadow",
    },
    fullRowEditInvalidBackgroundColor: {
      ref: "invalidColor",
      onto: "backgroundColor",
      mix: 0.25,
    },
    dialogBorder: {
      color: {
        ref: "foregroundColor",
        mix: 0.2,
      },
    },
    panelBackgroundColor: {
      ref: "backgroundColor",
    },
    panelTitleBarBackgroundColor: {
      ref: "headerBackgroundColor",
    },
    panelTitleBarIconColor: {
      ref: "headerTextColor",
    },
    panelTitleBarTextColor: {
      ref: "headerTextColor",
    },
    panelTitleBarFontWeight: {
      ref: "headerFontWeight",
    },
    panelTitleBarBorder: true,
    columnSelectIndentSize: {
      ref: "iconSize",
    },
    toolPanelSeparatorBorder: true,
    tooltipBackgroundColor: {
      ref: "chromeBackgroundColor",
    },
    tooltipErrorBackgroundColor: {
      ref: "invalidColor",
      onto: "backgroundColor",
      mix: 0.1,
    },
    tooltipTextColor: {
      ref: "textColor",
    },
    tooltipErrorTextColor: {
      ref: "invalidColor",
    },
    tooltipBorder: true,
    tooltipErrorBorder: {
      color: {
        ref: "invalidColor",
        onto: "backgroundColor",
        mix: 0.25,
      },
    },
    columnDropCellBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.07,
    },
    columnDropCellTextColor: {
      ref: "textColor",
    },
    columnDropCellDragHandleColor: {
      ref: "textColor",
    },
    columnDropCellBorder: {
      color: {
        ref: "foregroundColor",
        mix: 0.13,
      },
    },
    selectCellBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.07,
    },
    selectCellBorder: {
      color: {
        ref: "foregroundColor",
        mix: 0.13,
      },
    },
    advancedFilterBuilderButtonBarBorder: true,
    advancedFilterBuilderIndentSize: {
      calc: "spacing * 2 + iconSize",
    },
    advancedFilterBuilderJoinPillColor: "#7a3a37",
    advancedFilterBuilderColumnPillColor: "#355f2d",
    advancedFilterBuilderOptionPillColor: "#5a3168",
    advancedFilterBuilderValuePillColor: "#374c86",
    filterPanelApplyButtonColor: {
      ref: "foregroundColor",
    },
    filterPanelApplyButtonBackgroundColor: {
      ref: "accentColor",
    },
    filterPanelCardSubtleColor: {
      ref: "textColor",
      mix: 0.7,
    },
    filterPanelCardSubtleHoverColor: {
      ref: "textColor",
    },
    findMatchColor: {
      ref: "backgroundColor",
    },
    findMatchBackgroundColor: "#ffff00",
    findActiveMatchColor: {
      ref: "backgroundColor",
    },
    findActiveMatchBackgroundColor: "#ffa500",
    filterToolPanelGroupIndent: {
      ref: "spacing",
    },
    rowLoadingSkeletonEffectColor: {
      ref: "foregroundColor",
      mix: 0.15,
    },
    statusBarLabelColor: {
      ref: "foregroundColor",
    },
    statusBarLabelFontWeight: 500,
    statusBarValueColor: {
      ref: "foregroundColor",
    },
    statusBarValueFontWeight: 500,
    pinnedSourceRowTextColor: {
      ref: "textColor",
    },
    pinnedSourceRowBackgroundColor: {
      ref: "backgroundColor",
    },
    pinnedSourceRowFontWeight: 600,
    pinnedRowFontWeight: 600,
    pinnedRowBackgroundColor: {
      ref: "backgroundColor",
    },
    pinnedRowTextColor: {
      ref: "textColor",
    },
    cellBatchEditBackgroundColor: "rgba(220 181 139 / 16%)",
    cellBatchEditTextColor: "#f3d0b3",
    rowBatchEditBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.1,
      onto: "backgroundColor",
    },
    rowBatchEditTextColor: {
      ref: "cellBatchEditTextColor",
    },
    buttonTextColor: {
      ref: "accentColor",
    },
    buttonFontWeight: 600,
    buttonBackgroundColor: {
      ref: "backgroundColor",
    },
    buttonBorder: {
      color: {
        ref: "accentColor",
      },
    },
    buttonBorderRadius: {
      ref: "borderRadius",
    },
    buttonHorizontalPadding: {
      calc: "spacing * 2",
    },
    buttonVerticalPadding: {
      ref: "spacing",
    },
    buttonHoverTextColor: {
      ref: "buttonTextColor",
    },
    buttonHoverBackgroundColor: {
      ref: "rowHoverColor",
    },
    buttonHoverBorder: {
      ref: "buttonBorder",
    },
    buttonActiveTextColor: {
      ref: "backgroundColor",
    },
    buttonActiveBackgroundColor: {
      ref: "accentColor",
    },
    buttonActiveBorder: {
      ref: "buttonHoverBorder",
    },
    buttonDisabledTextColor: {
      ref: "inputDisabledTextColor",
    },
    buttonDisabledBackgroundColor: {
      ref: "inputDisabledBackgroundColor",
    },
    buttonDisabledBorder: {
      ref: "inputDisabledBorder",
    },
    checkboxBorderWidth: 2,
    checkboxBorderRadius: 2,
    checkboxUncheckedBackgroundColor: {
      ref: "backgroundColor",
    },
    checkboxUncheckedBorderColor: {
      ref: "foregroundColor",
      mix: 0.4,
      onto: "backgroundColor",
    },
    checkboxCheckedBackgroundColor: {
      ref: "accentColor",
    },
    checkboxCheckedBorderColor: {
      ref: "checkboxCheckedBackgroundColor",
    },
    checkboxCheckedShapeImage: {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="7" fill="none"><path stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M1 3.5 3.5 6l5-5"/></svg>',
    },
    checkboxCheckedShapeColor: {
      ref: "backgroundColor",
    },
    checkboxIndeterminateBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.45,
      onto: "backgroundColor",
    },
    checkboxIndeterminateBorderColor: {
      ref: "foregroundColor",
      mix: 0.45,
      onto: "backgroundColor",
    },
    checkboxIndeterminateShapeImage: {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="2" fill="none"><rect width="10" height="2" fill="#000" rx="1"/></svg>',
    },
    checkboxIndeterminateShapeColor: {
      ref: "backgroundColor",
    },
    radioCheckedShapeImage: {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="6" height="6" fill="none"><circle cx="3" cy="3" r="3" fill="#000"/></svg>',
    },
    tabBarBackgroundColor: {
      ref: "chromeBackgroundColor",
    },
    tabBarHorizontalPadding: 0,
    tabBarTopPadding: 0,
    tabBackgroundColor: "transparent",
    tabTextColor: {
      ref: "textColor",
    },
    tabHorizontalPadding: {
      ref: "spacing",
    },
    tabTopPadding: {
      ref: "spacing",
    },
    tabBottomPadding: {
      ref: "spacing",
    },
    tabSpacing: "0",
    tabHoverBackgroundColor: {
      ref: "tabBackgroundColor",
    },
    tabHoverTextColor: {
      ref: "accentColor",
    },
    tabSelectedBackgroundColor: {
      ref: "tabBackgroundColor",
    },
    tabSelectedTextColor: {
      ref: "accentColor",
    },
    tabSelectedBorderWidth: 0,
    tabSelectedBorderColor: "transparent",
    tabSelectedUnderlineColor: {
      ref: "accentColor",
    },
    tabSelectedUnderlineWidth: 2,
    tabSelectedUnderlineTransitionDuration: 0.3,
    tabBarBorder: true,
    inputBackgroundColor: {
      ref: "backgroundColor",
    },
    inputBorder: true,
    inputBorderRadius: {
      ref: "borderRadius",
    },
    inputTextColor: {
      ref: "textColor",
    },
    inputPlaceholderTextColor: {
      ref: "inputTextColor",
      mix: 0.5,
    },
    inputPaddingStart: {
      ref: "spacing",
    },
    inputHeight: {
      calc: "max(iconSize, fontSize) + spacing * 2",
    },
    inputFocusBackgroundColor: {
      ref: "inputBackgroundColor",
    },
    inputFocusBorder: {
      color: {
        ref: "accentColor",
        mix: 0.4,
      },
    },
    inputFocusShadow: {
      ref: "focusShadow",
    },
    inputFocusTextColor: {
      ref: "inputTextColor",
    },
    inputDisabledBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.06,
      onto: "backgroundColor",
    },
    inputDisabledBorder: {
      ref: "inputBorder",
    },
    inputDisabledTextColor: {
      ref: "textColor",
      mix: 0.5,
    },
    inputInvalidBackgroundColor: {
      ref: "inputBackgroundColor",
    },
    inputInvalidBorder: {
      color: {
        ref: "invalidColor",
      },
    },
    inputInvalidTextColor: {
      ref: "inputTextColor",
    },
    inputIconColor: {
      ref: "inputTextColor",
    },
    pickerButtonBorder: true,
    pickerButtonFocusBorder: {
      ref: "inputFocusBorder",
    },
    pickerButtonBackgroundColor: {
      ref: "backgroundColor",
    },
    pickerButtonFocusBackgroundColor: {
      ref: "backgroundColor",
    },
    pickerListBorder: true,
    pickerListBackgroundColor: {
      ref: "backgroundColor",
    },
    colorPickerThumbSize: 13,
    colorPickerTrackSize: 11,
    colorPickerThumbBorderWidth: 2,
    colorPickerTrackBorderRadius: 2,
    colorPickerColorBorderRadius: 2,
  },
  light: {
    backgroundColor: "#fff",
    foregroundColor: "#181d1f",
    borderColor: {
      ref: "foregroundColor",
      mix: 0.15,
    },
    chromeBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.02,
      onto: "backgroundColor",
    },
    browserColorScheme: "light",
    textColor: {
      ref: "foregroundColor",
    },
    accentColor: "#2196f3",
    invalidColor: "#e02525",
    wrapperBorder: true,
    rowBorder: true,
    headerRowBorder: true,
    footerRowBorder: {
      ref: "rowBorder",
    },
    columnBorder: {
      style: "solid",
      width: 1,
      color: "transparent",
    },
    headerColumnBorder: false,
    headerColumnBorderHeight: "100%",
    pinnedColumnBorder: true,
    pinnedRowBorder: true,
    sidePanelBorder: true,
    sideBarPanelWidth: 250,
    sideBarBackgroundColor: {
      ref: "chromeBackgroundColor",
    },
    sideButtonBarBackgroundColor: {
      ref: "sideBarBackgroundColor",
    },
    sideButtonBarTopPadding: {
      calc: "spacing * 3",
    },
    sideButtonSelectedUnderlineWidth: 2,
    sideButtonSelectedUnderlineColor: {
      ref: "accentColor",
    },
    sideButtonSelectedUnderlineTransitionDuration: 0.3,
    sideButtonBackgroundColor: "transparent",
    sideButtonTextColor: {
      ref: "textColor",
    },
    sideButtonHoverBackgroundColor: {
      ref: "sideButtonBackgroundColor",
    },
    sideButtonHoverTextColor: {
      ref: "accentColor",
    },
    sideButtonSelectedBackgroundColor: "transparent",
    sideButtonSelectedTextColor: {
      ref: "sideButtonTextColor",
    },
    sideButtonBorder: false,
    sideButtonSelectedBorder: false,
    sideButtonLeftPadding: {
      ref: "spacing",
    },
    sideButtonRightPadding: {
      ref: "spacing",
    },
    sideButtonVerticalPadding: {
      calc: "spacing * 3",
    },
    fontFamily: [
      "-apple-system",
      "BlinkMacSystemFont",
      "Segoe UI",
      "Roboto",
      "Oxygen-Sans",
      "Ubuntu",
      "Cantarell",
      "Helvetica Neue",
      "sans-serif",
    ],
    headerBackgroundColor: {
      ref: "chromeBackgroundColor",
    },
    headerFontFamily: {
      ref: "fontFamily",
    },
    cellFontFamily: {
      ref: "fontFamily",
    },
    headerFontWeight: 700,
    headerFontSize: {
      ref: "fontSize",
    },
    dataFontSize: 14,
    headerTextColor: {
      ref: "textColor",
    },
    headerCellHoverBackgroundColor: "transparent",
    headerCellMovingBackgroundColor: {
      ref: "headerCellHoverBackgroundColor",
    },
    headerCellBackgroundTransitionDuration: "0.2s",
    cellTextColor: {
      ref: "textColor",
    },
    subtleTextColor: {
      ref: "textColor",
      mix: 0.5,
    },
    rangeSelectionBorderStyle: "solid",
    rangeSelectionBorderColor: {
      ref: "accentColor",
    },
    rangeSelectionBackgroundColor: {
      ref: "accentColor",
      mix: 0.2,
    },
    rangeSelectionChartBackgroundColor: "#0058FF1A",
    rangeSelectionChartCategoryBackgroundColor: "#00FF841A",
    rangeSelectionHighlightColor: {
      ref: "accentColor",
      mix: 0.5,
    },
    rangeHeaderHighlightColor: {
      ref: "foregroundColor",
      mix: 0.08,
      onto: "headerBackgroundColor",
    },
    rowNumbersSelectedColor: {
      ref: "accentColor",
      mix: 0.5,
    },
    rowHoverColor: {
      ref: "accentColor",
      mix: 0.08,
    },
    columnHoverColor: {
      ref: "accentColor",
      mix: 0.05,
    },
    selectedRowBackgroundColor: {
      ref: "accentColor",
      mix: 0.3,
    },
    modalOverlayBackgroundColor: {
      ref: "backgroundColor",
      mix: 0.66,
    },
    oddRowBackgroundColor: {
      ref: "backgroundColor",
    },
    borderWidth: 1,
    borderRadius: 3,
    wrapperBorderRadius: 3,
    cellHorizontalPadding: {
      calc: "spacing * 2 * cellHorizontalPaddingScale",
    },
    cellWidgetSpacing: {
      calc: "spacing * 1.5",
    },
    cellHorizontalPaddingScale: 1,
    rowGroupIndentSize: {
      calc: "cellWidgetSpacing + iconSize",
    },
    valueChangeDeltaUpColor: "#43a047",
    valueChangeDeltaDownColor: "#e53935",
    valueChangeValueHighlightBackgroundColor: "#16a08580",
    spacing: 8,
    fontSize: 13,
    rowHeight: {
      calc: "max(iconSize, dataFontSize) + spacing * 3.25 * rowVerticalPaddingScale",
    },
    rowVerticalPaddingScale: 1,
    headerHeight: {
      calc: "max(iconSize, dataFontSize) + spacing * 4 * headerVerticalPaddingScale",
    },
    headerVerticalPaddingScale: 1,
    paginationPanelHeight: {
      ref: "rowHeight",
      calc: "max(rowHeight, 22px)",
    },
    popupShadow: "0 0 16px #00000026",
    cardShadow: "0 1px 4px 1px #00000018",
    dropdownShadow: {
      ref: "cardShadow",
    },
    dragAndDropImageBackgroundColor: {
      ref: "backgroundColor",
    },
    dragAndDropImageBorder: true,
    dragAndDropImageShadow: {
      ref: "popupShadow",
    },
    dragHandleColor: {
      ref: "foregroundColor",
      mix: 0.7,
    },
    focusShadow: {
      radius: 2,
      spread: 1.6,
      color: {
        ref: "accentColor",
        mix: 0.4,
      },
    },
    focusErrorShadow: {
      spread: 3,
      color: {
        ref: "invalidColor",
        onto: "backgroundColor",
        mix: 0.5,
      },
    },
    headerColumnResizeHandleHeight: "30%",
    headerColumnResizeHandleWidth: 2,
    headerColumnResizeHandleColor: {
      ref: "borderColor",
    },
    widgetContainerHorizontalPadding: {
      calc: "spacing * 1.5",
    },
    widgetContainerVerticalPadding: {
      calc: "spacing * 1.5",
    },
    widgetHorizontalSpacing: {
      calc: "spacing * 1.5",
    },
    widgetVerticalSpacing: {
      ref: "spacing",
    },
    listItemHeight: {
      calc: "max(iconSize, dataFontSize) + widgetVerticalSpacing",
    },
    iconSize: 16,
    iconColor: "inherit",
    iconButtonColor: {
      ref: "iconColor",
    },
    iconButtonBackgroundColor: "transparent",
    iconButtonBackgroundSpread: 4,
    iconButtonBorderRadius: 1,
    iconButtonHoverColor: {
      ref: "accentColor",
    },
    iconButtonHoverBackgroundColor: "transparent",
    iconButtonActiveColor: {
      ref: "accentColor",
    },
    iconButtonActiveBackgroundColor: "transparent",
    iconButtonActiveIndicatorColor: {
      ref: "accentColor",
    },
    toggleButtonWidth: 28,
    toggleButtonHeight: 18,
    toggleButtonOnBackgroundColor: {
      ref: "accentColor",
    },
    toggleButtonOffBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.45,
      onto: "backgroundColor",
    },
    toggleButtonSwitchBackgroundColor: {
      ref: "backgroundColor",
    },
    toggleButtonSwitchInset: 1,
    menuBorder: {
      color: {
        ref: "foregroundColor",
        mix: 0.2,
      },
    },
    menuBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.03,
      onto: "backgroundColor",
    },
    menuTextColor: {
      ref: "foregroundColor",
      mix: 0.95,
      onto: "backgroundColor",
    },
    menuShadow: {
      ref: "popupShadow",
    },
    menuSeparatorColor: {
      ref: "borderColor",
    },
    setFilterIndentSize: {
      ref: "iconSize",
    },
    chartMenuPanelWidth: 260,
    chartMenuLabelColor: {
      ref: "foregroundColor",
      mix: 0.8,
    },
    dialogShadow: {
      ref: "popupShadow",
    },
    cellEditingBorder: {
      color: {
        ref: "accentColor",
      },
    },
    cellEditingShadow: {
      ref: "cardShadow",
    },
    fullRowEditInvalidBackgroundColor: {
      ref: "invalidColor",
      onto: "backgroundColor",
      mix: 0.25,
    },
    dialogBorder: {
      color: {
        ref: "foregroundColor",
        mix: 0.2,
      },
    },
    panelBackgroundColor: {
      ref: "backgroundColor",
    },
    panelTitleBarBackgroundColor: {
      ref: "headerBackgroundColor",
    },
    panelTitleBarIconColor: {
      ref: "headerTextColor",
    },
    panelTitleBarTextColor: {
      ref: "headerTextColor",
    },
    panelTitleBarFontWeight: {
      ref: "headerFontWeight",
    },
    panelTitleBarBorder: true,
    columnSelectIndentSize: {
      ref: "iconSize",
    },
    toolPanelSeparatorBorder: true,
    tooltipBackgroundColor: {
      ref: "chromeBackgroundColor",
    },
    tooltipErrorBackgroundColor: {
      ref: "invalidColor",
      onto: "backgroundColor",
      mix: 0.1,
    },
    tooltipTextColor: {
      ref: "textColor",
    },
    tooltipErrorTextColor: {
      ref: "invalidColor",
    },
    tooltipBorder: true,
    tooltipErrorBorder: {
      color: {
        ref: "invalidColor",
        onto: "backgroundColor",
        mix: 0.25,
      },
    },
    columnDropCellBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.07,
    },
    columnDropCellTextColor: {
      ref: "textColor",
    },
    columnDropCellDragHandleColor: {
      ref: "textColor",
    },
    columnDropCellBorder: {
      color: {
        ref: "foregroundColor",
        mix: 0.13,
      },
    },
    selectCellBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.07,
    },
    selectCellBorder: {
      color: {
        ref: "foregroundColor",
        mix: 0.13,
      },
    },
    advancedFilterBuilderButtonBarBorder: true,
    advancedFilterBuilderIndentSize: {
      calc: "spacing * 2 + iconSize",
    },
    advancedFilterBuilderJoinPillColor: "#f08e8d",
    advancedFilterBuilderColumnPillColor: "#a6e194",
    advancedFilterBuilderOptionPillColor: "#f3c08b",
    advancedFilterBuilderValuePillColor: "#85c0e4",
    filterPanelApplyButtonColor: {
      ref: "backgroundColor",
    },
    filterPanelApplyButtonBackgroundColor: {
      ref: "accentColor",
    },
    filterPanelCardSubtleColor: {
      ref: "textColor",
      mix: 0.7,
    },
    filterPanelCardSubtleHoverColor: {
      ref: "textColor",
    },
    findMatchColor: {
      ref: "foregroundColor",
    },
    findMatchBackgroundColor: "#ffff00",
    findActiveMatchColor: {
      ref: "foregroundColor",
    },
    findActiveMatchBackgroundColor: "#ffa500",
    filterToolPanelGroupIndent: {
      ref: "spacing",
    },
    rowLoadingSkeletonEffectColor: {
      ref: "foregroundColor",
      mix: 0.15,
    },
    statusBarLabelColor: {
      ref: "foregroundColor",
    },
    statusBarLabelFontWeight: 500,
    statusBarValueColor: {
      ref: "foregroundColor",
    },
    statusBarValueFontWeight: 500,
    pinnedSourceRowTextColor: {
      ref: "textColor",
    },
    pinnedSourceRowBackgroundColor: {
      ref: "backgroundColor",
    },
    pinnedSourceRowFontWeight: 600,
    pinnedRowFontWeight: 600,
    pinnedRowBackgroundColor: {
      ref: "backgroundColor",
    },
    pinnedRowTextColor: {
      ref: "textColor",
    },
    cellBatchEditBackgroundColor: "rgba(220 181 139 / 16%)",
    cellBatchEditTextColor: "#422f00",
    rowBatchEditBackgroundColor: {
      ref: "cellBatchEditBackgroundColor",
    },
    rowBatchEditTextColor: {
      ref: "cellBatchEditTextColor",
    },
    buttonTextColor: {
      ref: "accentColor",
    },
    buttonFontWeight: 600,
    buttonBackgroundColor: {
      ref: "backgroundColor",
    },
    buttonBorder: {
      color: {
        ref: "accentColor",
      },
    },
    buttonBorderRadius: {
      ref: "borderRadius",
    },
    buttonHorizontalPadding: {
      calc: "spacing * 2",
    },
    buttonVerticalPadding: {
      ref: "spacing",
    },
    buttonHoverTextColor: {
      ref: "buttonTextColor",
    },
    buttonHoverBackgroundColor: {
      ref: "rowHoverColor",
    },
    buttonHoverBorder: {
      ref: "buttonBorder",
    },
    buttonActiveTextColor: {
      ref: "backgroundColor",
    },
    buttonActiveBackgroundColor: {
      ref: "accentColor",
    },
    buttonActiveBorder: {
      ref: "buttonHoverBorder",
    },
    buttonDisabledTextColor: {
      ref: "inputDisabledTextColor",
    },
    buttonDisabledBackgroundColor: {
      ref: "inputDisabledBackgroundColor",
    },
    buttonDisabledBorder: {
      ref: "inputDisabledBorder",
    },
    checkboxBorderWidth: 2,
    checkboxBorderRadius: 2,
    checkboxUncheckedBackgroundColor: {
      ref: "backgroundColor",
    },
    checkboxUncheckedBorderColor: {
      ref: "foregroundColor",
      mix: 0.45,
      onto: "backgroundColor",
    },
    checkboxCheckedBackgroundColor: {
      ref: "accentColor",
    },
    checkboxCheckedBorderColor: {
      ref: "checkboxCheckedBackgroundColor",
    },
    checkboxCheckedShapeImage: {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="7" fill="none"><path stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M1 3.5 3.5 6l5-5"/></svg>',
    },
    checkboxCheckedShapeColor: {
      ref: "backgroundColor",
    },
    checkboxIndeterminateBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.45,
      onto: "backgroundColor",
    },
    checkboxIndeterminateBorderColor: {
      ref: "foregroundColor",
      mix: 0.45,
      onto: "backgroundColor",
    },
    checkboxIndeterminateShapeImage: {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="2" fill="none"><rect width="10" height="2" fill="#000" rx="1"/></svg>',
    },
    checkboxIndeterminateShapeColor: {
      ref: "backgroundColor",
    },
    radioCheckedShapeImage: {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="6" height="6" fill="none"><circle cx="3" cy="3" r="3" fill="#000"/></svg>',
    },
    tabBarBackgroundColor: {
      ref: "chromeBackgroundColor",
    },
    tabBarHorizontalPadding: 0,
    tabBarTopPadding: 0,
    tabBackgroundColor: "transparent",
    tabTextColor: {
      ref: "textColor",
    },
    tabHorizontalPadding: {
      ref: "spacing",
    },
    tabTopPadding: {
      ref: "spacing",
    },
    tabBottomPadding: {
      ref: "spacing",
    },
    tabSpacing: "0",
    tabHoverBackgroundColor: {
      ref: "tabBackgroundColor",
    },
    tabHoverTextColor: {
      ref: "accentColor",
    },
    tabSelectedBackgroundColor: {
      ref: "tabBackgroundColor",
    },
    tabSelectedTextColor: {
      ref: "accentColor",
    },
    tabSelectedBorderWidth: 0,
    tabSelectedBorderColor: "transparent",
    tabSelectedUnderlineColor: {
      ref: "accentColor",
    },
    tabSelectedUnderlineWidth: 2,
    tabSelectedUnderlineTransitionDuration: 0.3,
    tabBarBorder: true,
    inputBackgroundColor: {
      ref: "backgroundColor",
    },
    inputBorder: true,
    inputBorderRadius: {
      ref: "borderRadius",
    },
    inputTextColor: {
      ref: "textColor",
    },
    inputPlaceholderTextColor: {
      ref: "inputTextColor",
      mix: 0.5,
    },
    inputPaddingStart: {
      ref: "spacing",
    },
    inputHeight: {
      calc: "max(iconSize, fontSize) + spacing * 2",
    },
    inputFocusBackgroundColor: {
      ref: "inputBackgroundColor",
    },
    inputFocusBorder: {
      color: {
        ref: "accentColor",
        mix: 0.4,
      },
    },
    inputFocusShadow: {
      ref: "focusShadow",
    },
    inputFocusTextColor: {
      ref: "inputTextColor",
    },
    inputDisabledBackgroundColor: {
      ref: "foregroundColor",
      mix: 0.06,
      onto: "backgroundColor",
    },
    inputDisabledBorder: {
      ref: "inputBorder",
    },
    inputDisabledTextColor: {
      ref: "textColor",
      mix: 0.5,
    },
    inputInvalidBackgroundColor: {
      ref: "inputBackgroundColor",
    },
    inputInvalidBorder: {
      color: {
        ref: "invalidColor",
      },
    },
    inputInvalidTextColor: {
      ref: "inputTextColor",
    },
    inputIconColor: {
      ref: "inputTextColor",
    },
    pickerButtonBorder: true,
    pickerButtonFocusBorder: {
      ref: "inputFocusBorder",
    },
    pickerButtonBackgroundColor: {
      ref: "backgroundColor",
    },
    pickerButtonFocusBackgroundColor: {
      ref: "backgroundColor",
    },
    pickerListBorder: true,
    pickerListBackgroundColor: {
      ref: "backgroundColor",
    },
    colorPickerThumbSize: 13,
    colorPickerTrackSize: 11,
    colorPickerThumbBorderWidth: 2,
    colorPickerTrackBorderRadius: 2,
    colorPickerColorBorderRadius: 2,
  },
};

const shared: TableThemeParams = {
  fontSize: 12,
  wrapperBorder: false,
  columnBorder: false,
  headerRowBorder: false,
  pickerButtonBorder: false,
  pinnedColumnBorder: false,
  pickerButtonBackgroundColor: "transparent",
  pickerButtonFocusBorder: false,
  inputFocusBorder: false,
  inputFocusBackgroundColor: "transparent",
  borderRadius: 0,
  pickerButtonFocusBackgroundColor: "transparent",
  rowBorder: { width: 0.5 },
  headerColumnResizeHandleWidth: 1,
  cellHorizontalPadding: 7,
  accentColor: "#337dba",
};
const workspaceDefaults: Record<TableThemeMode, TableThemeParams> = {
  dark: {
    ...shared,
    headerBackgroundColor: "#24242aff",
    headerColumnResizeHandleColor: "white",
    backgroundColor: "#151518ff",
    evenRowBackgroundColor: "#1f1e23",
    oddRowBackgroundColor: "#2a2a31",
    menuBorder: { width: 1, color: "#36363f", style: "solid" },
    menuBackgroundColor: "#24242aff",
    menuShadow: {
      offsetX: 0,
      offsetY: 2,
      radius: 10,
      spread: 0,
      color: "rgba(0,0,0,.4)",
    },
    selectedRowBackgroundColor: "#334859",
    panelBackgroundColor: "#24242aff",
    columnDropCellBackgroundColor: "#2a2a31",
    altHeaderBackgroundColor: "#36363f",
    sideButtonBarBackgroundColor: "#24242aff",
    sideBarBackgroundColor: "#24242aff",
  },
  light: {
    ...shared,
    headerBackgroundColor: "#f6f6f6",
    headerColumnResizeHandleColor: "#181d1f",
    oddRowBackgroundColor: "#f6f6f6",
    selectedRowBackgroundColor: "#ccdeee",
    menuBorder: { width: 1, color: "rgba(218,219,222,1)", style: "solid" },
    menuShadow: {
      offsetX: 0,
      offsetY: 2,
      radius: 10,
      spread: 0,
      color: "rgba(0,0,0,.1)",
    },
    altHeaderBackgroundColor: "#EBEBED",
    evenRowBackgroundColor: "#fff",
    sideButtonBarBackgroundColor: "#f6f6f6",
    sideBarBackgroundColor: "#f6f6f6",
  },
};
export const getDefaultTableThemeParams = (
  mode: TableThemeMode = "dark",
): TableThemeParams => structuredClone(workspaceDefaults[mode]);
export const defaultTheme = (mode: TableThemeMode = "dark"): TableTheme => ({
  mode,
  iconSet: "iconSetAlpine",
  params: getDefaultTableThemeParams(mode),
});
const kebab = (value: string) =>
  value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const variable = (key: string) => `var(--table-${kebab(key)})`;
const length = (value: string | number) =>
  typeof value === "number" ? `${value}px` : value;
function cssValue(
  key: string,
  value: TableThemeValue,
  params: Record<string, TableThemeValue>,
): string {
  if (value == null) return "";
  if (Array.isArray(value))
    return value
      .map((part) => (/\s/.test(part) ? JSON.stringify(part) : part))
      .join(",");
  if (typeof value === "string") return value;
  if (typeof value === "number")
    return /(?:Scale|Ratio|Opacity|Weight)$/.test(key)
      ? String(value)
      : key.endsWith("Duration")
        ? `${value}s`
        : length(value);
  if (typeof value === "boolean")
    return key.endsWith("Border")
      ? value
        ? `solid ${variable("borderWidth")} ${variable("borderColor")}`
        : "none"
      : String(value);
  const entry = value as Exclude<
    TableThemeValue,
    string | number | boolean | null | undefined | readonly string[]
  >;
  if (entry.calc)
    return `calc(${entry.calc.replace(/\b[a-zA-Z][\w]*\b/g, (part) => (Object.hasOwn(params, part) ? variable(part) : part))})`;
  if (entry.svg)
    return `url("data:image/svg+xml,${encodeURIComponent(entry.svg)}")`;
  if (entry.ref) {
    const referenced = variable(entry.ref);
    return entry.mix == null
      ? referenced
      : `color-mix(in srgb, ${entry.onto ? variable(entry.onto) : "transparent"}, ${referenced} ${entry.mix * 100}%)`;
  }
  if (key.endsWith("Shadow"))
    return `${length(entry.offsetX ?? 0)} ${length(entry.offsetY ?? 0)} ${length(entry.radius ?? 0)} ${length(entry.spread ?? 0)} ${cssValue("shadowColor", entry.color ?? { ref: "borderColor" }, params)}`;
  if (key.endsWith("Border"))
    return `${entry.style ?? "solid"} ${entry.width == null ? variable("borderWidth") : length(entry.width)} ${cssValue("borderColor", entry.color ?? { ref: "borderColor" }, params)}`;
  throw new Error(`Unsupported table theme value for ${key}.`);
}
const themes = new WeakMap<HTMLElement, TableTheme>();
const savedThemes = new Map<
  TableThemeMode,
  { saved: unknown; theme: TableTheme }
>();
type SavedThemeStore = {
  getState: () => Partial<
    Record<
      TableThemeMode,
      {
        tableTheme?: {
          iconSet?: TableIconSet;
          params: TableThemeParams;
        } | null;
      }
    >
  >;
  subscribe: (listener: () => void) => () => void;
};
let savedThemeStore: SavedThemeStore | undefined;
export function registerTableThemeStore(store: SavedThemeStore) {
  savedThemeStore = store;
  savedThemes.clear();
}
function requireSavedThemeStore(): SavedThemeStore {
  if (!savedThemeStore)
    throw new Error(
      "Workspace saved table themes must be registered before reading or observing them.",
    );
  return savedThemeStore;
}
const currentMode = (): TableThemeMode =>
  document.documentElement.dataset.theme === "light"
    ? "light"
    : document.documentElement.classList.contains("dark") ||
        document.documentElement.dataset.theme === "dark"
      ? "dark"
      : "light";
export function savedTableTheme(mode: TableThemeMode): TableTheme {
  const saved = requireSavedThemeStore().getState()[mode]?.tableTheme,
    previous = savedThemes.get(mode);
  if (previous && previous.saved === saved) return previous.theme;
  const result: TableTheme = {
    mode,
    iconSet: saved?.iconSet ?? "iconSetAlpine",
    params: { ...getDefaultTableThemeParams(mode), ...saved?.params },
  };
  savedThemes.set(mode, { saved, theme: result });
  return result;
}
export function applyTableTheme(
  element: HTMLElement,
  theme: TableTheme,
): () => void {
  const mode = theme.mode ?? currentMode(),
    params = {
      ...parameterDefaults[mode],
      ...workspaceDefaults[mode],
      ...theme.params,
    },
    previous = new Map<string, string>(),
    wasThemed = element.classList.contains("workspace-table-theme"),
    previousMode = element.dataset.tableTheme,
    previousIcons = element.dataset.tableIconSet;
  for (const [key, value] of Object.entries(params)) {
    const property = `--table-${kebab(key)}`;
    previous.set(property, element.style.getPropertyValue(property));
    const resolved = cssValue(key, value, params);
    if (resolved) element.style.setProperty(property, resolved);
  }
  element.classList.add("workspace-table-theme");
  element.dataset.tableTheme = mode;
  element.dataset.tableIconSet = theme.iconSet ?? "iconSetAlpine";
  themes.set(element, theme);
  return () => {
    for (const [property, value] of previous)
      if (value) element.style.setProperty(property, value);
      else element.style.removeProperty(property);
    if (!wasThemed) element.classList.remove("workspace-table-theme");
    if (previousMode) element.dataset.tableTheme = previousMode;
    else delete element.dataset.tableTheme;
    if (previousIcons) element.dataset.tableIconSet = previousIcons;
    else delete element.dataset.tableIconSet;
    themes.delete(element);
  };
}
export function tableThemeForElement(source: HTMLElement): TableTheme {
  for (let node: HTMLElement | null = source; node; node = node.parentElement) {
    const theme = themes.get(node);
    if (theme) return theme;
  }
  return savedTableTheme(currentMode());
}
export function inheritTableTheme(
  element: HTMLElement,
  source: HTMLElement,
): () => void {
  return applyTableTheme(element, tableThemeForElement(source));
}
export function observeSavedTableTheme(element: HTMLElement): () => void {
  let remove = () => {},
    previous: TableTheme | undefined;
  const update = () => {
    const theme = savedTableTheme(currentMode());
    if (theme === previous) return;
    remove();
    remove = applyTableTheme(element, theme);
    previous = theme;
  };
  update();
  const unsubscribe = requireSavedThemeStore().subscribe(update),
    observer = new MutationObserver(update);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });
  return () => {
    unsubscribe();
    observer.disconnect();
    remove();
  };
}
