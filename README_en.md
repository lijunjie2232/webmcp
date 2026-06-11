# WebMCP - Search MCP Server

[日本語ドキュメント](README.md)

WebMCP is an MCP (Model Context Protocol) server that provides advanced search capabilities using multiple search engines. It supports Google, Bing, DuckDuckGo, and Yahoo Japan, and includes deep search functionality.

## Features

- **Multiple Search Engines**: Google, Bing, DuckDuckGo, Yahoo Japan
- **Deep Search**: Parse result pages to extract full content
- **Page Parser Tool**: Extract clean text from URLs
- **Language Support**: Set any language/locale for search results
- **Parallel Processing**: Parse multiple pages simultaneously
- **Resource Optimization**: Block unnecessary resources for faster loading

## Quick Start

### Use with CLI (Recommended)

```bash
# Use directly with npx
npx webmcp search "keyword"

# Or install globally
npm install -g webmcp
webmcp deep-search "artificial intelligence" --engines google,bing
```

### Use from Source

```bash
git clone <repository-url>
cd webmcp
npm install
```

## Browser Engine

The default engine is [Camoufox](https://github.com/daijro/camoufox) (Firefox-based). Switch to [CloakBrowser](https://github.com/CloakHQ/CloakBrowser) (Chromium-based) via the `BROWSER_ENGINE` environment variable or the `browserEngine` option of `BrowserManager`.

```bash
BROWSER_ENGINE=cloakbrowser npx webmcp search "keyword"
npm run binary:sync:cloakbrowser   # fetch the CloakBrowser binary
```

## Documentation

For detailed documentation, see the [docs](docs/) directory. We have a multilingual documentation site built with mkdocs-material.

Online documentation: https://lijunjie2232.github.io/webmcp/

## Acknowledgments

Special thanks to [Camoufox](https://github.com/daijro/camoufox) and [CloakBrowser](https://github.com/CloakHQ/CloakBrowser) for providing the anti-detect browser engines.

## License

GNU GENERAL PUBLIC LICENSE v3.0 - See [LICENSE](LICENSE) file for details.

## Author

lijunjie2232