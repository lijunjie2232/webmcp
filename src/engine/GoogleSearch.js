import SearchEngineBase from './SearchEngineBase.js';

class GoogleSearch extends SearchEngineBase {
  constructor(options = {}) {
    super('Google', 'https://www.google.com/search?q=', options);
  }

  buildSearchUrl(keyword, options = {}) {
    const { lang, region } = this.getLanguageRegion();
    const params = new URLSearchParams({
      q: keyword,
      hl: lang,
      gl: region.toLowerCase()
    });
    if (options.maxResults && options.maxResults > 10) {
      params.set('num', String(Math.min(options.maxResults, 30)));
    }
    return `https://www.google.com/search?${params.toString()}`;
  }

  async search(keyword, options = {}) {
    console.error(`[Google] Searching for: ${keyword}`);
    return await this.performSearch(keyword, options);
  }

  async extractResults(maxResults = 20) {
    const page = this.browserManager.page;
    if (!page) {
      return [];
    }

    // Detect Google CAPTCHA / bot block page early
    const currentUrl = page.url();
    if (currentUrl.includes('/sorry/') || currentUrl.includes('consent.google.com')) {
      throw new Error(`Google blocked search request (${currentUrl.split('?')[0]})`);
    }

    // Extract structured organic results using h3 headings inside #search / #rso
    const rawResults = await this.browserManager.evaluate((limit) => {
      const extractedResults = [];
      const seenKeys = new Set();

      // Strategy 1: Structured organic results via h3 inside anchor tags in #search or #rso
      const container = document.querySelector('#rso') || document.querySelector('#search') || document.body;
      const headings = Array.from(container.querySelectorAll('a h3'));

      for (const h3 of headings) {
        const link = h3.closest('a[href]');
        if (!link) continue;

        const href = link.href;
        const title = h3.textContent.trim();
        if (!href || !title) continue;

        // Allow external URLs as well as Google's /goto? and /url? redirect URLs
        const isGoogleRedirect = href.includes('google.com/goto?') || href.includes('google.com/url?');
        const isGoogleInternal = href.includes('google.com') && !isGoogleRedirect;
        if (isGoogleInternal || seenKeys.has(href)) continue;

        seenKeys.add(href);

        // Locate the enclosing result card for snippet extraction
        const card = h3.closest('div.N54PNb, div.MjjYud, div.g, div[data-hveid]');
        let snippet = '';

        if (card) {
          const snippetSelectors = [
            '.VwiC3b',
            '[data-sncf="1"]',
            '[data-sncf]',
            '.IsZvec',
            '.lEBKkf',
            'span.aCOpRe'
          ];
          for (const sel of snippetSelectors) {
            const el = card.querySelector(sel);
            if (el) {
              const text = el.textContent.trim();
              if (text.length > 15) {
                snippet = text.substring(0, 350);
                break;
              }
            }
          }

          // Fallback snippet extraction from card text excluding title & URL breadcrumb
          if (!snippet) {
            const lines = card.innerText
              .split('\n')
              .map(l => l.trim())
              .filter(l => l.length > 20 && !l.includes(title) && !l.startsWith('http'));
            if (lines.length > 0) {
              snippet = lines[0].substring(0, 350);
            }
          }
        }

        extractedResults.push({
          title: title.substring(0, 200),
          url: href,
          snippet
        });

        if (extractedResults.length >= limit * 2) break;
      }

      return extractedResults;
    }, maxResults);

    // Resolve Google redirect URLs (/url?q=... and /goto?url=...) in parallel
    const resolved = await Promise.all(
      rawResults.slice(0, maxResults + 3).map(async (item) => {
        let finalUrl = item.url;

        try {
          if (finalUrl.includes('google.com/url?')) {
            const urlObj = new URL(finalUrl);
            const target = urlObj.searchParams.get('q') || urlObj.searchParams.get('url');
            if (target && target.startsWith('http')) {
              finalUrl = target;
            }
          } else if (finalUrl.includes('google.com/goto?')) {
            // Resolve Google's encrypted /goto?url=... redirect via non-following GET
            const resp = await page.context().request.get(finalUrl, {
              maxRedirects: 0,
              timeout: 5000
            });
            const location = resp.headers()['location'];
            if (location && location.startsWith('http')) {
              finalUrl = location;
            }
          }
        } catch (err) {
          console.warn(`[Google] Failed to resolve redirect URL: ${err.message}`);
        }

        return {
          ...item,
          url: finalUrl
        };
      })
    );

    // Filter out any unresolved google.com links
    return resolved.filter(r => r.url && !r.url.includes('google.com/goto?') && !r.url.includes('google.com/search'));
  }

  async waitForResults(options = {}) {
    const timeout = this.resolveTimeout(options, 10000);
    try {
      await this.browserManager.waitForSelector('#search a h3, #rso a h3, div.N54PNb, div.MjjYud, div.g', { state: 'attached', timeout });
    } catch (error) {
      try {
        await this.browserManager.waitForSelector('#search', { state: 'attached', timeout: Math.min(timeout, 3000) });
      } catch (e) {
        console.warn('[Google] Could not find specific result selectors, proceeding anyway');
      }
    }
  }
}

export default GoogleSearch;
