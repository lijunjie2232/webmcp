import SearchEngineBase, { filterIrrelevantResults } from './SearchEngineBase.js';

const HTTP_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ja,en-US;q=0.7,en;q=0.3'
};

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&middot;/g, '·')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));
}

function stripHtmlTags(str) {
  return decodeHtmlEntities(
    String(str || '')
      .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  ).replace(/\s+/g, ' ').trim();
}

function isInternalYahooUrl(href) {
  if (!href) return true;
  return (
    href.startsWith('javascript:') ||
    href.includes('search.yahoo.co.jp') ||
    href.includes('auctions.yahoo.co.jp') ||
    href.includes('shopping.yahoo.co.jp') ||
    href.includes('rdsig.yahoo.co.jp') ||
    href.includes('yahoo.co.jp/search')
  );
}

function parseYahooJapanHtml(html, limit = 20) {
  const results = [];
  const seenUrls = new Set();
  const blocks = html.split(/class="sw-Card\s+(?:Algo|Base)\b/);

  for (let i = 1; i < blocks.length; i++) {
    const block = blocks[i].slice(0, 14000);
    const titleLinkMatch = block.match(/class="sw-Card__title"[\s\S]*?<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!titleLinkMatch) continue;

    const href = decodeHtmlEntities(titleLinkMatch[1]).trim();
    if (isInternalYahooUrl(href) || seenUrls.has(href)) continue;

    const h3Match = titleLinkMatch[2].match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    let title = stripHtmlTags(h3Match ? h3Match[1] : titleLinkMatch[2]);
    if (!title || title.length < 2) continue;

    seenUrls.add(href);

    let snippet = '';
    const summaryMatch = block.match(/class="[^"]*(?:sw-Card__summary|sw-Card__section--summary)[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div)>/i);
    if (summaryMatch) {
      const text = stripHtmlTags(summaryMatch[1]);
      if (text.length > 15 && text !== title) {
        snippet = text.substring(0, 350);
      }
    }

    results.push({
      title: title.substring(0, 200),
      url: href,
      snippet
    });

    if (results.length >= limit) break;
  }

  return results;
}

class YahooJapanSearch extends SearchEngineBase {
  constructor(options = {}) {
    super('YahooJapan', 'https://search.yahoo.co.jp/search?p=', options);
  }

  buildSearchUrl(keyword, options = {}) {
    const encodedKeyword = encodeURIComponent(keyword);
    const start = options.start && options.start > 1 ? `&ei=UTF-8&x=nl&b=${options.start}` : '';
    return `${this.baseUrl}${encodedKeyword}${start}`;
  }

  async _fetchPageHtml(url, timeoutMs) {
    const res = await fetch(url, {
      headers: HTTP_HEADERS,
      signal: AbortSignal.timeout(Math.max(2000, timeoutMs))
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  }

  async searchViaHttp(keyword, maxResults, timeoutMs) {
    const pageCount = Math.min(3, Math.max(1, Math.ceil(maxResults / 10)));
    const urls = Array.from({ length: pageCount }, (_, idx) =>
      this.buildSearchUrl(keyword, { start: idx * 10 + 1 })
    );

    const htmlPages = await Promise.all(
      urls.map((url, idx) =>
        this._fetchPageHtml(url, timeoutMs).catch((err) => {
          if (idx === 0) throw err;
          console.warn(`[YahooJapan] HTTP pagination page ${idx + 1} failed: ${err.message}`);
          return '';
        })
      )
    );

    const combined = [];
    for (const html of htmlPages) {
      if (!html) continue;
      combined.push(...parseYahooJapanHtml(html, maxResults));
    }

    const normalized = this.normalizeResults(combined, maxResults);
    const results = filterIrrelevantResults(keyword, normalized);
    return {
      engine: this.name,
      keyword,
      results,
      timestamp: new Date().toISOString()
    };
  }

  async search(keyword, options = {}) {
    console.error(`[YahooJapan] Searching for: ${keyword}`);
    const maxResults = options.maxResults || 10;
    const totalTimeout = options.timeout || 15000;

    // Fast path: direct SSR HTML fetch (avoids headless browser cold-start & JS overhead)
    if (options.useBrowser !== true) {
      try {
        const httpStart = Date.now();
        const httpResult = await this.searchViaHttp(keyword, maxResults, Math.min(totalTimeout, 8000));
        if (httpResult.results.length > 0) {
          console.error(`[YahooJapan] HTTP fast-path succeeded in ${Date.now() - httpStart}ms (${httpResult.results.length} results)`);
          return httpResult;
        }
        console.warn('[YahooJapan] HTTP fast-path returned 0 results, falling back to browser');
      } catch (err) {
        console.warn(`[YahooJapan] HTTP fast-path failed (${err.message}), falling back to browser`);
      }
    }

    const deadline = Date.now() + totalTimeout;

    // Browser fallback: Yahoo Japan renders ~10 organic results per page; paginate when more are requested.
    const firstPage = await this.performSearch(keyword, {
      ...options,
      maxResults,
      start: 1
    });

    if (maxResults <= 10 || firstPage.results.length >= maxResults) {
      return firstPage;
    }

    const combined = [...firstPage.results];
    const maxPages = Math.min(3, Math.ceil(maxResults / 10));

    for (let pageIndex = 1; pageIndex < maxPages; pageIndex++) {
      const remaining = deadline - Date.now();
      if (remaining < 2500 || combined.length >= maxResults) break;

      try {
        const nextPage = await this.performSearch(keyword, {
          ...options,
          maxResults,
          start: pageIndex * 10 + 1,
          timeout: remaining
        });
        if (!nextPage.results.length) break;
        combined.push(...nextPage.results);
      } catch (error) {
        console.warn(`[YahooJapan] Pagination page ${pageIndex + 1} failed: ${error.message}`);
        break;
      }
    }

    const normalized = this.normalizeResults(combined, maxResults);
    const results = filterIrrelevantResults(keyword, normalized);
    return {
      engine: this.name,
      keyword,
      results,
      timestamp: new Date().toISOString()
    };
  }

  async extractResults(maxResults = 20) {
    const results = await this.browserManager.evaluate((limit) => {
      const extractedResults = [];
      const seenUrls = new Set();

      const isInternalYahooUrl = (href) => {
        if (!href) return true;
        return (
          href.startsWith('javascript:') ||
          href.includes('search.yahoo.co.jp') ||
          href.includes('auctions.yahoo.co.jp') ||
          href.includes('shopping.yahoo.co.jp') ||
          href.includes('rdsig.yahoo.co.jp') ||
          href.includes('yahoo.co.jp/search')
        );
      };

      // Strategy 1: Target organic result cards (.sw-Card.Algo or .sw-CardBase with .sw-Card__title)
      const algoCards = Array.from(document.querySelectorAll('.sw-Card.Algo, .sw-CardBase'));

      for (const card of algoCards) {
        const link = card.querySelector('.sw-Card__title a[href], a.sw-Card__titleInner[href]');
        if (!link) continue;

        const href = link.href;
        if (isInternalYahooUrl(href) || seenUrls.has(href)) continue;

        // Extract clean title from h3 / .sw-Card__titleMain instead of link.textContent (which includes breadcrumbs)
        const h3 = card.querySelector('.sw-Card__title h3, h3.sw-Card__titleMain, h3');
        let title = h3 ? h3.textContent.trim() : '';
        if (!title) {
          title = link.textContent.trim().split('\n')[0].trim();
        }
        if (!title || title.length < 2) continue;

        seenUrls.add(href);

        // Extract clean snippet from .sw-Card__summary
        let snippet = '';
        const snippetSelectors = [
          '.sw-Card__summary',
          '.sw-Card__section--summary',
          '.fs-small',
          '.fc-falcon',
          '.snippet',
          'p'
        ];
        for (const sel of snippetSelectors) {
          const el = card.querySelector(sel);
          if (el) {
            const text = el.textContent.replace(/\s+/g, ' ').trim();
            if (text.length > 15 && text !== title) {
              snippet = text.substring(0, 350);
              break;
            }
          }
        }

        extractedResults.push({
          title: title.substring(0, 200),
          url: href,
          snippet
        });

        if (extractedResults.length >= limit) break;
      }

      // Strategy 2: Fallback if Yahoo Japan changes card markup
      if (extractedResults.length === 0) {
        const container = document.querySelector('#web') || document.body;
        const links = Array.from(container.querySelectorAll('a[href]'));

        for (const link of links) {
          const href = link.href;
          if (isInternalYahooUrl(href) || href.includes('yahoo.co.jp') || seenUrls.has(href)) continue;

          const h3 = link.querySelector('h3');
          const title = (h3 ? h3.textContent : link.textContent).replace(/\s+/g, ' ').trim();
          if (title.length < 8 || title.length > 250) continue;

          seenUrls.add(href);

          let snippet = '';
          const parent = link.closest('li, div[data-yjcontainer], .searchResult, section');
          if (parent) {
            const p = parent.querySelector('p');
            if (p) {
              snippet = p.textContent.replace(/\s+/g, ' ').trim().substring(0, 350);
            }
          }

          extractedResults.push({
            title: title.substring(0, 200),
            url: href,
            snippet
          });

          if (extractedResults.length >= limit) break;
        }
      }

      return extractedResults;
    }, maxResults);

    return results;
  }

  async waitForResults(options = {}) {
    const timeout = this.resolveTimeout(options, 10000);
    try {
      await this.browserManager.waitForSelector('.sw-Card.Algo, .sw-CardBase, .searchResult, #web', { state: 'attached', timeout });
    } catch (error) {
      console.warn('[YahooJapan] Could not find specific result selectors, proceeding anyway');
    }
  }
}

export default YahooJapanSearch;
