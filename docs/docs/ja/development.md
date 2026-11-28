# 開発ガイド

## プロジェクト構造

```text
webmcp/
├── bin/
│   └── webmcp.js                # CLI および内蔵 JSON-RPC stdio サーバー
├── scripts/
│   └── binary-sync.js           # CloakBrowser バイナリ同期スクリプト
├── src/
│   ├── BrowserManager.js        # シングルトン Camoufox/CloakBrowser 管理・ロケール正規化
│   ├── MCPServerWrapper.js      # 公式 @modelcontextprotocol/sdk stdio サーバー
│   ├── SearchMCPServer.js       # ツール定義およびディスパッチ
│   ├── SearchManager.js         # エンジンルーティングおよびフォールバック順管理
│   ├── engine/                  # google, bing, duckduckgo, yahoojapan 各スクレイパー
│   └── tool/
│       ├── DeepSearch.js        # マルチエンジン検索・URL重複排除・予算付き並列解析
│       └── PageParser.js        # HTMLセマンティック抽出（Markdownリンク保持）・PDF解析
├── setup-camoufox.sh            # Camoufox バイナリセットアップ補助
├── setup-cloakbrowser.sh        # CloakBrowser Linux バイナリセットアップ補助
└── tests/                       # テストスクリプト
```

## 新しい検索エンジンの追加

1. `src/engine/` 配下に新しい検索エンジンクラスを実装します。
2. 以下のメソッドへエンジンを登録します：
   - `SearchManager.getEngine()`（`src/SearchManager.js`）
   - `SearchManager.getAvailableEngines()`
   - `SearchManager.getFallbackOrder()`
   - `DeepSearch.getEngine()`（`src/tool/DeepSearch.js`）
3. `src/SearchMCPServer.js` の `engine` / `engines` スキーマ説明を更新します。

## テストの実行

```bash
pnpm test
pnpm run test:deep-search
pnpm run test:language
```
