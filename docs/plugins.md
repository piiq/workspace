# Plugin development

For runtime serving and build-time preparation, see [plugin installation](plugin-installation.md).

`packages/plugin-sdk/` provides `@piiq/workspace-plugin-sdk`. Import paths use that name regardless of where the package was downloaded. The frontend uses it as a local Bun dependency. External projects can install it from a [GitHub release tarball](#developing-a-plugin).

Install frontend dependencies using the [frontend development guide](../frontend/README.md#installation) before typechecking or testing. Unit tests also require the plugin SDK runtime and example dependencies described under [Developing a plugin](#developing-a-plugin). Plugin projects use the package without importing Workspace source files or stores.

## Registration

Use `definePlugin(packageJson, declarations)` to take the plugin name and version from its `package.json`. Declare renderer metadata and components together: `name`, `title`, optional `description`, `kind` (`content` or `table`), input/parameter/state JSON schemas, and optional capability names. `createPluginDescriptor(plugin, { entry, assets, styles })` produces serializable metadata from those declarations.

`kind: "table"` describes a renderer's content. Plugin renderers manage their own table state or use `host.ui.RawDataTable` for Workspace's table controls. Backend `widgets.json` declarations reference renderers through `type`.

Plugin IDs use the scoped package name from `package.json`, such as `@piiq/tradingview`. Scope, package, local renderer, and capability names use lowercase kebab-case. A renderer named `chart` becomes `@piiq/tradingview/chart`. Built-in widget types include `table`, `ssrm_table`, `ssrm_advanced` and `metric`.

An entry module's `register(api)` function calls `api.registerPlugin(plugin)`. Both loading modes use that API and the same registry. The API supports `apiVersion: 1`; incompatible descriptors and duplicate registrations are rejected. A local renderer name can appear in different plugins because its qualified ID includes the package name.

Optional `setup(host)` finishes before the plugin's renderers become available. Await registration before creating a dependent widget. `resolveRenderer(id)` waits for pending registration and returns a ready renderer or an actionable failure/unavailability message. Failed setup leaves unrelated renderers available. Registration promises reject on failure.

## Widget renderer IDs

Backend `widgets.json` entries select a renderer with `type: "@scope/package/renderer"`. Widget Builder and backend metadata accept qualified IDs without requiring the plugin to be installed. An explicit `type` takes precedence over `defaultViz`; creating, saving, and reopening a widget preserves its renderer ID, parameters, and saved state.

Workspace mounts the renderer after linked endpoint parameter choices resolve. An endpoint parameter with `optional: false` must have a selected value; an empty selection displays the parameter controls without mounting the renderer.

Standalone widgets clear dependent selections before executing changed parameters, restoring valid selections or explicit option defaults after the choices load.

Missing, incompatible, or failed plugins display an actionable message on the affected widget. Other widgets remain usable. Installing the renderer makes a mounted widget render its saved definition without substituting a table or rewriting its ID.

Backend widgets select these renderers:

| Widget type | Renderer |
| --- | --- |
| `table` | Built-in table |
| `ssrm_table` | Built-in server-side table |
| `ssrm_advanced` | Built-in server-side query editor |
| `charting`, `advanced_charting` | `@piiq/tradingview/chart` |
| `chart-highcharts` | `@piiq/highcharts/chart` |

A renderer registered under the saved ID takes precedence over its binding. An absent plugin does not invalidate a saved definition.

Plugin authors choose package and renderer names, then use their qualified IDs in widget declarations, such as `@example/metrics/table`.

## Host interfaces

`api.host` provides the application's React, ReactDOM, ReactDOM client, and JSX runtime. Plugins use these React instances to share the application's hooks. `host.useTheme()` follows the application's light/dark theme. The host interfaces are independent of table and chart libraries.

`host.ui` provides Button, Icon, Tooltip, WidgetShell, and RawDataTable. Wrap them in a React Suspense boundary. WidgetShell provides the draggable card, loading/error display, parameter controls, agent data access, CSV/XLSX downloads for array data, and a `toolbar` slot. Render plugin content as its children. Use RawDataTable to display an array with Workspace's table controls.

WidgetShell hides its content and shows the host's loading indicator while its widget is being resized.

Renderer declarations can include a Toolbar component. The host provides these hooks inside a widget's renderer:

- `useWidgetContext()` returns the widget instance ID, renderer ID, endpoint configuration, parameters, `options` from the widget's `data` field, saved plugin state, and reactive theme. `setParameters()` merges parameter values into the widget's stored parameters; `setState()` merges values into `storage.pluginState`. Both persist through the host's widget update path.
- `useWidgetData<Data>(options?)` uses the application's fetcher, authentication, query cache, and refresh handling. Endpoint query values, optional `options.query`, and stored parameters merge in that order. Stored parameters take precedence; change them with `setParameters()`. It preserves endpoint headers and method, applies the widget's `data.dataKey`, and returns data, loading/fetching/error state, refresh time, and `refetch()`. Options support POST bodies, text responses, and disabling the query.
- `useChartData<Data>()` supplies chart payloads and the shared raw-data toggle. It merges endpoint query values and stored parameters, then sets `theme` to the current application theme. A declaration's `raw` flag enables the toggle; `storage.rawDataView` saves the selected view. Raw requests force `raw: true` and unwrap `results`. The result includes the active payload, `showTable`, `toggle`, loading/error state, and refresh time. Put `toggle` in WidgetShell's toolbar and render RawDataTable when `showTable` is true. `refetch()` resolves to the refreshed active payload for immediate lifecycle exports. The host interface declares this hook as optional; a plugin that requires it must check availability and report an unsupported host. Chart requests use the widget's `staleTime` or 15 minutes; raw requests use zero stale time.
- `useWidgetDataExport({ data, enabled, lastUpdated, ... })` publishes data and widget metadata for agents independently of an active chat. It records columns and the parameters used for the response. The component using the hook decides whether to include the widget in a Copilot conversation. WidgetShell publishes its `data` prop through the same hook. Use one publication path for a given payload.
- `useWidgetLifecycle({ refresh, exportData?, dispose? })` registers callbacks for the mounted instance. `refresh` can use the data hook's `refetch`. `exportData` returns `{ data, columns? }` for agent requests; without that callback, requests use published data. Callbacks follow renderer updates and are removed on unmount, which also calls `dispose`. Native widget callbacks are separate from the iframe bridge. Backend widget requests with matching parameters use the export callback; requests with different parameters fetch the endpoint. Destructive MCP tools refresh matching mounted widgets using the backend's existing `mcp_tool` mapping. A refresh failure reports a widget error while preserving the tool result.

## Built-in tables and charts

Workspace supplies its table and table-chart renderers directly. Client-side data operations use Perspective, and server-side tables send queries to their backend. Chart views use Plotly and Canvas. See [table and chart development](development.md#tables-and-table-charts) for implementation paths and test commands.

Plugins declare renderer capabilities as string metadata, such as `refresh` and `data-export`. The SDK exposes data, lifecycle and UI interfaces. Use `host.ui.RawDataTable` when a plugin needs Workspace's table controls.

The plugin builder rejects AG Grid and AG Charts imports.

## Configuration files

| File | Contents |
| --- | --- |
| `plugins.json` | Administrator selection: `plugins` entries with a loading `mode` and source or descriptor URL. It does not repeat renderer metadata. |
| `plugin.json` | Generated descriptor: package name/version, API version, renderer metadata, entry module, and asset paths. |
| `entry.js` | Browser module exporting `register(api)`. |

Selection formats and source choices are documented in [plugin installation](plugin-installation.md). Application flags are defined in `frontend/src/lib/runtimeConfigSchema.ts`.

Keep each plugin's dependencies and lockfile in its repository, and generated files in its build output.

## Developing a plugin

Import `buildPlugin()` from `@piiq/workspace-plugin-sdk/build` to compile a plugin with Bun. It accepts these options:

| Option | Purpose |
| --- | --- |
| `root` | Plugin project directory. Defaults to the working directory. |
| `entry` | Definition module, relative to the project directory. |
| `outdir` | Output directory. Defaults to `dist` inside the project. Accepts a project-relative or absolute path. |
| `define` | Expressions substituted during bundling, such as a license key. |
| `assets` | Files or directories to copy, relative to the project directory. |
| `styles` | CSS assets to load into the Workspace page. Defaults to all CSS assets. |

The helper replaces the output directory's contents with `plugin.json`, `entry.js`, and assets. It returns the validated descriptor. Use a dedicated output directory outside source and copied assets. Keep build output and `node_modules/` ignored in each plugin repository.

For `define`, pass expressions such as `{ LICENSE_KEY: JSON.stringify(key) }`. The helper imports the definition module to generate its descriptor before substituting these expressions. Reference these constants inside `setup()` or renderer functions so the import can run without their values.

The generated descriptor lists copied files in `assets` and page stylesheets in `styles`. Set `styles` to select which CSS assets load into the Workspace page. Use `styles: []` for libraries that load their own CSS inside an iframe.

Default-export a `PluginDefinition` created with `definePlugin(packageJson, declarations)` from the entry module. Its name/version must match `package.json`. Put browser initialization in `setup(host)` or the renderer component. Install dependencies and run the plugin's TypeScript check before building.

Plugins import `react`, `react-dom`, `react-dom/client`, and `react/jsx-runtime` from the host. Other dependencies are bundled from the plugin project.

Copied assets keep their project-relative paths under the output directory. Imported assets receive generated names. Use `new URL(assetPath, import.meta.url)` for URLs relative to `entry.js`, or resolve descriptor asset paths relative to `plugin.json`.

Build the [basic widget example](../examples/plugins/basic-widget/) from the Workspace root. Install the local plugin SDK's runtime dependencies first:

```sh
cd packages/plugin-sdk
bun install --frozen-lockfile --production
cd ../../examples/plugins/basic-widget
bun install --frozen-lockfile
bun run typecheck
bun run build
```

To build a definition module from the Workspace root:

```sh
bun scripts/build-plugin.ts --path examples/plugins/basic-widget --asset assets
bun scripts/build-plugin.ts --help
```

`--entry` selects a module other than `src/index.tsx`; repeat `--asset` for multiple files or directories. Plugin projects can call the SDK helper from their own build scripts without this command.

For a project outside this checkout, install the [latest plugin SDK tarball](https://github.com/piiq/workspace/releases/latest/download/workspace-plugin-sdk.tgz). For local SDK development, use the `packages/plugin-sdk/` path or a tarball produced by `bun pm pack` there. See [SDK releases](maintaining.md#plugin-sdk-releases) for dependency updates.

## Development configuration

`VITE_RUNTIME_PLUGINS_ENABLED` and `VITE_PLUGINS_MANIFEST_URL` in `frontend/.env` are development/build fallbacks. For a frontend built with `bun run build:runtime` and served outside a container, set `plugins.runtimeEnabled` and `plugins.manifestUrl` in the deployed `config.js`. Container settings and installation commands are in [plugin installation](plugin-installation.md).
