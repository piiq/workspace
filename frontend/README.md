# Frontend development

OpenBB Workspace is a React + TypeScript web application for financial data visualization and analysis.

For installation and data connections, use the [quickstart](../docs/quickstart.md).

## Tech Stack

- Framework: React 18 + TypeScript
- Build Tool: Vite
- Styling: Tailwind CSS + Radix UI
- State Management: Zustand + React Query (TanStack Query)
- Tables: Perspective
- Table charts: Plotly + Canvas
- Routing: React Router
- Testing: Vitest + Playwright + MSW
- Linting/Formatting: Biome

## Project Structure

```text
src/
├── api/                    # API client functions
├── components/             # React components by domain
│   ├── AI/                 # AI/Copilot features
│   ├── Auth/               # Authentication
│   ├── Charting/           # Chart renderers and controls
│   ├── DataConnectors/     # External data sources
│   ├── ds/                 # Design system (atoms, molecules)
│   ├── General/            # Shared UI components
│   ├── Icons/              # SVG icon components
│   ├── LayoutAuth/         # Authenticated layout
│   ├── Settings/           # User settings
│   └── Widgets/            # Dashboard widgets
├── hooks/                  # Custom React hooks
├── lib/                    # Utilities and business logic
│   ├── contexts/           # React contexts
│   ├── charts/             # Table chart rendering and settings
│   ├── providers/          # Context providers
│   ├── state/              # Zustand stores
│   ├── table/              # Perspective data engines and table controls
│   └── types/              # TypeScript types
├── routes/                 # Page components
├── types/                  # Global types
└── utils/                  # Utility functions

tests/
├── unit/                   # Vitest unit tests
├── e2e/                    # Playwright E2E tests
├── table/                  # Isolated table browser tests
├── charts/                 # Isolated chart browser tests
└── mocks/                  # MSW mock handlers
```

## Documentation

| Document | Purpose |
|----------|---------|
| [TESTING.md](./TESTING.md) | Testing guide, TDD workflow, patterns |
| [REVIEW.md](./REVIEW.md) | PR review checklist |
| [AGENTS.md](../AGENTS.md) | Agent instructions |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/en/download/)
- If you are contributing code: Add [Biome](https://marketplace.visualstudio.com/items?itemName=biomejs.biome) VSCode extension.
- [Bun](https://bun.sh/)

### Installation

```bash
bun install --frozen-lockfile
```

Use `bun add`, `bun remove`, or `bun update` to change dependencies and the lockfile.

### Building and running

To preview a production build:

```bash
bun run build
```

Optional renderers use the [plugin installation guide](../docs/plugin-installation.md).

```bash
bun run preview
```

Open `http://localhost:4173`.

## Development

```bash
bun run dev
```

Open `http://localhost:1420`.

The development configuration connects to `http://localhost:8000`. Configure the backend's [frontend URL and CORS settings](../docs/deployment.md#deployment-urls-and-cors) for `http://localhost:1420`. Set `VITE_BACKEND_URL`, other API URLs, OAuth client IDs, and analytics settings for your deployment in `.env.local`. Container deployments accept these settings at startup through environment variables; see [container configuration](../docs/deployment.md).

### Adding Icons

1. Get the SVG source:

   - Option A: Export the icon from Figma - Right click on the icon and copy the SVG
   - Option B: Get the icon from [icones.js.org](https://icones.js.org/)

2. Convert the SVG to a sprite symbol:

   - [https://sprite-your-svgs.vercel.app/](https://sprite-your-svgs.vercel.app/) is recommended
   - Paste the SVG into the app
   - Choose an icon slug (e.g., 'bar-chart' for a bar chart icon). you need to make sure the slug is unique (see `app/components/sprite.svg` for existing slugs)
   - Click convert to optimize the SVG and create a symbol
   - Copy the generated symbol

3. Add to sprite file:

   - Open `app/components/sprite.svg`
   - Paste the generated symbol from step 2 inside the `<svg>` tag

4. Run the script to update the `Icon` type:

   - `bun run update-icons`

5. Use the icon:

   - Use the component with the slug name you chose:

   ```jsx
   <Icon id="bar-chart" className="w-4 h-4" />
   ```

## Special things to remember

- Use underscore-prefixed classes such as `_copy-chart-data-button` for test selectors.

## Testing

Use [frontend unit and integration testing](TESTING.md) for commands, mocks, and test conventions, and [browser tests](tests/e2e/README.md) for Playwright setup and deployment checks.

Table and chart implementation paths and renderer test commands are described in [Workspace development](../docs/development.md#tables-and-table-charts).

## Searchable backend parameters

Endpoint parameters can declare `searchParam` to fetch suggestions as the user types:

```json
{
  "paramName": "symbol",
  "type": "endpoint",
  "optionsEndpoint": "/options/symbols",
  "searchParam": "query",
  "allowCustom": true,
  "multiSelect": false
}
```

Workspace sends the search text in the named query parameter after two characters and a 250 ms debounce. The endpoint returns an array of `{ "label": "Apple Inc. (NASDAQ)", "value": "AAPL" }` objects. Results are limited to 20 displayed options and cached for five minutes. `allowCustom` enables direct entry; `multiSelect` enables comma-separated input and selections. Shared groups accept multiple values when every linked field supports them.
