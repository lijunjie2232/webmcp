# WebMCP

[![English](https://img.shields.io/badge/README-English-blue)](./README_en.md)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](./LICENSE)

**WebMCP** は、**Camoufox**（デフォルト、Firefox ベース）および **CloakBrowser**（Chromium ベース）に対応した Model Context Protocol (MCP) ウェブ検索・ページ解析サーバーです。Google・Bing・DuckDuckGo・Yahoo! Japan での検索、自動エンジンフォールバック、ディープサーチ、および HTML（Markdown リンク保持）/ PDF 本文抽出を提供します。

## 主な機能

- **マルチ検索エンジン対応**: `yahoojapan`（MCP ツールデフォルト）・`google`・`bing`・`duckduckgo` に対応。単一エンジン検索時は失敗・0件時に他エンジンへ自動フォールバック。
- **ディープサーチ (`deep_search`)**: 複数エンジン検索 + URL 正規化/重複排除 + 並列 `PageParser` による本文抽出（既定 5 並列・全体予算 22,000ms）。
- **URL・PDF 解析 (`parse_url`)**: セマンティック本文抽出（インライン Markdown リンク保持）、不要リソース遮断、および `pdf-parse` による PDF テキスト抽出に対応。
- **ブラウザエンジン選択 (`BROWSER_ENGINE`)**: デフォルトは `camoufox`、`BROWSER_ENGINE=cloakbrowser` で CloakBrowser へ切替可能。シングルトンブラウザ共有により起動オーバーヘッドを削減。
- **ロケール自動正規化**: `ja` → `ja-JP`、`en` → `en-US` など短縮ロケールを BCP-47 形式へ正規化。

## クイックスタート

```bash
pnpm install

# Camoufox ブラウザバイナリの同期（デフォルトエンジン）
pnpm binary:sync          # または ./setup-camoufox.sh

# CloakBrowser を使用する場合（任意）
pnpm binary:sync:cloakbrowser   # または ./setup-cloakbrowser.sh
```

## 起動方法

### MCP サーバー（stdio）

```bash
# 1. 公式 @modelcontextprotocol/sdk ラッパー（SEARCH_LOCALE 環境変数対応）
node src/MCPServerWrapper.js

# 2. CLI 内蔵 stdio サーバー
npx webmcp serve
# または
node bin/webmcp.js serve
```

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

### CLI コマンド

```bash
node bin/webmcp.js search "民法 時効" yahoojapan --language ja-JP
node bin/webmcp.js deep-search "労働基準法 改正" --engines yahoojapan,google --max-results 3 --parsers 5
node bin/webmcp.js engines
```

## 提供 MCP ツール（6 種）

| ツール名 | 主なパラメーター | 説明 |
| :--- | :--- | :--- |
| `search` | `query`/`keyword`, `engine` (既定 `yahoojapan`), `maxResults` (既定 `10`), `language` (既定 `ja-JP`) | 単一エンジン検索（HTTP高速パス + 自動フォールバック + 60秒キャッシュ） |
| `search_multiple` | `query`/`keyword`, `engines` (既定 全4種), `maxResults` (既定 `10`), `language` | 複数エンジン並列検索 |
| `deep_search` | `query`/`keyword`, `engines` (既定 `['yahoojapan']`), `maxResultsPerEngine` (既定 `3`), `parserNum` (既定 `5`), `language` | 検索 + 並列ページ解析 |
| `parse_url` | `url`, `maxContentLength` (既定 `50000`), `parseTimeout` (既定 `15000`), `navigationTimeout` (既定 `15000`), `waitUntil` (既定 `domcontentloaded`), `headless` (既定 `true`), `maxRetries` (既定 `1`) | HTML/PDF の本文抽出 |
| `get_available_engines` | なし | 対応エンジン一覧を返却 |
| `set_language` | `language` | 検索・ブラウザロケールを変更 |

## 環境変数

| 変数名 | デフォルト | 説明 |
| :--- | :--- | :--- |
| `BROWSER_ENGINE` | `camoufox` | ブラウザエンジン（`camoufox` \| `cloakbrowser`） |
| `SEARCH_LOCALE` | `ja-JP` | `src/MCPServerWrapper.js` の初期ロケール |
| `DEEP_SEARCH_ENGINES` | `yahoojapan` | `deep_search` の既定エンジン（カンマ区切り） |
| `DEEP_SEARCH_MAX_RESULTS` | `3` | `deep_search` のエンジンあたり取得件数 |
| `DEEP_SEARCH_PARALLEL_NUM` | `5` | `deep_search` の並列パーサー数 |
| `DEEP_SEARCH_TIMEOUT_MS` | `22000` | `deep_search` の全体タイムアウト予算（ms、最小 `2000`） |

## ドキュメント

詳細なインストール・利用方法・開発ガイドは `docs/docs/ja/`（日本語）および `docs/docs/en/`（英語）を参照してください。
