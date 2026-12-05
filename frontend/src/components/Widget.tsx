import type { ColumnState, GridState } from "ag-grid-community";
import isEqual from "lodash.isequal";
import posthog from "posthog-js";
import { Suspense, useMemo, useSyncExternalStore } from "react";
import { ErrorBoundary } from "react-error-boundary";
import DraggableCard from "~/components/DraggableCard";
import { Button } from "~/components/ds/atoms/Button";
import { useWidgetParamsPositions } from "~/components/General/Table/NavBar/QueryParams";
import { FILE_EXTENSIONS } from "~/lib/constants";
import { useTabContext } from "~/lib/contexts/TabContext";
import { hasAgEnterprise } from "~/lib/plugins/agGrid";
import { widgetRegistry } from "~/lib/plugins/registry";
import { useAppStore, useShallowAppStore } from "~/lib/state/app";
import { useShallowSharedAppStore } from "~/lib/state/sharedApp";
import {
  getCellOnClickParams,
  getCleanWidgetId,
  getEndpointParamName,
  getEndpointParams,
} from "~/lib/utils";
import EmptyDashboardCTA from "./General/EmptyDashboardCTA";
import SearchResultsNotFound from "./General/SearchResultsNotFound";
import type { SavedState } from "./General/Table/hooks/types";
import { Table } from "./General/Table/hooks/useTableContext";
import { getStateKey } from "./General/Table/hooks/useUpdateColumnState";
import RenderIfVisible from "./RenderIfVisible";
import type { WidgetT } from "./types";
import { useWidgetContext, WidgetProvider } from "./Widget.context";
import Widgets, { getWidgetComponent, isAgGridWidget } from "./Widgets";

const WidgetFallback = () => {
  const { renderRow0Params, renderBelowNavbarRows } = useWidgetParamsPositions(false);

  return (
    <DraggableCard
      loading={true}
      elementRightNextToTitle={renderRow0Params}
      elementBelowNavbar={renderBelowNavbarRows}
      children={null}
    />
  );
};

function WidgetParameterSelection({ message }: { message: string }) {
  const { renderRow0Params, renderBelowNavbarRows } = useWidgetParamsPositions();

  return (
    <DraggableCard
      elementRightNextToTitle={renderRow0Params}
      elementBelowNavbar={renderBelowNavbarRows}
    >
      <SearchResultsNotFound firstMessage={message} secondMessage="" />
    </DraggableCard>
  );
}

export function WidgetWrapper(props: { uuid: string; activeDashboardId: string }) {
  const { uuid, activeDashboardId } = props;

  const { getWidget, isShared } = useTabContext();
  const { widgetId, ...value } = useMemo(
    () => ({
      uuid,
      isShared,
      activeDashboardId,
      widgetId: getWidget(uuid)?.widgetId,
    }),
    [uuid, activeDashboardId],
  );

  const element = useMemo(
    () => (
      <WidgetProvider {...value}>
        <RenderIfVisible>
          <Suspense fallback={<WidgetFallback key={`widget-fallback-${uuid}`} />}>
            <WidgetComponent />
          </Suspense>
        </RenderIfVisible>
      </WidgetProvider>
    ),
    [value],
  );

  const errorBoundaryProps = useMemo(
    () => ({
      onError: (error: Error) => {
        if (posthog) {
          const widget = getWidget(uuid);
          const newWidget = Object.fromEntries(
            Object.entries(widget || {}).filter(([key]) => key !== "data"),
          );
          posthog.capture("Error_widget", {
            widget: newWidget,
            error: {
              name: error.name,
              message: error.message,
              stack: error.stack,
            },
          });
        }
      },
      fallback: (
        <div className="flex h-full w-full flex-col items-center justify-center rounded-md border border-general-border-secondary bg-general-bg-primary p-2">
          <SearchResultsNotFound
            firstMessage={`Something went wrong with the widget: ${widgetId ?? uuid}`}
            secondMessage="Please try again later or remove the widget."
            children={
              <Button
                className="mt-2.5"
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (widgetId)
                    useAppStore.getState().removeWidget(activeDashboardId, uuid);
                }}
              >
                Remove widget
              </Button>
            }
          />
        </div>
      ),
    }),
    [uuid, widgetId, activeDashboardId, posthog],
  );

  // empty dashboard cta widget - https://openbb.atlassian.net/browse/AA-3818
  if (uuid === "empty-dashboard-cta") return <EmptyDashboardCTA />;

  return <ErrorBoundary {...errorBoundaryProps}>{element}</ErrorBoundary>;
}

function loadWidgetComponent(widgetId: string) {
  const Component = getWidgetComponent(widgetId);

  if (!Component) {
    return null;
  }

  if (isAgGridWidget(widgetId)) {
    return (
      <Table>
        <Component />
      </Table>
    );
  }

  return <Component />;
}

export function WidgetComponent() {
  useSyncExternalStore(
    widgetRegistry.subscribe,
    widgetRegistry.getSnapshot,
    widgetRegistry.getSnapshot,
  );
  const { widget, widgetFromJSON, activeDashboardId, isShared } = useWidgetContext();
  const localGroups = useShallowAppStore((state) =>
    isShared ? [] : state.getWidgetGroups(activeDashboardId, widget?.id),
  );
  const sharedGroups = useShallowSharedAppStore((state) =>
    isShared ? state.getWidgetGroups(activeDashboardId, widget?.id) : [],
  );
  const pendingGroups = useShallowAppStore(
    (state) => state.pendingEndpointGroups?.[activeDashboardId] ?? {},
  );
  if (!widget?.widgetId) {
    return null;
  }

  const endpointParams = getEndpointParams({
    ...widget,
    params: widget.params ?? widgetFromJSON?.params,
  });
  const parameterValue = (param: (typeof endpointParams)[number]) =>
    Object.hasOwn(widget.storage?.params ?? {}, param.paramName)
      ? widget.storage.params[param.paramName]
      : param.value;
  const groups = isShared ? sharedGroups : localGroups;
  const ignoredParameters = new Set(getCellOnClickParams(widget, false));
  const pendingGroupIds = new Set(Object.values(pendingGroups).flat());
  const resolvingParameters = groups.some((group) => {
    if (group.type !== "endpointParam") return false;
    const paramName = getEndpointParamName(endpointParams, group.groupById);
    if (ignoredParameters.has(paramName)) return false;
    if (pendingGroupIds.has(group.id)) return true;
    const param = endpointParams.find((item) => item.paramName === paramName);
    return !!param && !isEqual(parameterValue(param), group.value);
  });
  if (resolvingParameters) {
    return <WidgetParameterSelection message="Updating parameter choices…" />;
  }

  const missingParameter = endpointParams.find((param) => {
    if (param.optional !== false || ignoredParameters.has(param.paramName))
      return false;
    const value = parameterValue(param);
    return (
      value === undefined ||
      value === null ||
      (typeof value === "string" && value.trim() === "") ||
      (Array.isArray(value) && value.length === 0)
    );
  });
  if (missingParameter) {
    return (
      <WidgetParameterSelection
        message={`Choose ${missingParameter.label || missingParameter.paramName}`}
      />
    );
  }

  const endpointUrl = widget?.endpoint?.url;
  const cleanWidgetId = getCleanWidgetId(widget.widgetId, widget.connectionType);
  const widgetType = widget?.type ?? widgetFromJSON?.type;

  if (!hasAgEnterprise() && requiresAgEnterprise(widget, cleanWidgetId)) {
    return renderUnavailableWidget("@piiq/ag-enterprise/server-side-table");
  }

  if (widgetType?.startsWith("@")) {
    return renderDeclaredWidget(widgetType);
  }

  // Handle YouTube widgets - both built-in (widgetId="youtube-xxx") and backend (type="youtube")
  if (cleanWidgetId === "youtube" || widget?.type === "youtube") {
    return <Widgets.YouTube />;
  }

  if (
    cleanWidgetId.startsWith("ag_grid_file") &&
    FILE_EXTENSIONS.some((ext) => endpointUrl.endsWith(ext))
  ) {
    return endpointUrl.endsWith(".pdf") ? (
      <Widgets.PdfViewer />
    ) : endpointUrl.endsWith(".html") ? (
      <Widgets.HtmlViewer />
    ) : endpointUrl.endsWith(".txt") ||
      endpointUrl.endsWith(".md") ||
      endpointUrl.endsWith(".docx") ? (
      <Widgets.Markdown />
    ) : (
      <Widgets.ImageViewer />
    );
  }

  if (widget.connectionType === "advanced-backend" && widgetType) {
    return renderDeclaredWidget(widgetType);
  }

  const hasComponent = loadWidgetComponent(cleanWidgetId);

  if (hasComponent) return hasComponent;

  if (widgetType && widgetType !== "custom") return renderDeclaredWidget(widgetType);

  if (widget?.endpoint) {
    return (
      <Table>
        <Widgets.AgGridTable />
      </Table>
    );
  }
  return (
    <DraggableCard>
      <SearchResultsNotFound
        icon={true}
        firstMessage="Widget is not implemented yet"
        secondMessage={`ID: ${widget.widgetId}`}
      />
    </DraggableCard>
  );
}

function requiresAgEnterprise(widget: WidgetT, rendererId: string) {
  if (rendererId === "ag_chart_from_table" || rendererId === "ag_grid_sql") return true;
  if (widget.storage?.chartView?.enabled || widget.storage?.isPivotMode) return true;
  const state = widget.data?.table?.columnState?.[getStateKey(widget)];
  if (Array.isArray(state)) {
    if (
      (state as ColumnState[]).some(
        (column) => column.rowGroup || column.pivot || column.aggFunc,
      )
    )
      return true;
  } else if (state) {
    const saved = state as GridState & Partial<SavedState>;
    if (
      saved.groupColIds?.length ||
      saved.rowGroup?.groupColIds?.length ||
      saved.pivot?.pivotMode ||
      saved.pivot?.pivotColIds?.length ||
      saved.aggregation?.aggregationModel?.length
    )
      return true;
  }
  return widget.data?.table?.columnsDefs?.some(
    (column) => column.rowGroup || column.pivot || column.aggFunc || column.sparkline,
  );
}

function renderDeclaredWidget(rendererId: string) {
  const component = loadWidgetComponent(rendererId);
  if (component) return component;
  return renderUnavailableWidget(rendererId);
}

function renderUnavailableWidget(rendererId: string) {
  const state = widgetRegistry.getRendererState(rendererId);
  if (state.status === "pending") throw state.ready;
  return (
    <DraggableCard>
      <SearchResultsNotFound
        icon={true}
        firstMessage="Widget renderer unavailable"
        secondMessage={
          state.status === "failed" || state.status === "unavailable"
            ? state.message
            : ""
        }
      />
    </DraggableCard>
  );
}
