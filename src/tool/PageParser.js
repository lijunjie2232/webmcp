import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { PDFParse } = require('pdf-parse');

const BLOCKED_EXTENSIONS = new Set([
  '.gif', '.jpg', '.jpeg', '.png', '.svg', '.webp', '.bmp', '.ico',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.mp4', '.webm', '.avi', '.mov', '.mp3', '.wav'
]);

const STYLESHEET_EXTENSIONS = new Set(['.css', '.scss', '.less']);

class PageParser {
  constructor(browserManager, tag = 'page', options = {}) {
    this.browserManager = browserManager;
    this.tag = tag;
    this.page = null;
    this.context = null;

    // Configuration options
    this.options = {
      blockStylesheets: options.blockStylesheets !== undefined ? options.blockStylesheets : true,
      maxContentLength: options.maxContentLength || 50000,
      navigationTimeout: options.navigationTimeout || 15000,
      parseTimeout: options.parseTimeout || 15000,
      maxRetries: options.maxRetries !== undefined ? options.maxRetries : 1,
      headless: options.headless !== undefined ? options.headless : true,
      ...options
    };
  }

  /**
   * Initialize a new page/tab for parsing
   */
  async initialize() {
    console.error(`[${this.tag}] Initializing page parser`);

    if (!this.browserManager) {
      throw new Error('BrowserManager is required');
    }

    if (!this.browserManager.browser || !this.browserManager.browser.isConnected()) {
      await this.browserManager.initialize();
    }

    // Create a new context and page
    this.context = await this.browserManager.browser.newContext({
      locale: this.browserManager.locale || 'ja-JP',
      timezoneId: this.browserManager.timezoneId || 'Asia/Tokyo',
      ...(this.browserManager.geolocation && { geolocation: this.browserManager.geolocation }),
      permissions: this.browserManager.geolocation ? ['geolocation'] : []
    });

    this.page = await this.context.newPage();

    // Block unnecessary resources to accelerate page load
    const blockList = ['image', 'media', 'font', 'imageset', 'other'];
    if (this.options.blockStylesheets) {
      blockList.push('stylesheet');
    }

    await this.page.route('**/*', (route) => {
      const resourceType = route.request().resourceType();
      const url = route.request().url();

      // Always allow PDF files
      let pathname = '';
      try {
        pathname = new URL(url).pathname.toLowerCase();
      } catch {
        pathname = url.toLowerCase().split('?')[0];
      }

      if (pathname.endsWith('.pdf')) {
        route.continue().catch(() => {});
        return;
      }

      const lastDot = pathname.lastIndexOf('.');
      const ext = lastDot !== -1 ? pathname.slice(lastDot) : '';
      const shouldBlockByExt =
        BLOCKED_EXTENSIONS.has(ext) ||
        (this.options.blockStylesheets && STYLESHEET_EXTENSIONS.has(ext));

      if (blockList.includes(resourceType) || shouldBlockByExt) {
        route.abort().catch(() => {});
      } else {
        route.continue().catch(() => {});
      }
    });

    return this.page;
  }

  /**
   * Load URL and extract cleaned text content for LLM
   * @param {string} url - The URL to parse
   * @param {Object} options - Parse options (overrides constructor options)
   * @returns {Object} - Object containing title, text content, and URL
   */
  async parse(url, options = {}) {
    console.error(`[${this.tag}] Parsing URL: ${url}`);

    const parseOptions = { ...this.options, ...options };
    const startTime = Date.now();
    const maxRetries = parseOptions.maxRetries !== undefined ? parseOptions.maxRetries : 1;

    let lastError;
    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      try {
        const result = await this._doParse(url, parseOptions);
        const duration = Date.now() - startTime;
        console.error(`[${this.tag}] Parsed "${result.title}" (${result.content?.length || 0} chars) in ${duration}ms`);
        return result;
      } catch (error) {
        lastError = error;
        if (attempt <= maxRetries) {
          console.error(`[${this.tag}] Attempt ${attempt} failed, retrying in ${attempt}s... (${error.message})`);
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        }
      }
    }

    const duration = Date.now() - startTime;
    console.error(`[${this.tag}] Parse failed after ${duration}ms: ${lastError?.message}`);
    throw lastError || new Error('Parse failed without error details');
  }

  /**
   * Internal parse implementation
   */
  async _doParse(url, options = {}) {
    if (!this.page || this.page.isClosed()) {
      await this.initialize();
    }

    const navigationTimeout = options.navigationTimeout || this.options.navigationTimeout || 15000;
    const waitStrategy = options.waitUntil || 'domcontentloaded';
    const parseTimeout = options.parseTimeout || this.options.parseTimeout || 15000;
    const maxLength = options.maxContentLength || this.options.maxContentLength || 50000;

    let response;
    let navigationError = null;
    let isPdf = false;

    try {
      response = await this.page.goto(url, {
        waitUntil: waitStrategy,
        timeout: navigationTimeout
      });

      // Check if response is a PDF
      if (response) {
        const contentType = response.headers()['content-type'] || '';
        const isPdfUrl = url.toLowerCase().split('?')[0].endsWith('.pdf');
        if (contentType.toLowerCase().includes('application/pdf') || isPdfUrl) {
          console.error(`[${this.tag}] Detected PDF content (Content-Type: ${contentType})`);
          isPdf = true;
        }
      }
    } catch (navError) {
      navigationError = navError;
      console.warn(`[${this.tag}] Navigation warning: ${navError.message}`);
    }

    // Handle PDF content specifically
    if (isPdf && response && response.status() === 200) {
      let parser = null;
      try {
        console.error(`[${this.tag}] Extracting text from PDF...`);
        parser = new PDFParse({
          url: url,
          disableRange: true,
          disableStream: true,
          stopAtErrors: false
        });

        let pdfData;
        const pdfTimeout = new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`PDF extraction timeout after ${parseTimeout}ms`)), parseTimeout)
        );
        try {
          pdfData = await Promise.race([parser.getText(), pdfTimeout]);
        } catch (urlError) {
          console.warn(`[${this.tag}] URL-based PDF parsing failed: ${urlError.message}. Trying buffer fallback...`);
          const buffer = await Promise.race([response.body(), pdfTimeout]);
          const header = buffer.toString('utf8', 0, 5);
          if (header !== '%PDF-') {
            throw new Error(`Invalid PDF signature: ${header}`);
          }
          const fallbackParser = new PDFParse({
            data: new Uint8Array(buffer),
            disableRange: true,
            disableStream: true,
            stopAtErrors: false
          });
          try {
            pdfData = await Promise.race([fallbackParser.getText(), pdfTimeout]);
          } finally {
            await fallbackParser.destroy().catch(() => {});
          }
        }

        const textContent = (pdfData.text || '')
          .split('\n')
          .map(line => line.trim())
          .filter(line => line.length > 0)
          .join('\n');

        const limitedContent = textContent.length > maxLength
          ? textContent.substring(0, maxLength) + '...\n[Content truncated due to length]'
          : textContent;

        return {
          title: decodeURIComponent(url.split('/').pop()?.split('?')[0] || 'PDF Document'),
          content: limitedContent,
          url: url,
          tag: this.tag,
          statusCode: response.status(),
          isPdf: true
        };
      } catch (pdfError) {
        console.error(`[${this.tag}] PDF extraction failed: ${pdfError.message}`);
      } finally {
        if (parser) {
          try {
            await parser.destroy();
          } catch {
            // Ignore
          }
        }
      }
    }

    // Check HTTP status
    let statusCode = 0;
    if (response) {
      statusCode = response.status();
      if (!response.ok()) {
        throw new Error(`HTTP ${response.status()}: ${response.statusText()}`);
      }
    }

    // Extract title (bounded so a wedged page cannot hang for Playwright's 30s default)
    let title = '';
    try {
      title = await Promise.race([
        this.page.title(),
        new Promise((resolve) => setTimeout(() => resolve(''), Math.min(parseTimeout, 2000)))
      ]);
    } catch (e) {
      console.warn(`[${this.tag}] Could not extract title: ${e.message}`);
    }

    // Wait briefly for client-rendered SPA pages (e.g., React/Vue) if body is initially empty
    try {
      const spaWaitMs = Math.min(parseTimeout, 2500);
      const initialLen = await Promise.race([
        this.page.evaluate(() => (document.body?.textContent || '').trim().length),
        new Promise(resolve => setTimeout(() => resolve(100), 1500))
      ]);
      if (initialLen < 100) {
        await this.page.waitForFunction(
          () => (document.body?.textContent || '').trim().length >= 100,
          { timeout: spaWaitMs }
        ).catch(() => {});
      }
    } catch {
      // Proceed with whatever content is available
    }

    // Extract cleaned text content optimized for LLM with timeout
    let textContent = '';
    try {
      textContent = await Promise.race([
        this.page.evaluate(() => {
          // Clone body or operate carefully so we remove noise elements cleanly
          const noiseSelectors = [
            'script', 'style', 'noscript', 'svg', 'img', 'iframe', 'canvas', 'video', 'audio',
            'nav', 'header', 'footer', 'aside',
            '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]', '[role="complementary"]',
            '.advertisement', '.ad', '.ads', '.cookie-banner', '.cookie-notice', '.share-buttons', '.breadcrumb'
          ].join(', ');

          document.querySelectorAll(noiseSelectors).forEach(el => el.remove());

          // Prefer main content containers that actually have substantial text (>= 200 chars)
          const selectors = [
            'main', 'article', '[role="main"]',
            '#main-content', '.main-content',
            '#entry-content', '.entry-content',
            '#post-content', '.post-content',
            '#content', '.content',
            '.article', '.post', 'section.content', 'div.content-area'
          ];

          let mainContent = null;
          for (const selector of selectors) {
            const candidate = document.querySelector(selector);
            if (candidate && (candidate.innerText || '').trim().length >= 200) {
              mainContent = candidate;
              break;
            }
          }

          if (!mainContent) {
            mainContent = document.body;
          }

          // Preserve meaningful http(s) hyperlinks inline as Markdown [text](url)
          // so LLMs can follow deeper references inside the page.
          if (mainContent) {
            const pageBase = (location.href || '').split('#')[0];
            mainContent.querySelectorAll('a[href]').forEach((a) => {
              const rawHref = (a.getAttribute('href') || '').trim();
              if (!rawHref || rawHref.startsWith('#') || /^(javascript|mailto|tel):/i.test(rawHref)) {
                return;
              }
              let absUrl = '';
              try {
                absUrl = new URL(rawHref, location.href).href;
              } catch {
                absUrl = a.href || '';
              }
              if (!/^https?:\/\//i.test(absUrl)) return;
              if (absUrl.split('#')[0] === pageBase && absUrl.includes('#')) return;

              const label = (a.innerText || a.textContent || '').replace(/\s+/g, ' ').trim();
              if (!label || label.includes(absUrl)) return;
              a.textContent = `[${label}](${absUrl})`;
            });
          }

          const rawText = mainContent ? mainContent.innerText : '';

          // Clean up lines while preserving full paragraphs (do NOT drop long paragraphs!)
          return rawText
            .split('\n')
            .map(line => line.replace(/\s+/g, ' ').trim())
            .filter(line => line.length > 0)
            .filter((line, index, arr) => index === 0 || line !== arr[index - 1])
            .join('\n');
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Content extraction timeout after ${parseTimeout}ms`)), parseTimeout)
        )
      ]);
    } catch (extractError) {
      console.warn(`[${this.tag}] Content extraction warning: ${extractError.message}`);
      try {
        textContent = await Promise.race([
          this.page.evaluate(() => (document.body ? (document.body.textContent || '') : '')),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Fallback content extraction timeout')), 3000)
          )
        ]);
      } catch (e) {
        console.warn(`[${this.tag}] Fallback content extraction also failed: ${e.message}`);
      }
    }

    const limitedContent = textContent.length > maxLength
      ? textContent.substring(0, maxLength) + '...\n[Content truncated due to length]'
      : textContent;

    if (!limitedContent && navigationError) {
      throw navigationError;
    }

    return {
      title: title,
      content: limitedContent,
      url: url,
      tag: this.tag,
      statusCode: statusCode,
      navigationError: navigationError ? navigationError.message : null
    };
  }

  /**
   * Parse multiple URLs sequentially using the same page
   */
  async parseMultiple(urls, options = {}) {
    if (!this.page) {
      await this.initialize();
    }

    const results = [];
    for (const url of urls) {
      try {
        const result = await this.parse(url, options);
        results.push(result);
      } catch (error) {
        results.push({
          url,
          error: error.message,
          tag: this.tag
        });
      }
    }
    return results;
  }

  /**
   * Destroy the page and clean up resources
   */
  async destroy() {
    const closeWithTimeout = (promise, ms = 2000) =>
      Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))]).catch(() => {});

    if (this.page) {
      const page = this.page;
      this.page = null;
      if (!page.isClosed()) {
        await closeWithTimeout(page.close());
      }
    }

    if (this.context) {
      const context = this.context;
      this.context = null;
      await closeWithTimeout(context.close());
    }
  }
}

export default PageParser;
