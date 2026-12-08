# Browser tests

Playwright checks login settings, uploaded CSV/JSON data, connected backend widgets and apps, dashboard operations, and compiled plugins against the local application. Each scenario creates its own data. Plugin tests use the standalone example and controlled data, agent, and MCP responses without subscriptions or paid model calls. Set `PLAYWRIGHT_HOSTED_TESTS=true` to include onboarding questions and PDF export against a deployment with those features enabled.

## Run from source

Use Python 3.13, uv, Bun, Node supported by `frontend/package.json`, and a running Docker daemon. Create and activate the backend environment using [backend prerequisites](../../../backend/DEVELOPMENT_SETUP.md#prerequisites), and install dependencies using [frontend installation](../../README.md#installation). Then, from the repository root:

```bash
cd packages/plugin-sdk
bun install --frozen-lockfile --production
cd ../../frontend
bun run playwright install chromium
bun run test:e2e
```

On Linux, install Chromium's system dependencies with `bun run playwright install --with-deps chromium`.

Playwright starts the frontend at `http://127.0.0.1:1420`, the API at `http://127.0.0.1:8000`, and Redis in Docker. Temporary SQLite data is stored under `backend/.e2e/`. Reused servers must match the test settings in [playwright.config.ts](../../playwright.config.ts).

The test account is `playwright@example.com` / `WorkspaceTest123!`. CLI credentials are stored in `playwright/.cache/admin.json`, and browser authentication in `playwright/.auth/user.json`.

```bash
bun run playwright test tests/e2e/auth.spec.ts
bun run playwright test tests/e2e/data-conectors.spec.ts
bun run playwright test tests/e2e/backend-declarations.spec.ts
bun run playwright test tests/e2e/plugins.spec.ts
bun run playwright test tests/e2e --ui
```

Set `PLAYWRIGHT_FRONTEND_BUILD=true` to test a production build. Bundled plugin selection changes require the source server or another build.

## Table and chart application scenarios

Run the widget scenarios against the application servers:

```bash
bun run playwright test tests/e2e/fred-dates.spec.ts tests/e2e/cpi-chart.spec.ts tests/e2e/pivot-grouping.spec.ts
bun run playwright test tests/e2e/table-layout-header.spec.ts tests/e2e/table-overlay.spec.ts tests/e2e/header-sparklines.spec.ts
bun run playwright test tests/e2e/streaming-table.spec.ts tests/e2e/server-side-table.spec.ts tests/e2e/table-cell-actions.spec.ts tests/e2e/ai-table-artifact.spec.ts tests/e2e/tables-charts.spec.ts
```

These scenarios cover date parsing across response schemas, grouped and pivot chart state, column widths, parameter links, sparklines, menus, tooltips, pinned cells, drag selection, streaming updates, server-side requests, exports and AI-created tables.

Widget chart commands are available through Options > Chart settings > Actions. Independent chart dialogs retain their own controls. Pivot and ordinary table modes save their chart choices separately.

## Table and chart renderers

From `frontend/`, run the isolated renderer suites:

```bash
bun run test:table
bun run test:charts
```

Both suites use the Vite fixture server at `http://127.0.0.1:1421`. They exercise the real table and chart implementations without an application backend or test account. The chart suite also compares rendering against committed fixtures in `tests/charts/fixtures/`.

### Live reference comparisons

Set `WORKSPACE_REFERENCE_URL` to include comparisons against the original AG-based renderer. The reference server must provide `tests/grid-pixel-reference.html` and `tests/source-control-styles-reference.html` for table controls, and `tests/chart-integrated-reference.html` for charts. These reference pages and their AG dependencies are external to this checkout.

```bash
WORKSPACE_REFERENCE_URL=http://127.0.0.1:4179 bun run test:table
WORKSPACE_REFERENCE_URL=http://127.0.0.1:4179 bun run test:charts
```

These comparisons cover control geometry, icon sets, chart labels, axes, legends, tooltips, editor controls and gestures. Tests requiring the reference server are skipped when the URL is unset. Tests against committed fixtures run without that server. Report skipped comparisons separately from passing tests.

### Remote browsers and fixture capture

The same suites support a version-matched [remote Playwright browser server](https://playwright.dev/docs/docker#remote-connection), including Firefox on Linux:

```bash
PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:3080/ \
PW_TEST_CONNECT_EXPOSE_NETWORK='<loopback>' \
bun run test:table --browser firefox
```

Chart geometry fixtures use the original renderer's font metrics. For a different browser or operating system, capture the original renderer in that browser and pass the resulting file to the chart suite:

```bash
PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:3080/ \
PW_TEST_CONNECT_EXPOSE_NETWORK='<loopback>' \
bun tests/charts/capture-source-specialized.mjs --browser firefox --reference http://127.0.0.1:4179 --output /tmp/workspace-charts-firefox.json

WORKSPACE_CHART_SOURCE_LAYOUTS=/tmp/workspace-charts-firefox.json \
PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:3080/ \
PW_TEST_CONNECT_EXPOSE_NETWORK='<loopback>' \
bun run test:charts --browser firefox
```

Use `capture-source-specialized.mjs --stock` to capture the built-in settings-preview theme and `--tooltips` to capture tooltip content. `WORKSPACE_CHART_SOURCE_LAYOUTS` selects the main geometry fixture. `WORKSPACE_CHART_STOCK_SOURCE_LAYOUTS` selects the stock hierarchy fixture. To compare all chart families with stock defaults, run the conventional, statistical, pie, polar and specialized source tests with the stock file as `WORKSPACE_CHART_SOURCE_LAYOUTS`.

The focused captures and their fixture overrides are:

| Capture script in `tests/charts/` | Environment variable |
| --- | --- |
| `capture-source-specialized.mjs` | `WORKSPACE_CHART_SOURCE_LAYOUTS` |
| `capture-source-animation.mjs` | `WORKSPACE_CHART_ANIMATION_SOURCE_LAYOUTS` |
| `capture-source-legend.mjs` | `WORKSPACE_CHART_LEGEND_SOURCE_LAYOUTS` |
| `capture-source-figure-axes.mjs` | `WORKSPACE_CHART_SOURCE_FIGURE_AXES` |
| `capture-source-statistical-labels.mjs` | `WORKSPACE_CHART_SOURCE_RANGE_LABELS` |
| `capture-source-polar-titles.mjs` | `WORKSPACE_CHART_SOURCE_POLAR_TITLES` |
| `capture-source-continuous.mjs` | `WORKSPACE_CHART_CONTINUOUS_SOURCE_LAYOUTS` |

Each capture command accepts `--reference`, `--output` and `--browser`; `--help` describes additional options. The continuous capture's `--rect-directory` option also writes the native rectangle images used by `WORKSPACE_CHART_RECT_SOURCE_IMAGE` and `WORKSPACE_CHART_RECT_GRIDLESS_SOURCE_IMAGE`. The hierarchy, miniature and Advanced Settings fixtures can be selected with `WORKSPACE_CHART_HIERARCHY_SOURCE_LAYOUTS`, `WORKSPACE_CHART_MINIATURE_SOURCE_LAYOUTS` and `WORKSPACE_CHART_ADVANCED_SOURCE_LAYOUTS`.

## Live backend acceptance

This scenario expects an OpenBB backend with the `currency_price_historical_ecb_obb` widget and "ECB Explorer" app, plus an agent server declaring `allocator_bot` as "Allocator Bot". Replace the example URLs with servers exposing those fixtures. The scenario connects through Apps, reads EURUSD data and app/agent manifests, and checks that no agent query was sent:

```bash
PLAYWRIGHT_LIVE_BACKEND_URL=https://openbb.example.com \
PLAYWRIGHT_LIVE_AGENT_URL=https://allocator.example.com \
bun x playwright test tests/e2e/live-homelab.spec.ts
```

## Plugin loading modes

Plugin tests use bundled loading by default. Run them with runtime loading to check descriptor failures, missing entry modules and replacement bundles:

```sh
PLAYWRIGHT_PLUGIN_MODE=runtime bun run playwright test tests/e2e/plugins.spec.ts
PLAYWRIGHT_PLUGIN_MODE=runtime PLAYWRIGHT_FRONTEND_BUILD=true bun run playwright test tests/e2e/plugins.spec.ts
```

The runtime recovery scenario is skipped in bundled mode. The test that prevents a runtime selection from replacing a bundled plugin is skipped in runtime mode.

## Test server configuration

`PLAYWRIGHT_API_URL` selects the local API URL, including its listening port. `PLAYWRIGHT_REDIS_PORT` selects Redis's host port (default `16379`). `PLAYWRIGHT_EMAIL` and `PLAYWRIGHT_PASSWORD` select the test account. Source login settings disable registration, forgotten-password links, and identity providers.

## Run against a deployment

Provision a test account through the admin CLI. Set the application URL and credentials:

```bash
PLAYWRIGHT_BASE_URL=http://localhost:8080 \
PLAYWRIGHT_EMAIL=playwright@example.com \
PLAYWRIGHT_PASSWORD=WorkspaceTest123! \
bun run test:e2e
```

For application installation, use the [quickstart](../../../docs/quickstart.md) or [deployment guide](../../../docs/deployment.md). Image integration checks are covered in [development](../../../docs/development.md#test-images).

Setting `PLAYWRIGHT_BASE_URL` uses the supplied deployment and account; Playwright does not start source servers or provision accounts. For deployments with registration, password recovery, or Google login, set `PLAYWRIGHT_ALLOW_REGISTRATION=true`, `PLAYWRIGHT_ALLOW_FORGOT_PASSWORD=true`, or `PLAYWRIGHT_IDENTITY_PROVIDERS=google` to match the deployed login settings. The configuration test checks the matching controls.

Set `PLAYWRIGHT_PLUGIN_TESTS=true` to run plugin scenarios against a deployment with the basic widget example installed and external agents enabled. Selection changes run against the source server; deployment checks use the selected compiled plugin.

## Results and CI

Failure traces and screenshots are stored in `test-results/`; the HTML report is in `playwright-report/`. Run `bun run playwright show-report` to inspect it. CI uploads the report as an artifact; see the [browser-test workflow](../../../.github/workflows/frontend-browser-tests.yml) for triggers and settings.
