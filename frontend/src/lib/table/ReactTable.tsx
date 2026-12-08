import {
  createElement,
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { WorkspaceTableController } from "./controller";
import {
  TableCellPortalOutlet,
  TableCellPortals,
  registerTableCellPortals,
} from "./grid-source-cells";
import "./table.css";
import { applyTableTheme, defaultTheme, type TableTheme } from "./theme";
import type { TableOptions, TableRef } from "./types";
export const PerspectiveTable = forwardRef<TableRef, TableOptions>(
  function PerspectiveTable(props, ref) {
    const host = useRef<HTMLDivElement>(null),
      controller = useRef<WorkspaceTableController>(),
      portals = useRef(new TableCellPortals()),
      [api, setApi] = useState<WorkspaceTableController>(),
      [panels, setPanels] = useState<
        { component: any; props: any; host: HTMLElement }[]
      >([]),
      first = useRef(true);
    useImperativeHandle(ref, () => ({ api: controller.current! }), [api]);
    useLayoutEffect(() => {
      const element = host.current!,
        table = new WorkspaceTableController(
          element,
          props,
          (component, params, host) => {
            setPanels((previous) => {
              const current = previous.find((panel) => panel.host === host);
              if (current?.component === component) return previous;
              return [
                ...previous.filter((panel) => panel.host !== host),
                { component, props: params, host },
              ];
            });
          },
        );
      controller.current = table;
      portals.current.api = table;
      const unregister = registerTableCellPortals(
        table.grid.el,
        portals.current,
      );
      setApi(table);
      return () => {
        unregister();
        table.destroy();
      };
    }, []);
    useLayoutEffect(() => {
      if (!host.current) return;
      const theme: TableTheme = props.theme?.params
        ? props.theme
        : defaultTheme(
            document.documentElement.classList.contains("dark")
              ? "dark"
              : "light",
          );
      return applyTableTheme(host.current, theme);
    }, [props.theme]);
    useLayoutEffect(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      const updates = { ...props };
      delete updates.initialState;
      controller.current?.updateGridOptions(updates);
    }, [
      props.rowData,
      props.columnDefs,
      props.serverSideDatasource,
      props.pagination,
      props.paginationPageSize,
      props.pivotMode,
      props.loading,
      props.sideBar,
      props.rowHeight,
      props.headerHeight,
      props.context,
      props.theme,
    ]);
    return (
      <>
        <div ref={host} className={props.className} style={props.style} />
        <TableCellPortalOutlet portals={portals.current} />
        {panels.map((panel) =>
          createPortal(createElement(panel.component, panel.props), panel.host),
        )}
      </>
    );
  },
);
