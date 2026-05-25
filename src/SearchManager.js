import GoogleSearch from './engine/GoogleSearch.js';
import BingSearch from './engine/BingSearch.js';
import DuckDuckGoSearch from './engine/DuckDuckGoSearch.js';
import YahooJapanSearch from './engine/YahooJapanSearch.js';

class SearchManager {
  constructor(options = {}) {
    this.options = options;
  }

  getEngine(engineName) {
    switch (engineName.toLowerCase()) {
      case 'google':
        return new GoogleSearch(this.options);
      case 'bing':
        return new BingSearch(this.options);
      case 'duckduckgo':
        return new DuckDuckGoSearch(this.options);
      case 'yahoojapan':
        return new YahooJapanSearch(this.options);
      default:
        return null;
    }
  }

  async search(keyword, engine = 'google', options = {}) {
    console.log(`[SearchManager] === SEARCH STARTED ===`);
    console.log(`[SearchManager] Keyword: "${keyword}"`);
    console.log(`[SearchManager] Engine: ${engine}`);
    console.log(`[SearchManager] Options:`, JSON.stringify(options, null, 2));
    
    const startTime = Date.now();
    const searchEngine = this.getEngine(engine);
    
    if (!searchEngine) {
      console.error(`[SearchManager] Error: Unsupported search engine: ${engine}`);
      throw new Error(`Unsupported search engine: ${engine}. Supported engines: google, bing, duckduckgo, yahoojapan`);
    }

    try {
      console.log(`[SearchManager] Starting search on ${engine} for keyword: "${keyword}"`);
      const results = await searchEngine.search(keyword, options);
      const duration = Date.now() - startTime;
      
      console.log(`[SearchManager] === SEARCH COMPLETED ===`);
      console.log(`[SearchManager] Engine: ${engine}`);
      console.log(`[SearchManager] Duration: ${duration}ms`);
      console.log(`[SearchManager] Found ${results.results.length} results`);
      
      // Cleanup
      await searchEngine.cleanup();
      
      return results;
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[SearchManager] === SEARCH FAILED ===`);
      console.error(`[SearchManager] Engine: ${engine}`);
      console.error(`[SearchManager] Duration: ${duration}ms`);
      console.error(`[SearchManager] Error:`, error.message);
      
      // Cleanup on error too
      try {
        await searchEngine.cleanup();
      } catch (cleanupError) {
        // Ignore cleanup errors
      }
      
      throw error;
    }
  }

  async searchMultipleEngines(keyword, engines = ['google', 'bing', 'duckduckgo'], options = {}) {
    console.log(`[SearchManager] === SEARCH MULTIPLE ENGINES STARTED ===`);
    console.log(`[SearchManager] Keyword: "${keyword}"`);
    console.log(`[SearchManager] Engines: ${engines.join(', ')}`);
    console.log(`[SearchManager] Options:`, JSON.stringify(options, null, 2));
    
    const startTime = Date.now();
    
    // Execute searches in parallel to save time
    const searchPromises = engines.map(async (engine) => {
      try {
        console.log(`[SearchManager] Searching on engine: ${engine}`);
        // We use the shared instances, but since BrowserManager now supports shared browser,
        // it's safer, though engines still share their own page property.
        // For true safety, we should create fresh instances or ensure engines are stateless.
        // For now, let's keep it sequential per engine instance but parallel across different engines.
        const result = await this.search(keyword, engine, options);
        console.log(`[SearchManager] Successfully searched on ${engine}, found ${result.results?.length || 0} results`);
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
    
    console.log(`[SearchManager] === SEARCH MULTIPLE ENGINES COMPLETED ===`);
    console.log(`[SearchManager] Duration: ${duration}ms`);
    console.log(`[SearchManager] Successful engines: ${successfulEngines.length} (${successfulEngines.join(', ')})`);
    if (failedEngines.length > 0) {
      console.log(`[SearchManager] Failed engines: ${failedEngines.length} (${failedEngines.join(', ')})`);
    }
    
    return results;
  }

  async cleanup() {
    // No-op as engines are cleaned up after each search
    // and BrowserManager handles the shared browser instance.
  }

  getAvailableEngines() {
    return ['google', 'bing', 'duckduckgo', 'yahoojapan'];
  }
}

export default SearchManager;
