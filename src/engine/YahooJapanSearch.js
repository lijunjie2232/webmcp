import SearchEngineBase from './SearchEngineBase.js';

class YahooJapanSearch extends SearchEngineBase {
  constructor(options = {}) {
    super('YahooJapan', 'https://search.yahoo.co.jp/search?p=', options);
  }

  async search(keyword, options = {}) {
    console.error(`[YahooJapan] Searching for: ${keyword}`);
    return await this.performSearch(keyword, options);
  }

  async extractResults(maxResults = 10) {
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
