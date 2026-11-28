# Usage

## Running as an MCP Server (stdio)

WebMCP provides two stdio server entrypoints:

```bash
# 1. Official @modelcontextprotocol/sdk wrapper (recommended; reads SEARCH_LOCALE)
node src/MCPServerWrapper.js

# 2. Built-in CLI JSON-RPC stdio server
npx webmcp serve
# or
node bin/webmcp.js serve
```

> **Note**: Do **not** launch `node src/SearchMCPServer.js` as an MCP server — running it directly only executes a standalone demo search and exits.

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

## CLI Commands

```bash
# Single-engine search (CLI default engine: google)
node bin/webmcp.js search "keyword" [engine] [--language ja-JP]

# Deep search (default parsers: 5, default max-results: 3)
node bin/webmcp.js deep-search "keyword" --engines yahoojapan,google --max-results 3 --parsers 5 --language ja-JP

# List supported engines
node bin/webmcp.js engines
```

## MCP Tools Reference

### 1. `search`
- `query` / `keyword` (`string`, required): Search term.
- `engine` (`string`, default: `'yahoojapan'`): `google` | `bing` | `duckduckgo` | `yahoojapan`.
- `maxResults` (`number`, default: `10`; alias `max_results`): Max results.
- `language` (`string`, default: `'ja-JP'`): Locale tag.
- Automatically falls back to other engines if the primary engine fails or returns 0 results.

### 2. `search_multiple`
- `query` / `keyword` (`string`, required)
- `engines` (`string[]`, default: `['google', 'bing', 'duckduckgo', 'yahoojapan']`)
- `maxResults` (`number`, default: `10`; alias `max_results`)
- `language` (`string`, optional)

### 3. `deep_search`
- `query` / `keyword` (`string`, required)
- `engines` (`string[]`, default: `['yahoojapan']` or `DEEP_SEARCH_ENGINES`)
- `maxResultsPerEngine` (`number`, default: `3` or `DEEP_SEARCH_MAX_RESULTS`)
- `parserNum` (`number`, default: `5` or `DEEP_SEARCH_PARALLEL_NUM`)
- `language` (`string`, optional)
- `timeoutMs` (`number`, default: `22000` or `DEEP_SEARCH_TIMEOUT_MS`)

### 4. `parse_url`
- `url` (`string`, required)
- `maxContentLength` (`number`, default: `50000`)
- `parseTimeout` (`number`, default: `15000`)
- `navigationTimeout` (`number`, default: `15000`)
- `waitUntil` (`string`, default: `'domcontentloaded'`): `'commit'` | `'domcontentloaded'` | `'load'` | `'networkidle'`
- `headless` (`boolean`, default: `true`)
- `maxRetries` (`number`, default: `1`)
- Returns `{ title, content, url, tag, statusCode, navigationError }` for HTML (preserving inline Markdown links) or `{ title, content, url, tag, statusCode, isPdf: true }` for PDFs.

### 5. `get_available_engines`
- No parameters. Returns `{ engines: ['google', 'bing', 'duckduckgo', 'yahoojapan'] }`.

### 6. `set_language`
- `language` (`string`, required): Updates locale and timezone across `SearchManager` and `DeepSearch`.
