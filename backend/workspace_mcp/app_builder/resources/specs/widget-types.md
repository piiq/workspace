---
title: Widget Types
uri: openbb://workspace/specs/widget-types
use_when: You are picking the widget type string for a new widget or auditing whether an existing widget uses the right type.
language_specific: false
related:
  - openbb://workspace/specs/widgets-json
  - openbb://workspace/specs/widget-parameters
  - openbb://workspace/guides/convert-endpoint-to-widget
---

# Widget Types

`type` in `widgets.json` selects the renderer. Choose it according to the response data and the user's task.

## Catalog

| Type | Use case | Endpoint returns |
|------|----------|------------------|
| `table` | Sortable/filterable rows of structured fields | JSON array of row objects |
| `ssrm_table` | Server-paged tables with grouping, filtering and aggregation | JSON object with `rowData` and `rowCount` |
| `ssrm_advanced` | Server-paged tables with an editable SQL or Python query | JSON object with `rowData` and `rowCount` |
| `chart` | Plotly visualizations with raw-data toggle | Plotly figure JSON (or rows when `raw=true`) |
| `metric` | KPI cards with label/value/delta | JSON array of metric objects |
| `markdown` | Long-form prose, generated commentary | Markdown string |
| `note` | Static or semi-static short text | Short string |
| `newsfeed` | Article and update lists with title/excerpt/body | JSON array of articles |
| `live_grid` | Real-time table with WebSocket updates | Initial rows JSON; live deltas over WS |
| `advanced_charting` | TradingView-style charting experience | TradingView UDF endpoints |
| `chart-highcharts` | Highcharts visualization | Highcharts config JSON |
| `multi_file_viewer` | File or document collection viewer | JSON describing the collection |
| `youtube` | Embedded video content | Video metadata |

> Use the exact widget type string supported by your current Workspace build. Don't invent aliases (`table_ssrm`, `tradingview_chart`, etc.).

## Choose a widget type

Walk this list before defaulting to `table`:

| Data shape | Type |
|------------|------|
| Rows of structured fields (prices, holdings, transactions) | `table` |
| Simple line / bar / area / column / pie / scatter over rows you already have | `table` with `sparkline` cells or `chartView` |
| Candlesticks/OHLC, annotated/multi-axis stock charts, custom subplots | `chart` (Plotly) |
| 3-8 KPI cards with label/value/subvalue | `metric` |
| Long-form prose, generated commentary | `markdown` |
| Articles with title + body + author + date | `newsfeed` |
| File/PDF collections with viewing UX | `multi_file_viewer` |
| Live ticker / order book / streaming | `live_grid` |
| Static instructions or disclaimers | `note` |

## Renderer guidance

- Use `table` with `sparkline` cells for per-row trends, or `data.table.chartView` for a chart over table rows. Sparklines support `line`, `bar`/`column`, and `area`. Table charts include line, bar, column, area, pie, scatter, statistical, polar and hierarchy views. Use `chart` for candlestick/OHLC figures, annotated or custom subplot layouts, or data that is not naturally row-shaped.
- Use `newsfeed` for articles with titles, excerpts, bodies and dates.
- Use `markdown` for long-form commentary.
- Use `multi_file_viewer` for document collections that users need to open and read.
- Set each parameter's `type` according to its value, such as a boolean, date or number. See `openbb://workspace/specs/widget-parameters`.

## `advanced_charting` and parameter sync

`advanced_charting` (TradingView-style) joins a symbol group through these declarations:

1. The widget exposes a hidden grouped param like:

   ```json
   { "paramName": "symbol", "type": "endpoint", "label": "Symbol",
     "optionsEndpoint": "/search_tickers", "value": "AAPL", "show": false }
   ```

2. The app-level group uses matching identity: `paramName: "symbol"`, `type: "endpointParam"`.

3. Other grouped widgets share the same `paramName` + `optionsEndpoint`.

4. The chart keeps `data.defaultSymbol` as its startup fallback.

5. The frontend bridges the group's value into TradingView's `setSymbol(...)`, which then triggers `/udf/symbols` and `/udf/history?symbol=...` on the backend.

If those conditions can't be met, prefer a regular `chart` widget.

## What this spec does not cover

- Widget-level metadata fields: see `openbb://workspace/specs/widgets-json`.
- Param types and option sources: see `openbb://workspace/specs/widget-parameters`.
- Layout coordinates and click-through wiring: see `openbb://workspace/specs/apps-json` and `openbb://workspace/specs/layout-grid`.
