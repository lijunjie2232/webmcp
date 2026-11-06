import SearchEngineBase from './SearchEngineBase.js';

const LOCALE_TO_DDG_REGION = {
  'ja-JP': 'jp-jp',
  'en-US': 'us-en',
  'en-GB': 'uk-en',
  'zh-CN': 'cn-zh',
  'ko-KR': 'kr-kr',
  'de-DE': 'de-de',
  'fr-FR': 'fr-fr',
  'es-ES': 'es-es',
  'it-IT': 'it-it',
  'pt-BR': 'br-pt',
  'ru-RU': 'ru-ru'
};

class DuckDuckGoSearch extends SearchEngineBase {
  constructor(options = {}) {
    super('DuckDuckGo', 'https://duckduckgo.com/html/?q=', options);
  }

  buildSearchUrl(keyword) {
    const { locale } = this.getLanguageRegion();
    const params = new URLSearchParams({ q: keyword });
    const kl = LOCALE_TO_DDG_REGION[locale];
    if (kl) {
      params.set('kl', kl);
    }
    return `https://duckduckgo.com/html/?${params.toString()}`;
  }

  async search(keyword, options = {}) {
    console.error(`[DuckDuckGo] Searching for: ${keyword}`);
    return await this.performSearch(keyword, options);
  }

  async extractResults(maxResults = 20) {
    // Check for DuckDuckGo bot/CAPTCHA challenge
    const isBlocked = await this.browserManager.evaluate(() => {
      if (document.querySelector('.anomaly-modal, #challenge-form')) return true;
      const bodyText = document.body?.innerText || '';
      return bodyText.includes('Unfortunately, bots use DuckDuckGo too');
    });

    if (isBlocked) {
      throw new Error('DuckDuckGo bot challenge detected');
    }

    const results = await this.browserManager.evaluate((limit) => {
      const extractedResults = [];
      const seenUrls = new Set();

      // DuckDuckGo HTML version uses .result__a for result titles/links
      const resultLinks = document.querySelectorAll('.result__a');

      for (const link of resultLinks) {
        // Skip ad results
        const resultContainer = link.closest('.result');
        if (resultContainer && (
          resultContainer.classList.contains('result--ad') ||
          resultContainer.querySelector('.badge--ad')
        )) {
          continue;
        }

        const href = link.href;
        const title = link.textContent.replace(/\s+/g, ' ').trim();

        // Skip DuckDuckGo ad redirects
        if (!href || href.includes('duckduckgo.com/y.js')) continue;

        // DuckDuckGo uses /l/?uddg= for redirects - these are valid search results
        const isRedirectLink = href.includes('/l/?uddg=') || href.includes('//duckduckgo.com/l/');
        const isNavLink = href.includes('duckduckgo.com') && !isRedirectLink;

        if (isNavLink || title.length <= 2) continue;

        // Decode redirect URL to get actual destination
        let finalUrl = href;
        if (isRedirectLink) {
          try {
            const urlObj = new URL(href);
            const uddgParam = urlObj.searchParams.get('uddg');
            if (uddgParam) {
              finalUrl = decodeURIComponent(uddgParam);
            }
          } catch (e) {
            // Keep original URL if decoding fails
          }
        }

        if (seenUrls.has(finalUrl)) continue;
        seenUrls.add(finalUrl);

        // Find snippet in parent result body
        let snippet = '';
        const parent = link.closest('.result__body') || resultContainer;
        if (parent) {
          const snippetElement = parent.querySelector('.result__snippet');
          if (snippetElement) {
            snippet = snippetElement.textContent.replace(/\s+/g, ' ').trim().substring(0, 350);
          }
        }

        extractedResults.push({
          title: title.substring(0, 200),
          url: finalUrl,
          snippet
        });

        if (extractedResults.length >= limit) break;
      }

      return extractedResults;
    }, maxResults);

    return results;
  }

  async waitForResults(options = {}) {
    const timeout = this.resolveTimeout(options, 10000);
    try {
      await this.browserManager.waitForSelector('.result__a, .results, .anomaly-modal', { state: 'attached', timeout });
    } catch (error) {
      console.warn('[DuckDuckGo] Could not find result selectors, proceeding anyway');
    }
  }
}

export default DuckDuckGoSearch;
