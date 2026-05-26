import SearchManager from './SearchManager.js';
import DeepSearch from './tool/DeepSearch.js';
import PageParser from './tool/PageParser.js';

// Simple MCP Server implementation for search functionality
class SearchMCPServer {
  constructor(options = {}) {
    this.searchManager = new SearchManager(options);
    this.deepSearch = new DeepSearch(options);
    this.pageParser = null; // Will be initialized when needed
    this.currentLanguage = options.locale || 'ja-JP'; // Default to ja-JP
    this.tools = [
      {
        name: 'search',
        description: '指定された検索エンジンを使用してウェブ検索を行います。一般的な事実、最新のニュース、広範な解説を収集するための主要なツールです。',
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
              default: 60000
            },
            navigationTimeout: {
              type: 'number',
              description: 'ページ移動のタイムアウト（ミリ秒）',
              default: 30000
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

  async handleToolCall(toolName, args) {
    console.log(`[MCP] === TOOL CALL STARTED ===`);
    console.log(`[MCP] Tool: ${toolName}`);
    console.log(`[MCP] Arguments:`, JSON.stringify(args, null, 2));
    console.log(`[MCP] Timestamp: ${new Date().toISOString()}`);
    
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
          console.log(`[MCP] Normalizing 'query' parameter to 'url' for parse_url tool`);
          normalizedArgs.url = args.query;
        }
        
        // Validate that url is provided after normalization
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
        case 'search':
          console.log(`[MCP] Executing search tool`);
          console.log(`[MCP] Keyword: ${normalizedArgs.keyword}`);
          console.log(`[MCP] Engine: ${normalizedArgs.engine || 'yahoojapan'}`);
          if (normalizedArgs.language) {
            console.log(`[MCP] Language override: ${normalizedArgs.language}`);
            await this.setLanguage(normalizedArgs.language);
          }
          result = await this.searchManager.search(normalizedArgs.keyword, normalizedArgs.engine || 'yahoojapan');
          console.log(`[MCP] Search completed, found ${result.results?.length || 0} results`);
          break;
        
        case 'search_multiple':
          console.log(`[MCP] Executing search_multiple tool`);
          console.log(`[MCP] Keyword: ${normalizedArgs.keyword}`);
          console.log(`[MCP] Engines: ${(normalizedArgs.engines || ['google', 'bing', 'duckduckgo', 'yahoojapan']).join(', ')}`);
          if (normalizedArgs.language) {
            console.log(`[MCP] Language override: ${normalizedArgs.language}`);
            await this.setLanguage(normalizedArgs.language);
          }
          result = await this.searchManager.searchMultipleEngines(
            normalizedArgs.keyword, 
            normalizedArgs.engines || ['google', 'bing', 'duckduckgo', 'yahoojapan']
          );
          console.log(`[MCP] Multiple search completed across ${Object.keys(result).length} engines`);
          break;
        
        case 'deep_search':
          console.log(`[MCP] Executing deep_search tool`);
          console.log(`[MCP] Keyword: ${normalizedArgs.keyword}`);
          console.log(`[MCP] Engines: ${(normalizedArgs.engines || this.deepSearch.defaultEngines).join(', ')} (from ${normalizedArgs.engines ? 'args' : 'server default'})`);
          console.log(`[MCP] Max results per engine: ${normalizedArgs.maxResultsPerEngine || this.deepSearch.defaultMaxResultsPerEngine} (from ${normalizedArgs.maxResultsPerEngine !== undefined ? 'args' : 'server default'})`);
          console.log(`[MCP] Parser count: ${normalizedArgs.parserNum || this.deepSearch.parserNum} (from ${normalizedArgs.parserNum !== undefined ? 'args' : 'server default'})`);
          if (normalizedArgs.language) {
            console.log(`[MCP] Language override: ${normalizedArgs.language}`);
            await this.setLanguage(normalizedArgs.language);
          }
          result = await this.deepSearch.deepSearch(normalizedArgs.keyword, {
            engines: normalizedArgs.engines,
            maxResultsPerEngine: normalizedArgs.maxResultsPerEngine,
            parserNum: normalizedArgs.parserNum
          });
          console.log(`[MCP] Deep search completed, found ${result.length} documents`);
          break;
        
        case 'get_available_engines':
          console.log(`[MCP] Executing get_available_engines tool`);
          result = {
            engines: this.searchManager.getAvailableEngines()
          };
          console.log(`[MCP] Available engines: ${result.engines.join(', ')}`);
          break;
        
        case 'set_language':
          console.log(`[MCP] Executing set_language tool`);
          console.log(`[MCP] Setting language to: ${args.language}`);
          result = await this.setLanguage(args.language);
          console.log(`[MCP] Language set successfully`);
          break;
        
        case 'parse_url':
          console.log(`[MCP] Executing parse_url tool`);
          console.log(`[MCP] URL: ${normalizedArgs.url}`);
          console.log(`[MCP] Options:`, JSON.stringify({
            maxContentLength: normalizedArgs.maxContentLength,
            parseTimeout: normalizedArgs.parseTimeout,
            navigationTimeout: normalizedArgs.navigationTimeout,
            waitUntil: normalizedArgs.waitUntil,
            headless: normalizedArgs.headless
          }, null, 2));
          result = await this.parsePage(normalizedArgs.url, {
            maxContentLength: normalizedArgs.maxContentLength,
            parseTimeout: normalizedArgs.parseTimeout,
            navigationTimeout: normalizedArgs.navigationTimeout,
            waitUntil: normalizedArgs.waitUntil,
            headless: normalizedArgs.headless,
            maxRetries: normalizedArgs.maxRetries
          });
          console.log(`[MCP] Page parsed successfully: ${result.title}`);
          break;
        
        default:
          throw new Error(`Unknown tool: ${toolName}`);
      }
      
      const duration = Date.now() - startTime;
      console.log(`[MCP] === TOOL CALL COMPLETED ===`);
      console.log(`[MCP] Tool: ${toolName}`);
      console.log(`[MCP] Duration: ${duration}ms`);
      console.log(`[MCP] Result type: ${typeof result}`);
      console.log(`[MCP] Result preview:`, JSON.stringify(result).substring(0, 300) + (JSON.stringify(result).length > 300 ? '...' : ''));
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[MCP] === TOOL CALL FAILED ===`);
      console.error(`[MCP] Tool: ${toolName}`);
      console.error(`[MCP] Error: ${error.message}`);
      console.error(`[MCP] Duration: ${duration}ms`);
      console.error(`[MCP] Stack trace:`, error.stack);
      throw error;
    }
  }

  async setLanguage(language) {
    console.log(`[MCP] === SET LANGUAGE STARTED ===`);
    console.log(`[MCP] Current language: ${this.currentLanguage}`);
    console.log(`[MCP] New language: ${language}`);
    
    try {
      this.currentLanguage = language;
      
      // Update options in searchManager
      if (this.searchManager) {
        this.searchManager.options = {
          ...this.searchManager.options,
          locale: language,
          timezoneId: this.getTimezoneForLocale(language)
        };
      }
      
      if (this.deepSearch.browserManager) {
        this.deepSearch.browserManager.locale = language;
        this.deepSearch.browserManager.timezoneId = this.getTimezoneForLocale(language);
        console.log(`[MCP] Updated deepSearch browser manager locale and timezone`);
      }
      
      console.log(`[MCP] === SET LANGUAGE COMPLETED ===`);
      console.log(`[MCP] Language successfully changed to: ${language}`);
      return {
        success: true,
        language: language,
        message: `Language set to ${language}`
      };
    } catch (error) {
      console.error(`[MCP] === SET LANGUAGE FAILED ===`);
      console.error(`[MCP] Error setting language:`, error.message);
      console.error(`[MCP] Stack trace:`, error.stack);
      throw error;
    }
  }

  async parsePage(url, options = {}) {
    console.log(`[MCP] === PARSE PAGE STARTED ===`);
    console.log(`[MCP] URL: ${url}`);
    console.log(`[MCP] Options:`, JSON.stringify(options, null, 2));
    
    try {
      // Initialize page parser if not already done
      if (!this.pageParser) {
        console.log(`[MCP] Initializing page parser for the first time`);
        // Create a temporary browser manager for parsing
        const BrowserManager = (await import('./BrowserManager.js')).default;
        const browserManager = new BrowserManager({
          locale: this.currentLanguage,
          timezoneId: this.getTimezoneForLocale(this.currentLanguage),
          headless: options.headless !== undefined ? options.headless : true
        });
        console.log(`[MCP] Creating browser manager with locale: ${this.currentLanguage}`);
        await browserManager.initialize();
        console.log(`[MCP] Browser manager initialized`);
        
        this.pageParser = new PageParser(browserManager, 'mcp-parser');
        await this.pageParser.initialize();
        console.log(`[MCP] Page parser initialized`);
      }
      
      // Parse the page
      console.log(`[MCP] Starting page parsing`);
      const result = await this.pageParser.parse(url, options);
      
      console.log(`[MCP] === PARSE PAGE COMPLETED ===`);
      console.log(`[MCP] Successfully parsed page: ${result.title}`);
      console.log(`[MCP] Content length: ${result.content?.length || 0} characters`);
      console.log(`[MCP] Status code: ${result.statusCode}`);
      return result;
    } catch (error) {
      console.error(`[MCP] === PARSE PAGE FAILED ===`);
      console.error(`[MCP] Error parsing page:`, error.message);
      console.error(`[MCP] Stack trace:`, error.stack);
      throw error;
    }
  }

  getTimezoneForLocale(locale) {
    // Map common locales to timezones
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
    
    // Cleanup page parser if it exists
    if (this.pageParser) {
      await this.pageParser.destroy();
      this.pageParser = null;
    }
  }
}

// Example usage
async function main() {
  const server = new SearchMCPServer();
  
  console.log('Available tools:', server.getTools().map(t => t.name));
  
  // Example: Search for a keyword
  try {
    console.log('\n--- Searching Google for "cloudflare" ---');
    const results = await server.handleToolCall('search', { keyword: 'cloudflare', engine: 'google' });
    console.log('Results:', JSON.stringify(results, null, 2));
  } catch (error) {
    console.error('Search failed:', error.message);
  }
  
  // Cleanup
  await server.cleanup();
}

// Export for use as MCP server
export default SearchMCPServer;

// Run example if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}
