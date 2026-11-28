# Installation & Configuration

## Prerequisites

- **Node.js** v20+
- **pnpm** or **npm**

## Install Dependencies & Browser Binaries

```bash
pnpm install

# Sync Camoufox binary (default browser engine)
pnpm binary:sync          # or ./setup-camoufox.sh

# Optional: sync CloakBrowser binary (when using BROWSER_ENGINE=cloakbrowser)
pnpm binary:sync:cloakbrowser   # or ./setup-cloakbrowser.sh
```

Core dependencies include `@modelcontextprotocol/sdk`, `camoufox-js`, `cloakbrowser`, `playwright-core`, `pdf-parse`, and `node-fetch`.

## Environment Variables

| Variable | Default | Scope / Description |
| :--- | :--- | :--- |
| `BROWSER_ENGINE` | `camoufox` | Browser engine (`camoufox` \| `cloakbrowser`) read by `BrowserManager`. |
| `SEARCH_LOCALE` | `ja-JP` | Initial locale read by `src/MCPServerWrapper.js` only. |
| `DEEP_SEARCH_ENGINES` | `yahoojapan` | Default comma-separated engines for `deep_search`. |
| `DEEP_SEARCH_MAX_RESULTS` | `3` | Default results per engine for `deep_search`. |
| `DEEP_SEARCH_PARALLEL_NUM` | `5` | Default concurrent `PageParser` workers for `deep_search`. |
| `DEEP_SEARCH_TIMEOUT_MS` | `22000` | Overall wall-clock budget (ms, min `2000`) for `deep_search`. |

## Constructor Options (`SearchMCPServer`)

When instantiating `SearchMCPServer` programmatically, supported options include:
- `locale` (default `'ja-JP'`)
- `browserEngine` (`'camoufox'` | `'cloakbrowser'`)
- `headless` (default `true`)
- `blockResources` (default `true`)
- `engines`, `maxResultsPerEngine`, `parserNum`, `timeoutMs`
