# インストールガイド

このガイドでは、WebMCPをシステムにセットアップする方法を説明します。

## クイックスタート（CLIモード）

リポジトリをクローンせずに、npxで直接使用できます:

```bash
# npxで直接使用（インストール不要）
npx webmcp search "キーワード"

# またはグローバルにインストール
npm install -g webmcp
webmcp search "キーワード"
```

詳細なCLIコマンドについては、[使用方法](usage.md)をご覧ください。

## 前提条件

ソースからWebMCPをインストールする前に、以下がインストールされていることを確認してください:

- **Node.js**（バージョン18以上）
- **npm** または **yarn** パッケージマネージャー

## インストール手順

### 1. プロジェクトのクローン

```bash
git clone <repository-url>
cd webmcp
```

### 2. 依存関係のインストール

```bash
npm install
```

必要な依存関係:
- `camoufox-js` ^0.13.0 - デフォルトのアンチ検出ブラウザエンジン（FirefoxベースのCamoufox）
- `cloakbrowser` ^0.3.30 - 代替のアンチ検出ブラウザエンジン（Chromiumベース）
- `playwright-core` ^1.60.0 - ブラウザ制御のためのコアPlaywrightライブラリ

ブラウザエンジンはデフォルトでCamoufoxです。`BROWSER_ENGINE` 環境変数でCloakBrowserに切り替えられます:

```bash
BROWSER_ENGINE=cloakbrowser npx webmcp search "キーワード"
```

### 3. インストールの確認

```bash
node tests/test-deep-search.js
```

## システム要件

- **OS**: Linux（推奨）、macOS、Windows
- **メモリ**: 最小2GB RAM、推奨4GB RAM以上
- **ストレージ**: 約500MB

## 設定オプション

```javascript
import SearchMCPServer from './src/SearchMCPServer.js';

const server = new SearchMCPServer({
  locale: 'ja-JP',
  timezoneId: 'Asia/Tokyo',
  geolocation: { latitude: 35.6895, longitude: 139.6917 }
});
```

| オプション | 型 | デフォルト | 説明 |
|--------|------|---------|-------------|
| `locale` | 文字列 | `'ja-JP'` | 言語/ロケールコード |
| `timezoneId` | 文字列 | `'Asia/Tokyo'` | タイムゾーン識別子 |
| `geolocation` | オブジェクト | 東京座標 | 地理座標 |
| `parserNum` | 数値 | `2` | 並列パーサー数 |

### 環境変数

以下のオプションは環境変数経由でも設定可能です：

| 変数名 | 説明 | デフォルト値 |
|----------|-------------|---------|
| `SEARCH_LOCALE` | 検索のデフォルト言語/ロケール | `ja-JP` |
| `DEEP_SEARCH_PARALLEL_NUM` | ディープサーチの並列ページパーサー数 | `2` |
| `DEEP_SEARCH_ENGINES` | ディープサーチのデフォルトエンジンリスト | `yahoojapan` |
| `DEEP_SEARCH_MAX_RESULTS` | ディープサーチの1エンジンあたりの最大取得件数 | `3` |

## トラブルシューティング

### ブラウザ起動失敗
- 権限を確認
- `npm clean-install` で再インストール

### ネットワーク問題
- インターネット接続を確認
- ファイアウォール設定を確認

### メモリエラー
- `parserNum` を減らす（1-2）
- `maxResultsPerEngine` を減らす

## 次のステップ

- [使用方法](usage.md) - MCPサーバーの使用方法
- [開発ガイド](development.md) - アーキテクチャと貢献