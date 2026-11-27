import GoogleSearch from './engine/GoogleSearch.js';
import BingSearch from './engine/BingSearch.js';
import DuckDuckGoSearch from './engine/DuckDuckGoSearch.js';
import YahooJapanSearch from './engine/YahooJapanSearch.js';

const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'fbclid', 'gclid', 'yclid', 'msclkid', 'mc_cid', 'mc_eid', 'ref'
]);

export function normalizeUrlForDedup(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    for (const key of Array.from(u.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        u.searchParams.delete(key);
      }
    }
    let normalized = u.toString();
    if (normalized.endsWith('/') && u.pathname !== '/') {
      normalized = normalized.slice(0, -1);
    }
    return normalized;
  } catch {
    return rawUrl.trim().replace(/\/$/, '');
  }
}

const SEARCH_CACHE_TTL_MS = 60_000;
const SEARCH_CACHE_MAX_ENTRIES = 100;

class SearchManager {
  constructor(options = {}) {
    this.options = options;
    this.cache = new Map();
  }

  _cacheKey(engine, keyword, options = {}) {
    const locale = (options.locale || this.options.locale || 'ja-JP').toLowerCase();
    const maxResults = options.maxResults || 10;
    return `${engine.toLowerCase()}|${locale}|${maxResults}|${String(keyword || '').trim()}`;
  }

  _getCached(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value;
  }

  _setCached(key, value) {
    if (!value || !Array.isArray(value.results) || value.results.length === 0) return;
    if (this.cache.size >= SEARCH_CACHE_MAX_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
    this.cache.set(key, { value, expiresAt: Date.now() + SEARCH_CACHE_TTL_MS });
  }

  getEngine(engineName, overrideOptions = {}) {
    const engineOptions = { ...this.options, ...overrideOptions };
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
        return null;
    }
  }

  getFallbackOrder(primaryEngine) {
    const locale = (this.options.locale || 'ja-JP').toLowerCase();
    const order = locale.startsWith('ja')
      ? ['yahoojapan', 'google', 'duckduckgo', 'bing']
      : ['google', 'duckduckgo', 'bing', 'yahoojapan'];
    return order.filter(e => e !== primaryEngine.toLowerCase());
  }

  async _searchSingleEngine(keyword, engine, options = {}) {
    const startTime = Date.now();
    const cacheKey = this._cacheKey(engine, keyword, options);
    const cached = this._getCached(cacheKey);
    if (cached) {
      console.error(`[SearchManager] Cache hit for ${engine} ("${keyword}", ${cached.results.length} results)`);
      return cached;
    }

    const searchEngine = this.getEngine(engine, options);

    if (!searchEngine) {
      console.error(`[SearchManager] Error: Unsupported search engine: ${engine}`);
      throw new Error(`Unsupported search engine: ${engine}. Supported engines: google, bing, duckduckgo, yahoojapan`);
    }

    try {
      console.error(`[SearchManager] Starting search on ${engine} for keyword: "${keyword}"`);
      const results = await searchEngine.search(keyword, options);
      const duration = Date.now() - startTime;

      this._setCached(cacheKey, results);
      console.error(`[SearchManager] Completed ${engine} in ${duration}ms (${results.results.length} results)`);
      return results;
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[SearchManager] Failed ${engine} after ${duration}ms: ${error.message}`);
      throw error;
    } finally {
      try {
        await searchEngine.cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  async search(keyword, engine = 'google', options = {}) {
    console.error(`[SearchManager] === SEARCH STARTED ===`);
    console.error(`[SearchManager] Keyword: "${keyword}", Engine: ${engine}`);

    const enableFallback = options.fallback !== false;
    let primaryError = null;

    try {
      const primaryResult = await this._searchSingleEngine(keyword, engine, options);
      if (primaryResult.results.length > 0 || !enableFallback) {
        return primaryResult;
      }
      console.warn(`[SearchManager] Engine '${engine}' returned 0 results, trying fallback engines...`);
    } catch (error) {
      primaryError = error;
      if (!enableFallback || error.message.startsWith('Unsupported search engine')) {
        throw error;
      }
      console.warn(`[SearchManager] Engine '${engine}' failed (${error.message}), trying fallback engines...`);
    }

    // Try fallback engines in priority order
    for (const fallbackEngine of this.getFallbackOrder(engine)) {
      try {
        const fallbackResult = await this._searchSingleEngine(keyword, fallbackEngine, options);
        if (fallbackResult.results.length > 0) {
          console.error(`[SearchManager] Fallback succeeded with '${fallbackEngine}' (${fallbackResult.results.length} results)`);
          return {
            ...fallbackResult,
            fallbackFrom: engine
          };
        }
      } catch (fbError) {
        console.warn(`[SearchManager] Fallback engine '${fallbackEngine}' also failed: ${fbError.message}`);
      }
    }

    if (primaryError) {
      throw primaryError;
    }

    return {
      engine,
      keyword,
      results: [],
      timestamp: new Date().toISOString()
    };
  }

  async searchMultipleEngines(keyword, engines = ['google', 'bing', 'duckduckgo'], options = {}) {
    console.error(`[SearchManager] === SEARCH MULTIPLE ENGINES STARTED ===`);
    console.error(`[SearchManager] Keyword: "${keyword}", Engines: ${engines.join(', ')}`);

    const startTime = Date.now();

    // Execute searches in parallel (disable per-engine fallback to avoid duplicate work)
    const perEngineOptions = { ...options, fallback: false };
    const searchPromises = engines.map(async (engine) => {
      try {
        const result = await this._searchSingleEngine(keyword, engine, perEngineOptions);
        return { engine, result };
      } catch (error) {
        console.error(`[SearchManager] Failed to search on ${engine}:`, error.message);
        return { engine, error: error.message };
      }
    });

    const searchResults = await Promise.all(searchPromises);
    const results = {};
    searchResults.forEach(({ engine, result, error }) => {
      if (error) {
        results[engine] = { error, engine, keyword, timestamp: new Date().toISOString() };
      } else {
        results[engine] = result;
      }
    });

    const duration = Date.now() - startTime;
    const successfulEngines = Object.keys(results).filter(key => !results[key].error);
    const failedEngines = Object.keys(results).filter(key => results[key].error);

    console.error(`[SearchManager] === SEARCH MULTIPLE ENGINES COMPLETED (${duration}ms) ===`);
    console.error(`[SearchManager] Successful: ${successfulEngines.length} (${successfulEngines.join(', ')})`);
    if (failedEngines.length > 0) {
      console.error(`[SearchManager] Failed: ${failedEngines.length} (${failedEngines.join(', ')})`);
    }

    return results;
  }

  async cleanup() {
    // Individual engines clean up their own page/context after each search.
  }

  getAvailableEngines() {
    return ['google', 'bing', 'duckduckgo', 'yahoojapan'];
  }
}

export default SearchManager;
