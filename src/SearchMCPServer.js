import SearchManager from './SearchManager.js';
import DeepSearch from './tool/DeepSearch.js';
import PageParser from './tool/PageParser.js';
import BrowserManager, { normalizeLocale } from './BrowserManager.js';

// Simple MCP Server implementation for search functionality
class SearchMCPServer {
  constructor(options = {}) {
    this.options = options;
    this.searchManager = new SearchManager(options);
    this.deepSearch = new DeepSearch(options);
    this.pageParser = null; // Will be initialized when needed
    this.currentLanguage = normalizeLocale(options.locale); // Default to ja-JP
    this.tools = [
      {
        name: 'search',
        description: '指定された検索エンジンを使用してウェブ検索を行い、複数件の候補（タイトル・URL・スニペット）を取得します。取得した候補から適切なページを選び、webmcp_parse_url で本文・コンテキストを取得してください。',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: '検索クエリ（例："相続手続き", "最新の判例", "ニュース"）'
            },
            keyword: {
              type: 'string',
              description: '検索キーワード（queryと同じ）'
            },
            engine: {
              type: 'string',
              description: '使用する検索エンジン (google, bing, duckduckgo, yahoojapan)',
              default: 'yahoojapan'
            },
            maxResults: {
              type: 'number',
              description: '取得する最大結果数（デフォルト: 10）',
              default: 10
            },
            language: {
              type: 'string',
              description: '検索時の言語/ロケール設定 (例: "ja-JP", "en-US")',
              default: 'ja-JP'
            }
          },
          required: []
        }
      },
      {
        name: 'search_multiple',
        description: '複数の検索エンジンを同時に使用してウェブ検索を行います。より幅広い視点や情報を網羅的に取得したい場合に使用します。',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: '検索クエリ'
            },
            keyword: {
              type: 'string',
              description: '検索キーワード'
            },
            engines: {
              type: 'array',
              items: {
                type: 'string'
              },
              description: '使用するエンジンのリスト (google, bing, duckduckgo, yahoojapan)',
              default: ['google', 'bing', 'duckduckgo', 'yahoojapan']
            },
            maxResults: {
              type: 'number',
              description: '各エンジンから取得する最大結果数（デフォルト: 10）',
              default: 10
            },
            language: {
              type: 'string',
              description: '言語/ロケール設定'
            }
          },
          required: []
        }
      },
      {
        name: 'deep_search',
        description: '複数のエンジンで検索を行い、さらに検索結果の各ページの内容を詳細に解析して情報を抽出します。特定のトピックについて深く調査し、詳細な情報を収集する場合に非常に有効です。',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: '深い調査が必要なクエリ'
            },
            keyword: {
              type: 'string',
              description: '検索キーワード'
            },
            engines: {
              type: 'array',
              items: {
                type: 'string'
              },
              description: '使用するエンジンのリスト'
            },
            maxResultsPerEngine: {
              type: 'number',
              description: '各エンジンから取得する最大結果数'
            },
            parserNum: {
              type: 'number',
              description: '並列で解析するページ数'
            },
            language: {
              type: 'string',
              description: '言語/ロケール設定'
            }
          },
          required: []
        }
      },
      {
        name: 'get_available_engines',
        description: '利用可能な検索エンジンの一覧を取得します。',
        inputSchema: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'set_language',
        description: '検索結果のデフォルト言語を設定します（以降のすべての検索に影響します）。',
        inputSchema: {
          type: 'object',
          properties: {
            language: {
              type: 'string',
              description: '言語コード (例: "ja-JP", "en-US")'
            }
          },
          required: ['language']
        }
      },
      {
        name: 'parse_url',
        description: '指定されたURLのウェブページを読み込み、内容（タイトル、本文など）を解析して抽出します。特定のウェブサイトの詳細情報を直接取得したい場合に使用します。',
        inputSchema: {
          type: 'object',
          properties: {
            url: {
              type: 'string',
              description: '解析するページのURL'
            },
            maxContentLength: {
              type: 'number',
              description: '抽出する最大文字数',
              default: 50000
            },
            parseTimeout: {
              type: 'number',
              description: '解析のタイムアウト（ミリ秒）',
              default: 15000
            },
            navigationTimeout: {
              type: 'number',
              description: 'ページ移動のタイムアウト（ミリ秒）',
              default: 15000
            },
            waitUntil: {
              type: 'string',
              description: '待ち状態の戦略 (commit, domcontentloaded, load, networkidle)',
              default: 'domcontentloaded'
            },
            headless: {
              type: 'boolean',
              description: 'ブラウザをヘッドレスモードで実行するかどうか',
              default: true
            },
            maxRetries: {
              type: 'number',
              description: '失敗時の最大リトライ回数',
              default: 1
            }
          },
          required: ['url']
        }
      }
    ];
  }

  async handleToolCall(toolName, args = {}) {
    console.error(`[MCP] === TOOL CALL STARTED: ${toolName} ===`);
    const startTime = Date.now();

    try {
      // Normalize input: support both 'query' and 'keyword' parameters
      const normalizedArgs = { ...args };
      if (args.query && !args.keyword) {
        normalizedArgs.keyword = args.query;
      }

      // For parse_url tool, also normalize 'query' to 'url' if 'url' is not provided
      if (toolName === 'parse_url') {
        if (args.query && !args.url) {
          normalizedArgs.url = args.query;
        }
        if (!normalizedArgs.url) {
          throw new Error(`Missing required parameter: 'url' must be provided for parse_url (received: ${JSON.stringify(args)})`);
        }
      }

      // Validate that we have a keyword for search operations
      const requiresKeyword = ['search', 'search_multiple', 'deep_search'].includes(toolName);
      if (requiresKeyword && !normalizedArgs.keyword) {
        throw new Error(`Missing required parameter: 'keyword' or 'query' must be provided for ${toolName}`);
      }

      let result;
      switch (toolName) {
        case 'search': {
          if (normalizedArgs.language) {
            await this.setLanguage(normalizedArgs.language);
          }
          const maxResults = normalizedArgs.maxResults ?? normalizedArgs.max_results ?? 10;
          result = await this.searchManager.search(
            normalizedArgs.keyword,
            normalizedArgs.engine || 'yahoojapan',
            {
              maxResults
            }
          );
          break;
        }

        case 'search_multiple': {
          if (normalizedArgs.language) {
            await this.setLanguage(normalizedArgs.language);
          }
          const maxResults = normalizedArgs.maxResults ?? normalizedArgs.max_results;
          result = await this.searchManager.searchMultipleEngines(
            normalizedArgs.keyword,
            normalizedArgs.engines || ['google', 'bing', 'duckduckgo', 'yahoojapan'],
            {
              ...(maxResults !== undefined && { maxResults })
            }
          );
          break;
        }

        case 'deep_search': {
          if (normalizedArgs.language) {
            await this.setLanguage(normalizedArgs.language);
          }
          const maxResultsPerEngine =
            normalizedArgs.maxResultsPerEngine ??
            normalizedArgs.max_results ??
            normalizedArgs.maxResults;
          const parserNum = normalizedArgs.parserNum ?? normalizedArgs.parser_num;
          const timeoutMs = normalizedArgs.timeoutMs ?? normalizedArgs.timeout_ms;
          result = await this.deepSearch.deepSearch(normalizedArgs.keyword, {
            engines: normalizedArgs.engines,
            maxResultsPerEngine,
            parserNum,
            ...(timeoutMs !== undefined && { timeoutMs })
          });
          break;
        }

        case 'get_available_engines':
          result = {
            engines: this.searchManager.getAvailableEngines()
          };
          break;

        case 'set_language':
          result = await this.setLanguage(args.language);
          break;

        case 'parse_url':
          result = await this.parsePage(normalizedArgs.url, {
            ...(normalizedArgs.maxContentLength !== undefined && { maxContentLength: normalizedArgs.maxContentLength }),
            ...(normalizedArgs.parseTimeout !== undefined && { parseTimeout: normalizedArgs.parseTimeout }),
            ...(normalizedArgs.navigationTimeout !== undefined && { navigationTimeout: normalizedArgs.navigationTimeout }),
            ...(normalizedArgs.waitUntil !== undefined && { waitUntil: normalizedArgs.waitUntil }),
            ...(normalizedArgs.headless !== undefined && { headless: normalizedArgs.headless }),
            ...(normalizedArgs.maxRetries !== undefined && { maxRetries: normalizedArgs.maxRetries })
          });
          break;

        default:
          throw new Error(`Unknown tool: ${toolName}`);
      }

      const duration = Date.now() - startTime;
      console.error(`[MCP] === TOOL CALL COMPLETED: ${toolName} (${duration}ms) ===`);
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[MCP] === TOOL CALL FAILED: ${toolName} (${duration}ms): ${error.message} ===`);
      throw error;
    }
  }

  async setLanguage(language) {
    const normalizedLanguage = normalizeLocale(language);
    this.currentLanguage = normalizedLanguage;
    const timezoneId = this.getTimezoneForLocale(normalizedLanguage);

    if (this.searchManager) {
      this.searchManager.options = {
        ...this.searchManager.options,
        locale: normalizedLanguage,
        timezoneId
      };
    }

    if (this.deepSearch.browserManager) {
      this.deepSearch.browserManager.locale = normalizedLanguage;
      this.deepSearch.browserManager.timezoneId = timezoneId;
    }

    return {
      success: true,
      language: normalizedLanguage,
      message: `Language set to ${normalizedLanguage}`
    };
  }

  async parsePage(url, options = {}) {
    try {
      if (!this.pageParser) {
        const browserManager = new BrowserManager({
          ...this.options,
          locale: this.currentLanguage,
          timezoneId: this.getTimezoneForLocale(this.currentLanguage),
          headless: options.headless !== undefined ? options.headless : true
        });
        await browserManager.initialize();

        this.pageParser = new PageParser(browserManager, 'mcp-parser');
        await this.pageParser.initialize();
      }

      return await this.pageParser.parse(url, options);
    } catch (error) {
      console.error(`[MCP] Error parsing page:`, error.message);
      throw error;
    }
  }

  getTimezoneForLocale(locale) {
    const timezoneMap = {
      'ja-JP': 'Asia/Tokyo',
      'en-US': 'America/New_York',
      'en-GB': 'Europe/London',
      'zh-CN': 'Asia/Shanghai',
      'ko-KR': 'Asia/Seoul',
      'de-DE': 'Europe/Berlin',
      'fr-FR': 'Europe/Paris',
      'es-ES': 'Europe/Madrid',
      'it-IT': 'Europe/Rome',
      'pt-BR': 'America/Sao_Paulo',
      'ru-RU': 'Europe/Moscow',
      'ar-SA': 'Asia/Riyadh',
      'hi-IN': 'Asia/Kolkata'
    };

    return timezoneMap[locale] || 'UTC';
  }

  getTools() {
    return this.tools;
  }

  async cleanup() {
    await this.searchManager.cleanup();
    await this.deepSearch.cleanup();

    if (this.pageParser) {
      await this.pageParser.destroy();
      this.pageParser = null;
    }

    await BrowserManager.closeBrowser();
  }
}

// Example usage
async function main() {
  const server = new SearchMCPServer();
  console.log('Available tools:', server.getTools().map(t => t.name));

  try {
    console.log('\n--- Searching Google for "cloudflare" ---');
    const results = await server.handleToolCall('search', { keyword: 'cloudflare', engine: 'google' });
    console.log('Results:', JSON.stringify(results, null, 2));
  } catch (error) {
    console.error('Search failed:', error.message);
  }

  await server.cleanup();
}

export default SearchMCPServer;

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}
