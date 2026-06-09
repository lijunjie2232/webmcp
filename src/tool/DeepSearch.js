import BrowserManager from '../BrowserManager.js';
import PageParser from './PageParser.js';
import GoogleSearch from '../engine/GoogleSearch.js';
import BingSearch from '../engine/BingSearch.js';
import DuckDuckGoSearch from '../engine/DuckDuckGoSearch.js';
import YahooJapanSearch from '../engine/YahooJapanSearch.js';
import { normalizeUrlForDedup } from '../SearchManager.js';
import { scoreResultRelevance } from '../engine/SearchEngineBase.js';

const DEFAULT_DEEP_SEARCH_BUDGET_MS = 22000;
const DEEP_SEARCH_ENGINE_TIMEOUT_MS = 8000;
const DEEP_SEARCH_NAV_TIMEOUT_MS = 8000;
const DEEP_SEARCH_PARSE_TIMEOUT_MS = 10000;

class DeepSearch {
  constructor(options = {}) {
    this.browserManager = new BrowserManager(options);

    // Default settings, can be overridden by env vars or options
    const envParserNum = process.env.DEEP_SEARCH_PARALLEL_NUM ? parseInt(process.env.DEEP_SEARCH_PARALLEL_NUM) : null;
    this.parserNum = options.parserNum !== undefined ? options.parserNum : (envParserNum || 5);

    const envEngines = process.env.DEEP_SEARCH_ENGINES ? process.env.DEEP_SEARCH_ENGINES.split(',').map(e => e.trim()) : null;
    this.defaultEngines = options.engines || envEngines || ['yahoojapan'];

    const envMaxResults = process.env.DEEP_SEARCH_MAX_RESULTS ? parseInt(process.env.DEEP_SEARCH_MAX_RESULTS) : null;
    this.defaultMaxResultsPerEngine = options.maxResultsPerEngine !== undefined ? options.maxResultsPerEngine : (envMaxResults || 3);

    const envTimeout = process.env.DEEP_SEARCH_TIMEOUT_MS ? parseInt(process.env.DEEP_SEARCH_TIMEOUT_MS) : null;
    this.defaultBudgetMs =
      options.timeoutMs !== undefined
        ? options.timeoutMs
        : (envTimeout && envTimeout >= 2000 ? envTimeout : DEFAULT_DEEP_SEARCH_BUDGET_MS);

    console.error('[DeepSearch] Configuration initialized:', {
      parserNum: this.parserNum,
      defaultEngines: this.defaultEngines,
      defaultMaxResultsPerEngine: this.defaultMaxResultsPerEngine,
      defaultBudgetMs: this.defaultBudgetMs
    });

    this.initialized = false;
  }

  /**
   * Initialize the browser instance
   */
  async initialize() {
    if (!this.initialized || !this.browserManager.browser?.isConnected()) {
      await this.browserManager.initialize();
      this.initialized = true;
      console.error('[DeepSearch] Initialized with browser');
    }
  }

  /**
   * Get or create a search engine instance on-demand
   * @param {string} engineName - Name of the search engine ('google', 'bing', 'duckduckgo', 'yahoojapan')
   * @returns {Object} - Search engine instance
   */
  getEngine(engineName) {
    const engineOptions = {
      locale: this.browserManager.locale,
      timezoneId: this.browserManager.timezoneId,
      geolocation: this.browserManager.geolocation,
      headless: this.browserManager.headless,
      browserEngine: this.browserManager.engine
    };

    switch (engineName.toLowerCase()) {
      case 'google':
        return new GoogleSearch(engineOptions);
      case 'bing':
        return new BingSearch(engineOptions);
      case 'duckduckgo':
        return new DuckDuckGoSearch(engineOptions);
      case 'yahoojapan':
        return new YahooJapanSearch(engineOptions);
      default:
        throw new Error(`Unsupported search engine: ${engineName}`);
    }
  }

  /**
   * Deduplicate results across engines and boost URLs found by multiple engines
   * and matching more query terms.
   */
  deduplicateAndRank(results, keyword = '') {
    const urlMap = new Map();

    for (const item of results) {
      const key = normalizeUrlForDedup(item.url);
      if (urlMap.has(key)) {
        const existing = urlMap.get(key);
        existing.score += 1;
        if (!existing.engines.includes(item.engine)) {
          existing.engines.push(item.engine);
        }
        // Keep the longer snippet if current one is empty or shorter
        if ((item.snippet || '').length > (existing.snippet || '').length) {
          existing.snippet = item.snippet;
          existing.relevanceScore = keyword ? scoreResultRelevance(keyword, existing) : existing.relevanceScore;
        }
      } else {
        urlMap.set(key, {
          ...item,
          engines: [item.engine],
          score: 1,
          relevanceScore: keyword ? scoreResultRelevance(keyword, item) : 0,
          originalRank: urlMap.size
        });
      }
    }

    // Sort by cross-engine consensus score, then query-term relevance, then original rank
    return Array.from(urlMap.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
      return a.originalRank - b.originalRank;
    });
  }

  /**
   * Search a list of engines in parallel with proper cleanup and a hard timeout guard
   */
  async _searchEngines(keyword, engines, maxResultsPerEngine, searchOptions = {}) {
    const engineTimeout = searchOptions.timeout || DEEP_SEARCH_ENGINE_TIMEOUT_MS;

    const searchPromises = engines.map(async (engineName) => {
      let engine = null;
      let timeoutId = null;
      const runSearch = (async () => {
        try {
          engine = this.getEngine(engineName);
          const searchResult = await engine.search(keyword, {
            maxResults: maxResultsPerEngine,
            timeout: engineTimeout
          });

          return searchResult.results.slice(0, maxResultsPerEngine).map(result => ({
            ...result,
            engine: engineName
          }));
        } catch (error) {
          console.error(`[DeepSearch] Error with engine '${engineName}':`, error.message);
          return [];
        } finally {
          if (engine) {
            await engine.cleanup().catch(() => {});
          }
        }
      })();

      // Hard guard so a wedged engine never exceeds engineTimeout + small grace
      const guard = new Promise((resolve) => {
        timeoutId = setTimeout(() => {
          console.error(`[DeepSearch] Engine '${engineName}' timed out after ${engineTimeout}ms`);
          if (engine) {
            engine.cleanup().catch(() => {});
          }
          resolve([]);
        }, engineTimeout + 1000);
      });

      try {
        return await Promise.race([runSearch, guard]);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    });

    const searchResults = await Promise.all(searchPromises);
    return searchResults.flat();
  }

  _snippetFallback(result, errorMessage) {
    return {
      title: result.title,
      abstract: result.snippet || '',
      url: result.url,
      content: '',
      engine: result.engine,
      ...(result.engines.length > 1 && { engines: result.engines }),
      error: errorMessage
    };
  }

  /**
   * Perform search using specified engines and parse result pages
   * @param {string} keyword - Search keyword
   * @param {Object} options - Search options
   * @returns {Array<Object>} - Array of documents with title, abstract, url, and content
   */
  async deepSearch(keyword, options = {}) {
    console.error(`[DeepSearch] === DEEP SEARCH STARTED ===`);

    const engines = options.engines || this.defaultEngines;
    const maxResultsPerEngine = options.maxResultsPerEngine !== undefined ? options.maxResultsPerEngine : this.defaultMaxResultsPerEngine;
    const parserNum = options.parserNum !== undefined ? options.parserNum : this.parserNum;
    const budgetMs =
      options.timeoutMs !== undefined && options.timeoutMs >= 2000
        ? options.timeoutMs
        : this.defaultBudgetMs;

    console.error(`[DeepSearch] Keyword: "${keyword}", Engines: ${engines.join(', ')}, MaxResults: ${maxResultsPerEngine}, Parsers: ${parserNum}, Budget: ${budgetMs}ms`);

    const startTime = Date.now();
    const deadline = startTime + budgetMs;

    // Ensure browser is initialized
    await this.initialize();

    // Step 1: Collect search results from all specified engines in parallel
    const remainingForSearch = Math.max(2000, deadline - Date.now());
    const searchTimeout = Math.min(
      options.timeout || DEEP_SEARCH_ENGINE_TIMEOUT_MS,
      Math.max(2000, Math.floor(remainingForSearch / 2))
    );
    let rawResults = await this._searchEngines(keyword, engines, maxResultsPerEngine, {
      ...options,
      timeout: searchTimeout
    });

    // Automatic fallback if all requested engines returned 0 results and budget remains
    if (rawResults.length === 0 && options.fallback !== false) {
      const locale = (this.browserManager.locale || 'ja-JP').toLowerCase();
      const allEngines = locale.startsWith('ja')
        ? ['yahoojapan', 'google', 'duckduckgo', 'bing']
        : ['google', 'duckduckgo', 'bing', 'yahoojapan'];
      const requestedLower = new Set(engines.map(e => e.toLowerCase()));
      const fallbackEngines = allEngines.filter(e => !requestedLower.has(e));

      for (const fbEngine of fallbackEngines) {
        const remaining = deadline - Date.now();
        if (remaining < 4000) break;
        console.warn(`[DeepSearch] No results from requested engines, trying fallback '${fbEngine}'...`);
        rawResults = await this._searchEngines(keyword, [fbEngine], maxResultsPerEngine, {
          ...options,
          timeout: Math.min(searchTimeout, remaining - 2000)
        });
        if (rawResults.length > 0) break;
      }
    }

    // Deduplicate URLs across engines and rank consensus + relevance higher
    const allResults = this.deduplicateAndRank(rawResults, keyword);
    console.error(`[DeepSearch] Collected ${rawResults.length} raw results -> ${allResults.length} unique URLs`);

    if (allResults.length === 0) {
      console.warn('[DeepSearch] No search results found');
      return [];
    }

    // Step 2: Parse result pages with sliding-window concurrency bounded by overall deadline
    const concurrency = Math.max(1, parserNum);
    const maxRetries = options.maxRetries !== undefined ? options.maxRetries : 0;
    const maxContentLength = options.maxContentLength || 50000;
    const navLimit = options.navigationTimeout || DEEP_SEARCH_NAV_TIMEOUT_MS;
    const parseLimit = options.parseTimeout || DEEP_SEARCH_PARSE_TIMEOUT_MS;

    const documents = new Array(allResults.length).fill(null);
    const activeParsers = new Set();
    let nextIndex = 0;
    let timedOut = false;

    const worker = async () => {
      while (!timedOut) {
        const idx = nextIndex++;
        if (idx >= allResults.length) return;

        const result = allResults[idx];
        const remaining = deadline - Date.now();
        if (remaining < 500) {
          documents[idx] = this._snippetFallback(result, 'deep_search time budget exceeded');
          continue;
        }

        const tag = `page-${idx + 1}`;
        const parseOptions = {
          navigationTimeout: Math.min(navLimit, remaining),
          parseTimeout: Math.min(parseLimit, remaining),
          maxContentLength,
          maxRetries
        };

        const parser = new PageParser(this.browserManager, tag, parseOptions);
        activeParsers.add(parser);
        try {
          console.error(`[DeepSearch] Parsing URL: ${result.url}`);
          const parsed = await parser.parse(result.url, parseOptions);
          if (!timedOut) {
            documents[idx] = {
              title: parsed.title || result.title,
              abstract: result.snippet || '',
              url: result.url,
              content: parsed.content,
              engine: result.engine,
              ...(result.engines.length > 1 && { engines: result.engines })
            };
          }
        } catch (error) {
          console.error(`[DeepSearch] Failed to parse ${result.url}:`, error.message);
          if (!timedOut) {
            documents[idx] = this._snippetFallback(result, error.message);
          }
        } finally {
          activeParsers.delete(parser);
          await parser.destroy();
        }
      }
    };

    const workerCount = Math.min(concurrency, allResults.length);
    const allWorkers = Promise.all(Array.from({ length: workerCount }, () => worker()));

    const remainingBeforeWait = Math.max(0, deadline - Date.now());
    let deadlineTimer = null;
    const deadlinePromise = new Promise((resolve) => {
      deadlineTimer = setTimeout(() => {
        timedOut = true;
        console.error(`[DeepSearch] Reached ${budgetMs}ms budget; returning collected results`);
        for (const parser of activeParsers) {
          parser.destroy().catch(() => {});
        }
        resolve();
      }, remainingBeforeWait);
    });

    await Promise.race([allWorkers, deadlinePromise]);
    if (deadlineTimer) clearTimeout(deadlineTimer);

    // Fill snippet fallbacks for any results still in flight or unstarted when budget expired
    const finalDocs = documents.map((doc, idx) =>
      doc || this._snippetFallback(allResults[idx], 'deep_search time budget exceeded')
    );

    const duration = Date.now() - startTime;
    console.error(`[DeepSearch] === DEEP SEARCH COMPLETED (${duration}ms, ${finalDocs.length} docs) ===`);
    return finalDocs;
  }

  /**
   * Cleanup all resources
   */
  async cleanup() {
    await this.browserManager.close();
    this.initialized = false;
    console.error('[DeepSearch] Cleaned up');
  }
}

export default DeepSearch;
