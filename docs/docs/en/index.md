# WebMCP

**WebMCP** is a Model Context Protocol (MCP) server for multi-engine web search, deep search, and HTML/PDF content extraction, powered by **Camoufox** (default, Firefox-based) and **CloakBrowser** (Chromium-based).

## Key Features

- **Multi-Engine Search**: Supports `yahoojapan` (MCP default), `google`, `bing`, and `duckduckgo` with automatic cross-engine fallback on single-engine search.
- **Deep Search (`deep_search`)**: Parallel multi-engine search, URL normalization & deduplication, relevance ranking, and concurrent `PageParser` extraction.
- **URL & PDF Parsing (`parse_url`)**: Semantic HTML main-content extraction with inline Markdown links, resource blocking, and PDF extraction via `pdf-parse`.
- **Configurable Browser Engine**: Defaults to `camoufox`; switch to `cloakbrowser` via `BROWSER_ENGINE=cloakbrowser`.
- **Locale Normalization**: Automatically normalizes short locale codes (`ja` → `ja-JP`, `en` → `en-US`, etc.) to BCP-47 tags.

## Next Steps

- [Installation](./installation.md)
- [Usage](./usage.md)
- [Development](./development.md)
