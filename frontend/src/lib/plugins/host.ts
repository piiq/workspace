import type { PluginHost } from "@piiq/workspace-plugin-sdk";
import * as react from "react";
import { lazy } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as reactDom from "react-dom";
import * as reactDomClient from "react-dom/client";
import { useWidgetDataExport } from "~/hooks/useWidgetDataExport";
import { useShallowThemeStore } from "~/lib/state/theme";
import { createPluginApi } from "./api";
import {
  usePluginChartData,
  usePluginWidgetContext,
  usePluginWidgetData,
  usePluginWidgetLifecycle,
} from "./widgetHooks";

export const pluginHost: PluginHost = {
  react,
  reactDom,
  reactDomClient,
  jsxRuntime,
  useTheme: () => useShallowThemeStore((state) => state.theme),
  useWidgetContext: usePluginWidgetContext,
  useWidgetData: usePluginWidgetData,
  useChartData: usePluginChartData,
  useWidgetDataExport,
  useWidgetLifecycle: usePluginWidgetLifecycle,
  ui: {
    Button: lazy(() =>
      import("~/components/ds/atoms/Button").then((module) => ({
        default: module.Button,
      })),
    ),
    Icon: lazy(() => import("./ui").then((module) => ({ default: module.PluginIcon }))),
    Tooltip: lazy(() => import("~/components/Tooltip")),
    WidgetShell: lazy(() =>
      import("./ui").then((module) => ({ default: module.PluginWidgetShell })),
    ),
    RawDataTable: lazy(() => import("~/components/Widgets/charting/RawDataTable")),
  },
};

export const pluginApi = createPluginApi(pluginHost);
