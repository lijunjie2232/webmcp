# WebMCP

[![日本語](https://img.shields.io/badge/README-日本語-blue)](./README.md)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](./LICENSE)

**WebMCP** is a Model Context Protocol (MCP) web search and page-parsing server powered by **Camoufox** (default, Firefox-based) and **CloakBrowser** (Chromium-based). It supports Google, Bing, DuckDuckGo, and Yahoo! Japan with automatic engine fallback, deep search, and HTML (Markdown link-preserving) / PDF content extraction.

## Key Features

- **Multi-Engine Search**: Supports `yahoojapan` (MCP default), `google`, `bing`, and `duckduckgo`, with automatic cross-engine fallback when a single-engine search fails or returns zero results.
- **Deep Search (`deep_search`)**: Parallel multi-engine search, URL normalization/deduplication, relevance ranking, and concurrent `PageParser` extraction (default 5 workers, 22,000ms wall-clock budget).
- **URL & PDF Parsing (`parse_url`)**: Semantic main-content extraction preserving inline Markdown links, resource blocking, and PDF extraction via `pdf-parse`.
- **Configurable Browser Engine (`BROWSER_ENGINE`)**: Defaults to `camoufox`; set `BROWSER_ENGINE=cloakbrowser` for CloakBrowser. Shares a singleton browser instance across contexts to minimize overhead.
- **Locale Normalization**: Automatically normalizes short locale tags (`ja` → `ja-JP`, `en` → `en-US`, etc.) to BCP-47 tags.

## Quick Start

```bash
pnpm install

# Sync Camoufox browser binary (default engine)
pnpm binary:sync          # or ./setup-camoufox.sh

# Optional: sync CloakBrowser binary
pnpm binary:sync:cloakbrowser   # or ./setup-cloakbrowser.sh
```

## Running the Server

### MCP Server (stdio)

```bash
# 1. Official @modelcontextprotocol/sdk wrapper (supports SEARCH_LOCALE)
node src/MCPServerWrapper.js

# 2. Built-in CLI stdio JSON-RPC server
npx webmcp serve
# or
node bin/webmcp.js serve
```

### MCP Client Configuration (`mcpServers`)

```json
{
  "mcpServers": {
    "webmcp": {
      "command": "node",
      "args": ["/path/to/webmcp/src/MCPServerWrapper.js"],
      "env": {
        "BROWSER_ENGINE": "camoufox",
        "SEARCH_LOCALE": "ja-JP"
      }
    }
  }
}
```

### CLI Usage

```bash
node bin/webmcp.js search "Japanese civil code" yahoojapan --language ja-JP
node bin/webmcp.js deep-search "labor law amendment" --engines yahoojapan,google --max-results 3 --parsers 5
node bin/webmcp.js engines
```

## MCP Tools (6)

| Tool | Key Parameters | Description |
| :--- | :--- | :--- |
| `search` | `query`/`keyword`, `engine` (default `yahoojapan`), `maxResults` (default `10`), `language` (default `ja-JP`) | Single-engine search (HTTP fast-path + auto-fallback + 60s cache) |
| `search_multiple` | `query`/`keyword`, `engines` (default all 4), `maxResults` (default `10`), `language` | Parallel multi-engine search |
| `deep_search` | `query`/`keyword`, `engines` (default `['yahoojapan']`), `maxResultsPerEngine` (default `3`), `parserNum` (default `5`), `language` | Multi-engine search + concurrent page parsing |
| `parse_url` | `url`, `maxContentLength` (default `50000`), `parseTimeout` (default `15000`), `navigationTimeout` (default `15000`), `waitUntil` (default `domcontentloaded`), `headless` (default `true`), `maxRetries` (default `1`) | Extract text (Markdown links) or PDF content from a URL |
| `get_available_engines` | none | List available search engines |
| `set_language` | `language` | Update search/browser locale |

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `BROWSER_ENGINE` | `camoufox` | Browser engine (`camoufox` \| `cloakbrowser`) |
| `SEARCH_LOCALE` | `ja-JP` | Initial locale read by `src/MCPServerWrapper.js` |
| `DEEP_SEARCH_ENGINES` | `yahoojapan` | Default comma-separated engines for `deep_search` |
| `DEEP_SEARCH_MAX_RESULTS` | `3` | Default results per engine for `deep_search` |
| `DEEP_SEARCH_PARALLEL_NUM` | `5` | Default concurrent parsers for `deep_search` |
| `DEEP_SEARCH_TIMEOUT_MS` | `22000` | Overall wall-clock budget (ms, min `2000`) for `deep_search` |

## Documentation

See `docs/docs/en/` (English) and `docs/docs/ja/` (Japanese) for full installation, usage, and development guides.
