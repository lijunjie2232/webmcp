import SearchEngineBase from './SearchEngineBase.js';

class BingSearch extends SearchEngineBase {
  constructor(options = {}) {
    super('Bing', 'https://www.bing.com/search?q=', options);
  }

  buildSearchUrl(keyword, options = {}) {
    const { lang, region } = this.getLanguageRegion();
    const params = new URLSearchParams({
      q: keyword,
      setlang: lang,
      cc: region
    });
    if (options.maxResults && options.maxResults > 10) {
      params.set('count', String(Math.min(options.maxResults, 30)));
    }
    return `https://www.bing.com/search?${params.toString()}`;
  }

  async search(keyword, options = {}) {
    console.error(`[Bing] Searching for: ${keyword}`);
    return await this.performSearch(keyword, options);
  }

  async extractResults(maxResults = 10) {
    const rawResults = await this.browserManager.evaluate((limit) => {
      const extractedResults = [];
      const seenUrls = new Set();

      // Strategy 1: Standard organic results inside li.b_algo
      const algoItems = Array.from(document.querySelectorAll('li.b_algo'));

      for (const li of algoItems) {
        const linkElement = li.querySelector('h2 a[href]');
        if (!linkElement) continue;

        const href = linkElement.href;
        const title = linkElement.textContent.trim();
        if (!href || !title || seenUrls.has(href)) continue;

        seenUrls.add(href);

        // Extract clean snippet from Bing's caption/snippet elements
        let snippet = '';
        const snippetSelectors = [
          '.b_caption p',
          '.b_lineclamp2',
          '.b_lineclamp3',
          '.b_lineclamp4',
          '.b_algoSlug',
          'p'
        ];
        for (const sel of snippetSelectors) {
          const el = li.querySelector(sel);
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

        if (extractedResults.length >= limit * 2) break;
      }

      // Strategy 2: Fallback to general h2 a if li.b_algo not present
      if (extractedResults.length === 0) {
        const titleElements = document.querySelectorAll('#b_results h2 a[href], h2 a[href]');
        for (const linkElement of titleElements) {
          const href = linkElement.href;
          const title = linkElement.textContent.trim();

          const isSearchResult = href.includes('/ck/a?') || href.includes('/aclick?');
          const isBingNav = href.includes('bing.com') && !isSearchResult;
          if (!href || isBingNav || title.length <= 5 || seenUrls.has(href)) continue;

          seenUrls.add(href);

          let snippet = '';
          const container = linkElement.closest('li, div');
          if (container) {
            const p = container.querySelector('p');
            if (p) {
              snippet = p.textContent.replace(/\s+/g, ' ').trim().substring(0, 350);
            }
          }

          extractedResults.push({
            title: title.substring(0, 200),
            url: href,
            snippet
          });

          if (extractedResults.length >= limit * 2) break;
        }
      }

      return extractedResults;
    }, maxResults);

    // Decode Bing tracking URLs in Node.js context and filter ads & internal links
    const decodedResults = rawResults
      .filter(result => !result.url.includes('/aclick?'))
      .map(result => {
        let finalUrl = result.url;

        if (result.url.includes('/ck/a?')) {
          try {
            const urlObj = new URL(result.url);
            const encodedUrl = urlObj.searchParams.get('u');

            if (encodedUrl) {
              // Bing prefixes base64url-encoded URLs with 'a1'
              const cleanEncoded = encodedUrl.replace(/^a1/, '');
              const decodedUrl = Buffer.from(cleanEncoded, 'base64url').toString('utf-8');

              if (decodedUrl && decodedUrl.startsWith('http')) {
                finalUrl = decodedUrl;
              } else if (decodedUrl && decodedUrl.startsWith('/')) {
                finalUrl = new URL(decodedUrl, 'https://www.bing.com').toString();
              }
            }
          } catch (error) {
            console.warn(`[Bing] Failed to decode URL: ${error.message}`);
          }
        }

        const snippet = (result.snippet || '')
          .replace(/(?:…|\.\.\.)?詳細を表示$/u, '')
          .replace(/…詳細$/u, '')
          .trim();

        return {
          ...result,
          url: finalUrl,
          snippet
        };
      })
      .filter(result => {
        const url = result.url;
        const isBingInternal = url.includes('bing.com') && (
          url.includes('/shop') ||
          url.includes('/videos/search') ||
          url.includes('/images/search') ||
          url.includes('/news/search') ||
          url.includes('/search?')
        );
        return !isBingInternal;
      });

    return decodedResults;
  }

  async waitForResults(options = {}) {
    const timeout = this.resolveTimeout(options, 12000);
    try {
      await this.browserManager.waitForSelector('li.b_algo h2 a, #b_results h2 a', { state: 'attached', timeout });
    } catch (error) {
      console.warn('[Bing] Could not find result selectors, proceeding anyway');
    }
  }
}

export default BingSearch;
