import type { TableThemeValue } from "./theme-types";

export const darkThemeParameters: Record<string, TableThemeValue> = {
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
};
