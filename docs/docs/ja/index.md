# WebMCP

**WebMCP** は、**Camoufox**（デフォルト、Firefox ベース）および **CloakBrowser**（Chromium ベース）に対応した Model Context Protocol (MCP) ウェブ検索・ディープサーチ・HTML/PDF 解析サーバーです。

## 主な機能

- **マルチ検索エンジン対応**: `yahoojapan`（MCP デフォルト）・`google`・`bing`・`duckduckgo` に対応。単一エンジン検索時は失敗・0件時に他エンジンへ自動フォールバックします。
- **ディープサーチ (`deep_search`)**: 複数エンジン検索、URL 正規化・重複排除、関連度ランキング、および並列 `PageParser` 抽出を実行します。
- **URL・PDF 解析 (`parse_url`)**: インライン Markdown リンクを保持したセマンティック HTML 本文抽出、不要リソース遮断、および `pdf-parse` による PDF テキスト抽出に対応します。
- **ブラウザエンジン選択**: デフォルトは `camoufox`、`BROWSER_ENGINE=cloakbrowser` で CloakBrowser へ切り替え可能です。
- **ロケール自動正規化**: `ja` → `ja-JP`、`en` → `en-US` などの短縮ロケールを BCP-47 形式へ自動変換します。

## 次のステップ

- [インストールと設定](./installation.md)
- [使用方法](./usage.md)
- [開発ガイド](./development.md)
