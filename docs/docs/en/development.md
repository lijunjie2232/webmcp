# Development Guide

## Project Structure

```text
webmcp/
├── bin/
│   └── webmcp.js                # CLI & built-in JSON-RPC stdio server
├── scripts/
│   └── binary-sync.js           # CloakBrowser binary sync utility
├── src/
│   ├── BrowserManager.js        # Singleton Camoufox/CloakBrowser manager & locale normalization
│   ├── MCPServerWrapper.js      # Official @modelcontextprotocol/sdk stdio server
│   ├── SearchMCPServer.js       # Tool definitions & dispatch
│   ├── SearchManager.js         # Engine routing & fallback order
│   ├── engine/                  # google, bing, duckduckgo, yahoojapan scrapers
│   └── tool/
│       ├── DeepSearch.js        # Multi-engine search, URL dedup, budgeted parallel parsing
│       └── PageParser.js        # HTML semantic extraction (Markdown links) & PDF parsing
├── setup-camoufox.sh            # Camoufox binary setup helper
├── setup-cloakbrowser.sh        # CloakBrowser Linux binary setup helper
└── tests/                       # Test scripts
```

## Adding a New Search Engine

1. Implement the engine class under `src/engine/` extending the shared browser/search pattern.
2. Register the engine in:
   - `SearchManager.getEngine()` (`src/SearchManager.js`)
   - `SearchManager.getAvailableEngines()`
   - `SearchManager.getFallbackOrder()`
   - `DeepSearch.getEngine()` (`src/tool/DeepSearch.js`)
3. Update the `engine` / `engines` descriptions in `src/SearchMCPServer.js`.

## Running Tests

```bash
pnpm test
pnpm run test:deep-search
pnpm run test:language
```
