import {
  DataEngine,
  evaluateFormula,
  type ChartSelectionNode,
  type State,
} from "./engine";
import type { Column, Row } from "./model";
import type {
  RowNode,
  ServerSideDatasource,
  ServerSideRequest,
  WorkspaceTableApi,
} from "./types";

type Store = {
  keys: unknown[];
  count: number;
  known: boolean;
  rows: Map<number, Row>;
  children: Map<number, Store>;
};
type Entry = {
  store: Store;
  index: number;
  absolute: number;
  row?: Row;
  path: unknown[];
  group: boolean;
};
const store = (keys: unknown[] = []): Store => ({
  keys,
  count: 1,
  known: false,
  rows: new Map(),
  children: new Map(),
});
export class RemoteDataEngine extends DataEngine {
  private remoteOperations: Promise<unknown> = Promise.resolve();
  private cancellations = new Set<() => void>();
  private closed = false;
  private remoteExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.remoteOperations.then(operation, operation);
    this.remoteOperations = result.catch(() => {});
    return result;
  }
  private root = store();
  private key = "";
  private generation = 0;
  private pending = new Map<string, Promise<void>>();
  private fields: string[] = [];
  private backendRows = new Map<string, Row>();
  private workerRevision = 0;
  private syncedRevision = -1;
  private syncedGeneration = -1;
  private nodeCache?: { key: string; nodes: (RowNode & ChartSelectionNode)[] };
  private state?: State;
  datasource?: ServerSideDatasource;
  api?: WorkspaceTableApi;
  getRowWindow?: () => { first: number; last: number; focused?: number };
  displayKey(field: string) {
    return this.fields.includes(field)
      ? field
          .split(
            this.api?.getGridOption("serverSidePivotResultFieldSeparator") ??
              "_",
          )
          .join("|")
      : field;
  }
  sourceKey(field: string) {
    return (
      this.fields.find((source) => this.displayKey(source) === field) ?? field
    );
  }
  chartFieldId(state: State, field: string, pivotPath: string[] = []) {
    return this.sourceKey(
      pivotPath.length ? [...pivotPath, field].join("|") : field,
    );
  }
  private displayPaths(state: State) {
    return state.pivotMode
      ? this.fields.length
        ? this.fields.map((field) => this.displayKey(field))
        : Object.keys(state.aggregates)
      : this.columns.map((column) => column.field);
  }
  private pendingExpandedIds: string[] = [];
  restoreExpansionIds(ids: string[]) {
    this.pendingExpandedIds = [...ids];
  }
  private nativeNodeId(entry: Entry) {
    const custom = this.api?.getGridOption("getRowId");
    if (typeof custom === "function")
      return String(
        custom({
          data: entry.row,
          parentKeys: entry.store.keys,
          level: entry.store.keys.length,
        }),
      );
    const prefix = entry.store.keys
      .map((value) =>
        value == null || value === "" ? "ag-Grid-MissingKey" : String(value),
      )
      .join("-");
    return `${prefix ? prefix + "-" : ""}${entry.index}`;
  }
  expandedNodeIds(state: State) {
    return state.expandedGroups.map((key) => {
      const entry = this.entries(state).find(
        (entry) => entry.group && JSON.stringify(entry.path) === key,
      );
      return entry ? this.nativeNodeId(entry) : key;
    });
  }
  private async restoreExpansions(state: State) {
    const pending = new Set([
      ...this.pendingExpandedIds,
      ...state.expandedGroups,
    ]);
    let progress = true;
    while (progress && pending.size) {
      progress = false;
      for (const id of pending) {
        const entry = this.entries(state).find(
          (entry) =>
            entry.group &&
            (this.nativeNodeId(entry) === id ||
              JSON.stringify(entry.path) === id ||
              `row-group-${entry.path.map((value, index) => `${state.group[index]}-${value ?? "null"}`).join("-")}` ===
                id),
        );
        if (!entry) continue;
        const key = JSON.stringify(entry.path);
        if (!state.expandedGroups.includes(key)) state.expandedGroups.push(key);
        let child = entry.store.children.get(entry.index);
        if (!child) {
          child = store(entry.path);
          entry.store.children.set(entry.index, child);
        }
        if (!child.known && !child.rows.size)
          await this.fetchStore(child, 0, this.blockSize, state);
        pending.delete(id);
        progress = true;
      }
    }
    this.pendingExpandedIds = [...pending];
  }
  blockSize = 100;
  constructor(columns: Column[]) {
    super([], columns, true);
  }
  async initialize() {
    return this.remoteExclusive(async () => {
      await super.initialize();
      this.view = await this.table.view({ columns: ["__psp_id__"] });
    });
  }
  setDatasource(datasource: ServerSideDatasource | undefined) {
    if (this.datasource !== datasource) {
      this.datasource?.destroy?.();
      this.datasource = datasource;
      this.refresh();
    }
  }
  refresh() {
    this.generation++;
    this.key = "";
    this.root = store();
    this.pending.clear();
    this.backendRows.clear();
    this.fields = [];
    this.total = 0;
    this.rawTotal = 0;
    this.workerRevision++;
    this.revision++;
  }
  private configure(state: State) {
    this.state = state;
    const request = this.request(state, 0, this.blockSize),
      key = JSON.stringify({ ...request, startRow: 0, endRow: 0 });
    if (this.key && this.key !== key) this.refresh();
    this.key = key;
  }
  private countEntries(state: State, current = this.root): number {
    let count = current.count;
    for (const [index, child] of current.children) {
      const source = current.rows.get(index),
        field = state.group[current.keys.length],
        path = [...current.keys, source?.[field]];
      if (state.expandedGroups.includes(JSON.stringify(path)))
        count += this.countEntries(state, child);
    }
    return count;
  }
  private entries(
    state: State,
    start = 0,
    end = Infinity,
    loadedOnly = true,
  ): Entry[] {
    const result: Entry[] = [],
      visit = (current: Store, offset: number) => {
        let cursor = 0,
          position = offset;
        const expanded = [...current.children.entries()]
          .filter(([index]) =>
            state.expandedGroups.includes(
              JSON.stringify([
                ...current.keys,
                current.rows.get(index)?.[state.group[current.keys.length]],
              ]),
            ),
          )
          .sort(([a], [b]) => a - b);
        const append = (first: number, last: number) => {
          const firstVisible = Math.max(first, start - position + cursor),
            lastVisible = Math.min(last, end - position + cursor);
          if (lastVisible <= firstVisible) return;
          const indices = loadedOnly
            ? [...current.rows.keys()]
                .filter((index) => index >= firstVisible && index < lastVisible)
                .sort((a, b) => a - b)
            : Array.from(
                { length: lastVisible - firstVisible },
                (_, index) => firstVisible + index,
              );
          for (const index of indices) {
            const row = current.rows.get(index),
              group = current.keys.length < state.group.length,
              path = group
                ? [...current.keys, row?.[state.group[current.keys.length]]]
                : [...current.keys, index];
            result.push({
              store: current,
              index,
              absolute: position + index - cursor,
              row,
              path,
              group,
            });
          }
        };
        for (const [index, child] of expanded) {
          append(cursor, index + 1);
          position += index + 1 - cursor;
          cursor = index + 1;
          const childCount = this.countEntries(state, child);
          if (position < end && position + childCount > start)
            visit(child, position);
          position += childCount;
        }
        append(cursor, current.count);
      };
    visit(this.root, 0);
    return result;
  }
  private materialize(entry: Entry, state: State): Row {
    const row: Row = { ...(entry.row ?? {}) },
      path = entry.path;
    if (!entry.row)
      Object.defineProperty(row, "__tablePending", { value: true });
    if (state.pivotMode)
      for (const field of this.fields) row[this.displayKey(field)] = row[field];
    if (state.group.length) row.__ROW_PATH__ = path;
    if (!state.pivotMode)
      for (const formula of state.formulas)
        if (!Object.hasOwn(row, formula.name))
          row[formula.name] = evaluateFormula(
            formula,
            row,
            this.columns,
            state.formulas,
          );
    const id = `remote:${JSON.stringify(entry.store.keys)}:${entry.index}`;
    Object.defineProperty(row, "__tableRowId", { value: id });
    Object.defineProperty(row, "__tableNodeId", {
      value: this.nativeNodeId(entry),
    });
    if (entry.row) Object.defineProperty(row, "__source", { value: entry.row });
    return row;
  }
  private cacheLimit() {
    const limit = this.api?.getGridOption("maxBlocksInCache");
    return typeof limit === "number" && limit >= 0 ? limit : undefined;
  }
  private limitRequestedBlocks(
    entries: Entry[],
    needed: Map<Store, Set<number>>,
    start: number,
    end: number,
  ) {
    const limit = this.cacheLimit();
    if (limit === undefined) return;
    const window = this.getRowWindow?.() ?? { first: start, last: end - 1 },
      midpoint = (window.first + window.last) / 2;
    for (const [current, missing] of needed) {
      const distances = new Map<number, number>(),
        visible = new Set<number>();
      for (const entry of entries) {
        if (entry.store !== current) continue;
        const block = Math.floor(entry.index / this.blockSize) * this.blockSize;
        distances.set(
          block,
          Math.min(
            distances.get(block) ?? Infinity,
            Math.abs(entry.absolute - midpoint),
          ),
        );
        if (entry.absolute >= window.first && entry.absolute <= window.last)
          visible.add(block);
      }
      const wanted = new Set(
        [...distances.keys()]
          .sort(
            (a, b) =>
              Number(visible.has(b)) - Number(visible.has(a)) ||
              distances.get(a)! - distances.get(b)!,
          )
          .slice(0, Math.max(limit, visible.size)),
      );
      for (const block of missing)
        if (!wanted.has(block)) missing.delete(block);
    }
  }
  private purgeExcessRows(state: State, start: number, end: number) {
    const limit = this.cacheLimit();
    if (limit === undefined) return;
    const window = this.getRowWindow?.() ?? { first: start, last: end - 1 },
      midpoint = (window.first + window.last) / 2,
      byStore = new Map<Store, Entry[]>();
    for (const entry of this.entries(state)) {
      const entries = byStore.get(entry.store) ?? [];
      entries.push(entry);
      byStore.set(entry.store, entries);
    }
    let removed = false;
    const discardStore = (current: Store) => {
      for (const index of current.rows.keys())
        this.backendRows.delete(
          `remote:${JSON.stringify(current.keys)}:${index}`,
        );
      for (const child of current.children.values()) discardStore(child);
    };
    for (const [current, entries] of byStore) {
      const blocks = new Map<number, Entry[]>(),
        visible = new Set<number>();
      for (const entry of entries) {
        const block = Math.floor(entry.index / this.blockSize) * this.blockSize,
          rows = blocks.get(block) ?? [];
        rows.push(entry);
        blocks.set(block, rows);
        if (entry.absolute >= window.first && entry.absolute <= window.last)
          visible.add(block);
      }
      const count = blocks.size - Math.max(limit, visible.size);
      if (count <= 0) continue;
      const protectedRow = (entry: Entry) =>
        (entry.group &&
          state.expandedGroups.includes(JSON.stringify(entry.path))) ||
        entry.absolute === window.focused ||
        (this.api?.getGridOption("groupAllowUnbalanced") &&
          entry.group &&
          entry.path.at(-1) === "");
      const distance = (rows: Entry[]) =>
        Math.min(
          Math.abs(rows[0].absolute - midpoint),
          Math.abs(rows.at(-1)!.absolute - midpoint),
        );
      const candidates = [...blocks.entries()]
        .filter(
          ([block, rows]) =>
            !visible.has(block) && rows.some((entry) => !protectedRow(entry)),
        )
        .sort(([a], [b]) => a - b)
        .sort(([, a], [, b]) => distance(b) - distance(a));
      for (const [, rows] of candidates.slice(0, count))
        for (const entry of rows) {
          if (protectedRow(entry)) continue;
          current.rows.delete(entry.index);
          this.backendRows.delete(
            `remote:${JSON.stringify(current.keys)}:${entry.index}`,
          );
          const child = current.children.get(entry.index);
          if (child) discardStore(child);
          current.children.delete(entry.index);
          removed = true;
        }
    }
    if (removed) {
      this.syncedGeneration = -1;
      this.workerRevision++;
    }
  }
  private async fetchStore(
    current: Store,
    start: number,
    end: number,
    state: State,
  ) {
    if (!this.datasource || !this.api)
      throw new Error("The table datasource is not configured.");
    const id = `${JSON.stringify(current.keys)}:${start}:${end}`,
      existing = this.pending.get(id);
    if (existing) return existing;
    const generation = this.generation,
      request = {
        ...this.request(state, start, end),
        groupKeys: current.keys.map((value) =>
          value == null ? "" : String(value),
        ),
      };
    const promise = new Promise<void>((resolve, reject) => {
      let complete = false;
      const cancel = () => finish();
      this.cancellations.add(cancel);
      const finish = (error?: unknown) => {
        if (complete) return;
        complete = true;
        this.cancellations.delete(cancel);
        error ? reject(error) : resolve();
      };
      try {
        Promise.resolve(
          this.datasource!.getRows({
            api: this.api!,
            request: request as ServerSideRequest,
            parentNode: {
              key: current.keys.at(-1),
              level: current.keys.length - 1,
              group: true,
              rowIndex: null,
              setExpanded: (expanded: boolean) => {
                const entry = this.entries(state).find(
                  (entry) =>
                    JSON.stringify(entry.path) === JSON.stringify(current.keys),
                );
                if (entry)
                  void this.toggleGroup(state, entry.absolute, expanded).then(
                    () => this.api?.refreshServerSide({ purge: false }),
                  );
              },
            } as RowNode,
            success: (response) => {
              if (generation !== this.generation) {
                finish();
                return;
              }
              const rows = response.rowData ?? [];
              for (const [offset, source] of rows.entries()) {
                const index = start + offset,
                  id = `remote:${JSON.stringify(current.keys)}:${index}`;
                Object.defineProperty(source, "__tableRowId", {
                  value: id,
                  configurable: true,
                });
                current.rows.set(index, source);
                this.backendRows.set(id, source);
              }
              if (
                Number.isFinite(response.rowCount) &&
                response.rowCount! >= 0
              ) {
                current.count = response.rowCount!;
                current.known = true;
              } else if (rows.length < end - start) {
                current.count = start + rows.length;
                current.known = true;
              } else current.count = Math.max(current.count, end + 1);
              if (response.pivotResultFields)
                this.fields = response.pivotResultFields;
              this.workerRevision++;
              this.revision++;
              finish();
            },
            fail: () =>
              finish(new Error("The data source could not load table rows.")),
          }),
        ).catch(finish);
      } catch (error) {
        finish(error);
      }
    }).finally(() => {
      if (this.pending.get(id) === promise) this.pending.delete(id);
    });
    this.pending.set(id, promise);
    return promise;
  }
  private async syncWorker() {
    if (this.syncedRevision === this.workerRevision) return;
    const rows = [...this.backendRows.values()],
      schema = await this.table.schema(),
      missing = this.columns.some(
        (column) =>
          (!column.field.startsWith("formula_") ||
            typeof (column as any).valueGetter !== "string") &&
          (!(column.field in schema) || schema[column.field] !== column.type),
      );
    if (missing || this.syncedGeneration !== this.generation) {
      await super.replace(rows, this.columns);
      this.view = await this.table.view({ columns: ["__psp_id__"] });
      this.syncedGeneration = this.generation;
    } else await super.update(rows);
    this.syncedRevision = this.workerRevision;
  }
  async describe(state: State) {
    return this.remoteExclusive(async () => {
      this.configure(state);
      if (!this.root.known && !this.root.rows.size)
        await this.fetchStore(this.root, 0, this.blockSize, state);
      await this.restoreExpansions(state);
      await this.syncWorker();
      const count = this.countEntries(state);
      this.total = count;
      this.rawTotal = this.root.count;
      return {
        paths: this.displayPaths(state),
        total: count,
      };
    });
  }
  async viewport(state: State, start: number, end: number) {
    return this.remoteExclusive(async () => {
      this.configure(state);
      if (!this.root.rows.size && !this.root.known)
        await this.fetchStore(this.root, 0, this.blockSize, state);
      let entries = this.entries(state, start, end, false);
      const needed = new Map<Store, Set<number>>();
      for (const entry of entries)
        if (!entry.row) {
          const blocks = needed.get(entry.store) ?? new Set<number>();
          blocks.add(Math.floor(entry.index / this.blockSize) * this.blockSize);
          needed.set(entry.store, blocks);
        }
      this.limitRequestedBlocks(entries, needed, start, end);
      await Promise.all(
        [...needed].flatMap(([current, blocks]) =>
          [...blocks].map((first) =>
            this.fetchStore(
              current,
              first,
              Math.min(
                current.known ? current.count : Infinity,
                first + this.blockSize,
              ),
              state,
            ),
          ),
        ),
      );
      this.purgeExcessRows(state, start, end);
      await this.syncWorker();
      entries = this.entries(state, start, end, false);
      this.total = this.countEntries(state);
      this.rawTotal = this.root.count;
      return {
        rows: entries.map((entry) => this.materialize(entry, state)),
        paths: this.displayPaths(state),
        total: this.total,
      };
    });
  }
  async toggleGroup(state: State, index: number, expand: boolean) {
    return this.remoteExclusive(async () => {
      const entry = this.entries(state, index, index + 1, false)[0];
      if (!entry?.group) return;
      const key = JSON.stringify(entry.path);
      state.expandedGroups = state.expandedGroups.filter(
        (value) => value !== key,
      );
      if (expand) {
        state.expandedGroups.push(key);
        let child = entry.store.children.get(entry.index);
        if (!child) {
          child = store(entry.path);
          entry.store.children.set(entry.index, child);
        }
        if (!child.rows.size && !child.known)
          await this.fetchStore(child, 0, this.blockSize, state);
      }
      this.total = this.countEntries(state);
      this.revision++;
    });
  }
  async setDepth(state: State, depth: number) {
    if (!depth) {
      state.expandedGroups = [];
      this.total = this.countEntries(state);
      return;
    }
    while (true) {
      const entry = this.entries(state).find(
        (entry) =>
          entry.group &&
          entry.path.length <= depth &&
          !state.expandedGroups.includes(JSON.stringify(entry.path)),
      );
      if (!entry) return;
      await this.toggleGroup(state, entry.absolute, true);
    }
  }
  rowAt(index: number, state = this.state) {
    if (!state) return;
    const entry = this.entries(state, index, index + 1, false)[0];
    return entry?.row ? this.materialize(entry, state) : undefined;
  }
  cachedRows(state = this.state) {
    return state
      ? this.entries(state)
          .filter((entry) => entry.row)
          .map((entry) => ({
            index: entry.absolute,
            row: this.materialize(entry, state),
          }))
      : [];
  }
  async visibleData(state: State) {
    this.configure(state);
    const rows: Row[] = new Array(this.countEntries(state));
    for (const entry of this.entries(state))
      rows[entry.absolute] = this.materialize(entry, state);
    return rows;
  }
  async rawData(_state: State) {
    return [...this.backendRows.values()];
  }
  async export(state: State) {
    return this.entries(state)
      .filter((entry) => entry.row)
      .map((entry) => this.materialize(entry, state));
  }
  cachedNodes(state: State): (RowNode & ChartSelectionNode)[] {
    const key = JSON.stringify([
      this.revision,
      this.workerRevision,
      state.group,
      state.expandedGroups,
    ]);
    if (this.nodeCache?.key === key) return this.nodeCache.nodes;
    const root: any = {
        group: true,
        displayed: false,
        expanded: true,
        rowIndex: null,
        level: -1,
        childrenAfterFilter: [],
      },
      byPath = new Map<string, any>([["[]", root]]),
      nodes: any[] = [];
    for (const entry of this.entries(state)) {
      if (!entry.row) continue;
      const field = entry.group
          ? state.group[entry.store.keys.length]
          : undefined,
        parent = byPath.get(JSON.stringify(entry.store.keys)) ?? root,
        node: any = {
          id: this.nativeNodeId(entry),
          data: entry.row,
          groupData:
            entry.group && field
              ? { [`ag-Grid-AutoColumn-${field}`]: entry.path.at(-1) }
              : undefined,
          group: entry.group,
          displayed: true,
          expanded: state.expandedGroups.includes(JSON.stringify(entry.path)),
          rowIndex: entry.absolute,
          level: entry.store.keys.length,
          key: entry.group ? entry.path.at(-1) : undefined,
          field,
          groupValue: entry.group ? entry.path.at(-1) : undefined,
          path: entry.path,
          rowGroupColumn: field ? this.api?.getColumn(field) : undefined,
          setExpanded: (expanded: boolean) => {
            void this.toggleGroup(state, entry.absolute, expanded).then(() =>
              this.api?.refreshServerSide({ purge: false }),
            );
          },
          parent,
          ...(entry.group ? { childrenAfterFilter: [] } : {}),
        };
      parent.childrenAfterFilter?.push(node);
      if (entry.group) byPath.set(JSON.stringify(entry.path), node);
      nodes.push(node);
    }
    this.nodeCache = { key, nodes };
    return nodes;
  }
  async chartSelectionNodes(state: State) {
    return this.cachedNodes(state);
  }
  async chartProjection(
    state: State,
    _displayed?: any,
    range?: { startRow: number; endRow: number },
  ) {
    const selected = this.entries(
        state,
        range ? Math.min(range.startRow, range.endRow) : 0,
        range ? Math.max(range.startRow, range.endRow) + 1 : Infinity,
      ),
      entries = selected.filter(
        (entry) =>
          entry.row &&
          !state.expandedGroups.includes(JSON.stringify(entry.path)),
      ),
      pivotColumns = this.fields.map((field) => {
        const parts = this.displayKey(field).split("|"),
          base = this.columns.find((column) => column.field === parts.at(-1)),
          label = [...parts.slice(0, -1), base?.label ?? parts.at(-1)!].join(
            " - ",
          );
        return {
          ...base,
          field,
          label,
          headerName: label,
          width: base?.width ?? 200,
          type: base?.type ?? "float",
          cellDataType: base?.cellDataType ?? "number",
          chartDataType: "series",
        } as Column;
      }),
      columns = state.pivotMode
        ? pivotColumns
        : this.columns.map((column) => ({
            ...column,
            headerName: column.label,
          })),
      series = state.chartSeriesExplicit
        ? (state.chartSeries ?? []).map((field) => this.sourceKey(field))
        : state.pivotMode
          ? this.fields
          : this.columns
              .filter((column) => column.chartDataType === "series")
              .map((column) => column.field);
    if (!state.group.length) {
      const category = state.chartCategoryExplicit
        ? state.chartCategory
        : state.pivotMode
          ? "AG-GRID-DEFAULT-CATEGORY"
          : state.chartCategory;
      return {
        data: entries.map((entry, index) => ({
          ...this.materialize(entry, state),
          ...(category === "AG-GRID-DEFAULT-CATEGORY"
            ? { [category]: index + 1 }
            : {}),
        })),
        category,
        series,
        columns,
      };
    }
    const category =
        state.chartCategoryExplicit &&
        state.chartCategory &&
        state.chartCategory !== "__ROW_PATH__"
          ? state.chartCategory
          : `ag-Grid-AutoColumn-${state.group[0]}`,
      values = new Map<string, any>(),
      data = entries.map((entry, index) => {
        const path = entry.group ? entry.path : entry.store.keys,
          labels = path.map((value) => (value == null ? " " : String(value))),
          token = JSON.stringify(labels);
        let wrapped = values.get(token);
        if (!wrapped) {
          wrapped = {
            id: index,
            value: labels,
            toString: () => labels.join(" - "),
          };
          values.set(token, wrapped);
        }
        return { ...this.materialize(entry, state), [category]: wrapped };
      });
    return {
      data,
      category,
      series,
      columns: [
        {
          field: category,
          label: "Group",
          headerName: "Group",
          type: "string",
          width: 200,
          chartDataType: "category",
        } as any,
        ...columns,
      ],
      groupedCategory: true,
      categories: [category],
    };
  }
  async chartData(state: State, rows?: Row[]) {
    return rows ?? (await this.chartProjection(state)).data;
  }
  async dispose() {
    if (this.closed) return;
    this.closed = true;
    this.generation++;
    for (const cancel of this.cancellations) cancel();
    this.datasource?.destroy?.();
    await this.remoteExclusive(() => super.dispose());
  }
}
