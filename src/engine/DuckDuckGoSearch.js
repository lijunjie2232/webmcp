import SearchEngineBase, { filterIrrelevantResults } from './SearchEngineBase.js';

const DDG_HTTP_HEADERS = {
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
      .replace(/<(?:br|\/p|\/div|\/li)\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  ).replace(/\s+/g, ' ').trim();
}

function parseDuckDuckGoHtml(html, limit = 10) {
  if (
    html.includes('anomaly-modal') ||
    html.includes('id="challenge-form"') ||
    html.includes('Unfortunately, bots use DuckDuckGo too')
  ) {
    throw new Error('DuckDuckGo bot challenge detected');
  }

  const results = [];
  const seenUrls = new Set();
  const blocks = html.split(/class="result\s+results_links/);

  for (let i = 1; i < blocks.length; i++) {
    const block = blocks[i].slice(0, 6000);
    if (block.includes('result--ad') || block.includes('badge--ad')) continue;

    const linkMatch = block.match(/<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)
      || block.match(/<a[^>]*href="([^"]+)"[^>]*class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;

    let href = decodeHtmlEntities(linkMatch[1]).trim();
    if (href.startsWith('//')) href = `https:${href}`;
    if (!href || href.includes('duckduckgo.com/y.js')) continue;

    const isRedirect = href.includes('/l/?uddg=') || href.includes('duckduckgo.com/l/');
    if (href.includes('duckduckgo.com') && !isRedirect) continue;

    let finalUrl = href;
    if (isRedirect) {
      try {
        const uddg = new URL(href, 'https://duckduckgo.com').searchParams.get('uddg');
        if (uddg) finalUrl = decodeURIComponent(uddg);
      } catch {
        // keep original href
      }
    }

    const title = stripHtmlTags(linkMatch[2]);
    if (!title || title.length <= 2 || seenUrls.has(finalUrl)) continue;
    seenUrls.add(finalUrl);

    const snippetMatch = block.match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i);
    const snippet = snippetMatch ? stripHtmlTags(snippetMatch[1]).substring(0, 350) : '';

    results.push({
      title: title.substring(0, 200),
      url: finalUrl,
      snippet
    });

    if (results.length >= limit) break;
  }

  return results;
}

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
    const maxResults = options.maxResults || 10;
    const timeout = options.timeout || 15000;

    if (options.useBrowser !== true) {
      try {
        const httpStart = Date.now();
        const url = this.buildSearchUrl(keyword);
        const res = await fetch(url, {
          headers: DDG_HTTP_HEADERS,
          signal: AbortSignal.timeout(Math.min(timeout, 6000))
        });
        if (res.ok) {
          const html = await res.text();
          const parsed = parseDuckDuckGoHtml(html, maxResults);
          const normalized = this.normalizeResults(parsed, maxResults);
          const results = filterIrrelevantResults(keyword, normalized);
          if (results.length > 0) {
            console.error(`[DuckDuckGo] HTTP fast-path succeeded in ${Date.now() - httpStart}ms (${results.length} results)`);
            return {
              engine: this.name,
              keyword,
              results,
              timestamp: new Date().toISOString()
            };
          }
        }
      } catch (err) {
        console.warn(`[DuckDuckGo] HTTP fast-path failed (${err.message}), falling back to browser`);
      }
    }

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
