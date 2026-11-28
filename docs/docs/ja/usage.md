# 使用方法

## MCP サーバーとして起動 (stdio)

WebMCP は 2 つの stdio サーバーエントリーポイントを提供しています：

```bash
# 1. 公式 @modelcontextprotocol/sdk ラッパー（推奨・SEARCH_LOCALE 対応）
node src/MCPServerWrapper.js

# 2. CLI 内蔵 JSON-RPC stdio サーバー
npx webmcp serve
# または
node bin/webmcp.js serve
```

> **注意**: `node src/SearchMCPServer.js` を直接 MCP サーバーとして指定しないでください。直接実行するとデモ検索を実行して終了します。

### MCP クライアント設定例 (`mcpServers`)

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

## CLI コマンド

```bash
# 単一エンジン検索（CLI のデフォルトエンジンは google）
node bin/webmcp.js search "キーワード" [engine] [--language ja-JP]

# ディープサーチ（既定パーサー数: 5、既定件数: 3）
node bin/webmcp.js deep-search "キーワード" --engines yahoojapan,google --max-results 3 --parsers 5 --language ja-JP

# 対応エンジン一覧
node bin/webmcp.js engines
```

## MCP ツールリファレンス

### 1. `search`
- `query` / `keyword` (`string`, 必須): 検索語句
- `engine` (`string`, デフォルト: `'yahoojapan'`): `google` | `bing` | `duckduckgo` | `yahoojapan`
- `maxResults` (`number`, デフォルト: `10`, エイリアス `max_results`): 最大件数
- `language` (`string`, デフォルト: `'ja-JP'`): ロケール
- 指定エンジンで失敗または 0 件の場合、自動的に他エンジンへフォールバックします。

### 2. `search_multiple`
- `query` / `keyword` (`string`, 必須)
- `engines` (`string[]`, デフォルト: `['google', 'bing', 'duckduckgo', 'yahoojapan']`)
- `maxResults` (`number`, デフォルト: `10`, エイリアス `max_results`)
- `language` (`string`, 任意)

### 3. `deep_search`
- `query` / `keyword` (`string`, 必須)
- `engines` (`string[]`, デフォルト: `['yahoojapan']` または `DEEP_SEARCH_ENGINES`)
- `maxResultsPerEngine` (`number`, デフォルト: `3` または `DEEP_SEARCH_MAX_RESULTS`)
- `parserNum` (`number`, デフォルト: `5` または `DEEP_SEARCH_PARALLEL_NUM`)
- `language` (`string`, 任意)
- `timeoutMs` (`number`, デフォルト: `22000` または `DEEP_SEARCH_TIMEOUT_MS`)

### 4. `parse_url`
- `url` (`string`, 必須)
- `maxContentLength` (`number`, デフォルト: `50000`)
- `parseTimeout` (`number`, デフォルト: `15000`)
- `navigationTimeout` (`number`, デフォルト: `15000`)
- `waitUntil` (`string`, デフォルト: `'domcontentloaded'`): `'commit'` | `'domcontentloaded'` | `'load'` | `'networkidle'`
- `headless` (`boolean`, デフォルト: `true`)
- `maxRetries` (`number`, デフォルト: `1`)
- HTML では `{ title, content, url, tag, statusCode, navigationError }`（インライン Markdown リンク保持）、PDF では `{ title, content, url, tag, statusCode, isPdf: true }` を返却します。

### 5. `get_available_engines`
- パラメーターなし。`{ engines: ['google', 'bing', 'duckduckgo', 'yahoojapan'] }` を返却。

### 6. `set_language`
- `language` (`string`, 必須): `SearchManager` および `DeepSearch` のロケール・タイムゾーンを更新します。
