# インストールと設定

## 前提条件

- **Node.js** v20 以上
- **pnpm** または **npm**

## 依存関係とブラウザバイナリのセットアップ

```bash
pnpm install

# Camoufox バイナリの同期（デフォルトエンジン）
pnpm binary:sync          # または ./setup-camoufox.sh

# 任意: CloakBrowser を使用する場合（BROWSER_ENGINE=cloakbrowser）
pnpm binary:sync:cloakbrowser   # または ./setup-cloakbrowser.sh
```

主要依存関係: `@modelcontextprotocol/sdk`, `camoufox-js`, `cloakbrowser`, `playwright-core`, `pdf-parse`, `node-fetch`。

## 環境変数

| 変数名 | デフォルト | 適用範囲・説明 |
| :--- | :--- | :--- |
| `BROWSER_ENGINE` | `camoufox` | `BrowserManager` で使用するブラウザエンジン（`camoufox` \| `cloakbrowser`）。 |
| `SEARCH_LOCALE` | `ja-JP` | `src/MCPServerWrapper.js` のみで読み込まれる初期ロケール。 |
| `DEEP_SEARCH_ENGINES` | `yahoojapan` | `deep_search` の既定エンジン（カンマ区切り）。 |
| `DEEP_SEARCH_MAX_RESULTS` | `3` | `deep_search` のエンジンあたり取得件数。 |
| `DEEP_SEARCH_PARALLEL_NUM` | `5` | `deep_search` の並列 `PageParser` ワーカー数。 |
| `DEEP_SEARCH_TIMEOUT_MS` | `22000` | `deep_search` の全体タイムアウト予算（ms、最小 `2000`）。 |

## コンストラクタオプション (`SearchMCPServer`)

プログラムから `SearchMCPServer` を初期化する際は以下のオプションが利用可能です：
- `locale`（デフォルト `'ja-JP'`）
- `browserEngine`（`'camoufox'` | `'cloakbrowser'`）
- `headless`（デフォルト `true`）
- `blockResources`（デフォルト `true`）
- `engines`, `maxResultsPerEngine`, `parserNum`, `timeoutMs`
