import BrowserManager from '../BrowserManager.js';

const STOP_TERMS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were',
  'of', 'in', 'to', 'on', 'at', 'by', 'an', 'or', 'is', 'as'
]);

function normalizeForMatch(input) {
  return String(input || '')
    .normalize('NFKC')
    .toLowerCase();
}

function isDateOrNumericTerm(term) {
  return term.replace(/[0-9年月日時分\-/.:～~]/g, '').length === 0;
}

export function extractQueryTerms(keyword) {
  const normalized = normalizeForMatch(keyword);
  const allTerms = [];
  const contentTerms = [];
  const seen = new Set();

  for (const raw of normalized.split(/[\s・/、。,「」『』()（）"'|]+/)) {
    const term = raw.trim();
    if (!term) continue;
    if (/^[\x00-\x7f]$/.test(term) || STOP_TERMS.has(term)) continue;
    if (seen.has(term)) continue;
    seen.add(term);
    allTerms.push(term);
    if (!isDateOrNumericTerm(term)) {
      contentTerms.push(term);
    }
  }

  return { allTerms, contentTerms };
}

export function scoreResultRelevance(keyword, item) {
  const { allTerms, contentTerms } = extractQueryTerms(keyword);
  const terms = contentTerms.length > 0 ? contentTerms : allTerms;
  if (terms.length === 0) return 0;
  const haystack = normalizeForMatch(`${item.title || ''} ${item.snippet || ''} ${item.url || ''}`);
  let score = 0;
  for (const term of terms) {
    if (haystack.includes(term)) score += 1;
  }
  return score;
}

export function filterIrrelevantResults(keyword, results) {
  const { allTerms, contentTerms } = extractQueryTerms(keyword);
  if (allTerms.length < 2 || contentTerms.length === 0) {
    return results;
  }
  return results.filter((item) => {
    const haystack = normalizeForMatch(`${item.title || ''} ${item.snippet || ''} ${item.url || ''}`);
    return contentTerms.some((term) => haystack.includes(term));
  });
}

class SearchEngineBase {
  constructor(name, baseUrl, options = {}) {
    this.name = name;
    this.baseUrl = baseUrl;
    this.options = options;
    this.browserManager = new BrowserManager(options);
  }

  // Abstract method to be implemented by child classes
  async search(keyword, options = {}) {
    throw new Error('Method "search" must be implemented by child classes');
  }

  // Abstract method to extract results specific to each search engine
  async extractResults(maxResults = 20) {
    throw new Error('Method "extractResults" must be implemented by child classes');
  }

  // Parse locale (e.g. "ja-JP" -> { lang: "ja", region: "JP" })
  getLanguageRegion() {
    const locale = this.browserManager.locale || 'ja-JP';
    const [lang = 'ja', region = 'JP'] = locale.split(/[-_]/);
    return {
      locale,
      lang: lang.toLowerCase(),
      region: region.toUpperCase()
    };
  }

  // Parse timeout from either a number or an options object
  resolveTimeout(options, defaultTimeout = 10000) {
    if (typeof options === 'number') {
      return options;
    }
    return (options && typeof options.timeout === 'number') ? options.timeout : defaultTimeout;
  }

  // Common method to build search URL
  buildSearchUrl(keyword, options = {}) {
    const encodedKeyword = encodeURIComponent(keyword);
    return `${this.baseUrl}${encodedKeyword}`;
  }

  // Clean and normalize extracted results
  normalizeResults(results, maxResults = 20) {
    const seen = new Set();
    const cleaned = [];

    for (const item of results) {
      if (!item || !item.url || !item.title) continue;

      let url = item.url.trim();
      if (!/^https?:\/\//i.test(url)) continue;

      // Deduplicate by URL (ignoring trailing slash)
      const dedupKey = url.replace(/\/$/, '');
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const title = item.title.replace(/\s+/g, ' ').trim().substring(0, 200);
      const snippet = (item.snippet || '').replace(/\s+/g, ' ').trim().substring(0, 350);

      if (!title) continue;

      cleaned.push({ title, url, snippet });
      if (cleaned.length >= maxResults) break;
    }

    return cleaned;
  }

  // Common method to perform search using browser
  async performSearch(keyword, options = {}) {
    const maxResults = options.maxResults || 20;
    const timeout = options.timeout || 15000;
    const deadline = Date.now() + timeout;

    try {
      const searchUrl = this.buildSearchUrl(keyword, options);
      await this.browserManager.navigateTo(searchUrl, {
        waitUntil: options.waitUntil || 'domcontentloaded',
        timeout
      });

      // Wait for results to load within the remaining search budget
      const remaining = deadline - Date.now();
      if (remaining > 500) {
        try {
          await this.waitForResults({ timeout: Math.min(remaining, 8000) });
        } catch (error) {
          console.warn(`[${this.name}] Could not find specific result selectors, proceeding anyway`);
        }
      }

      // Extract results using the specific implementation
      const rawResults = await this.extractResults(maxResults);
      const normalized = this.normalizeResults(rawResults, maxResults);
      const results = filterIrrelevantResults(keyword, normalized);
      if (results.length < normalized.length) {
        console.warn(
          `[${this.name}] Filtered ${normalized.length - results.length} irrelevant result(s) for "${keyword}" (kept ${results.length})`
        );
      }

      return {
        engine: this.name,
        keyword: keyword,
        results: results,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      console.error(`[${this.name}] Error during search:`, error.message);
      throw error;
    }
  }

  // Common method to wait for search results to load
  async waitForResults(options = {}) {
    const timeout = this.resolveTimeout(options, 10000);
    await this.browserManager.waitForSelector('body', { state: 'attached', timeout });
  }

  // Cleanup method
  async cleanup() {
    await this.browserManager.close();
  }

  // Method to get browser manager instance (for advanced usage)
  getBrowserManager() {
    return this.browserManager;
  }
}

export default SearchEngineBase;
