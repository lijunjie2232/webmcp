import { Camoufox } from 'camoufox-js';
import { launch as launchCloakBrowser } from 'cloakbrowser';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Project root is 1 level up from src/ (third/webmcp/)
const PROJECT_ROOT = path.resolve(__dirname, '../');
const BROWSER_DIR = path.join(PROJECT_ROOT, 'browser');
const CLOAKBROWSER_PATH = path.join(BROWSER_DIR, 'cloakbrowser', 'chrome');

const DEFAULT_ENGINE = 'camoufox';
const SUPPORTED_ENGINES = ['camoufox', 'cloakbrowser'];
const DEFAULT_LOCALE = 'ja-JP';

const SHORT_LOCALE_MAP = {
  ja: 'ja-JP',
  jp: 'ja-JP',
  en: 'en-US',
  zh: 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-hant': 'zh-TW',
  ko: 'ko-KR',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES',
  it: 'it-IT',
  pt: 'pt-BR',
  ru: 'ru-RU',
  ar: 'ar-SA',
  hi: 'hi-IN',
};

/**
 * Normalize locale strings to a full BCP-47 language-REGION tag (e.g. "ja" -> "ja-JP").
 * camoufox-js crashes inside StatisticalLocaleSelector.loadLanguageData when given
 * a bare 2-letter language code without a region ("Cannot read properties of undefined (reading 'filter')").
 */
export function normalizeLocale(locale) {
  if (!locale || typeof locale !== 'string') {
    return DEFAULT_LOCALE;
  }

  const cleaned = locale.trim().replace(/_/g, '-');
  if (!cleaned) {
    return DEFAULT_LOCALE;
  }

  const mapped = SHORT_LOCALE_MAP[cleaned.toLowerCase()];
  if (mapped) {
    return mapped;
  }

  const parts = cleaned.split('-').filter(Boolean);
  if (parts.length >= 2) {
    const lang = parts[0].toLowerCase();
    const region = parts[parts.length - 1].toUpperCase();
    if (/^[a-z]{2,3}$/.test(lang) && /^[A-Z]{2}$/.test(region)) {
      return `${lang}-${region}`;
    }
  }

  return DEFAULT_LOCALE;
}

class BrowserManager {
  static sharedBrowser = null;
  static launchPromise = null;

  constructor(options = {}) {
    this.browser = null;
    this.context = null;
    this.page = null;
    // Default locale and timezone settings
    this.locale = normalizeLocale(options.locale);
    this.timezoneId = options.timezoneId || 'Asia/Tokyo';
    this.geolocation = options.geolocation || { latitude: 35.6895, longitude: 139.6917 };
    this.headless = options.headless !== undefined ? options.headless : true; // Default to headless mode
    this.blockResources = options.blockResources !== undefined ? options.blockResources : true;
    // Browser engine: options.browserEngine > BROWSER_ENGINE env > camoufox
    this.engine = (options.browserEngine || process.env.BROWSER_ENGINE || DEFAULT_ENGINE).toLowerCase();
    if (!SUPPORTED_ENGINES.includes(this.engine)) {
      console.warn(`Unknown browser engine "${this.engine}", falling back to ${DEFAULT_ENGINE}`);
      this.engine = DEFAULT_ENGINE;
    }
  }

  async initialize() {
    if (BrowserManager.sharedBrowser && BrowserManager.sharedBrowser.isConnected()) {
      this.browser = BrowserManager.sharedBrowser;
      return this.browser;
    }

    // Clear stale reference if browser disconnected
    if (BrowserManager.sharedBrowser && !BrowserManager.sharedBrowser.isConnected()) {
      BrowserManager.sharedBrowser = null;
      BrowserManager.launchPromise = null;
    }

    if (BrowserManager.launchPromise) {
      this.browser = await BrowserManager.launchPromise;
      return this.browser;
    }

    BrowserManager.launchPromise = (async () => {
      console.error(`[BrowserManager] Launching browser with ${this.engine}...`);
      let browser;

      if (this.engine === 'cloakbrowser') {
        const executablePath = fs.existsSync(CLOAKBROWSER_PATH) ? CLOAKBROWSER_PATH : undefined;
        if (executablePath) {
          console.error(`[BrowserManager] Using custom CloakBrowser binary: ${executablePath}`);
        }
        browser = await launchCloakBrowser({
          ...(executablePath && { executablePath }),
          headless: this.headless
        });
      } else {
        this.locale = normalizeLocale(this.locale);
        browser = await Camoufox({
          headless: this.headless,
          locale: this.locale
        });
      }

      browser.on('disconnected', () => {
        if (BrowserManager.sharedBrowser === browser) {
          BrowserManager.sharedBrowser = null;
          BrowserManager.launchPromise = null;
        }
      });

      console.error('[BrowserManager] Browser launched successfully');
      BrowserManager.sharedBrowser = browser;
      return browser;
    })().catch((error) => {
      // Reset launchPromise so subsequent calls can retry launching
      BrowserManager.launchPromise = null;
      BrowserManager.sharedBrowser = null;
      throw error;
    });

    this.browser = await BrowserManager.launchPromise;
    return this.browser;
  }

  async createPage() {
    if (!this.browser || !this.browser.isConnected()) {
      await this.initialize();
    }

    // Clean up any existing page/context on this instance before creating a new one
    if (this.page || this.context) {
      await this.close();
      await this.initialize();
    }

    // Create a new browser context with locale and timezone settings
    this.context = await this.browser.newContext({
      locale: this.locale,
      timezoneId: this.timezoneId,
      ...(this.geolocation && { geolocation: this.geolocation }),
      permissions: this.geolocation ? ['geolocation'] : []
    });

    this.page = await this.context.newPage();
    console.error(`[BrowserManager] New page created with locale: ${this.locale}, timezone: ${this.timezoneId}`);

    if (this.blockResources) {
      const blockedTypes = new Set(['image', 'media', 'font', 'stylesheet', 'imageset', 'other']);
      const blockedTrackerRe = /(?:doubleclick\.net|googlesyndication\.com|google-analytics\.com|googletagmanager\.com|ads-twitter\.com|connect\.facebook\.net|yimg\.jp\/bdv|s\.yimg\.jp\/images\/listing)/i;
      // Block unnecessary resources & analytics trackers to accelerate page load
      await this.page.route('**/*', (route) => {
        const req = route.request();
        if (blockedTypes.has(req.resourceType()) || blockedTrackerRe.test(req.url())) {
          route.abort().catch(() => {});
        } else {
          route.continue().catch(() => {});
        }
      });
    }

    return this.page;
  }

  async navigateTo(url, options = {}) {
    if (!this.page || this.page.isClosed()) {
      await this.createPage();
    }

    const navOptions = {
      waitUntil: 'domcontentloaded',
      timeout: 15000,
      ...options
    };

    console.error(`[BrowserManager] Navigating to: ${url}`);
    await this.page.goto(url, navOptions);
    console.error('[BrowserManager] Navigation completed');

    return this.page;
  }

  async getContent() {
    if (!this.page) {
      throw new Error('No page available');
    }

    return await this.page.content();
  }

  async getTextContent() {
    if (!this.page) {
      throw new Error('No page available');
    }

    return await this.page.evaluate(() => document.body.innerText);
  }

  async getTitle() {
    if (!this.page) {
      throw new Error('No page available');
    }

    return await this.page.title();
  }

  async takeScreenshot(screenshotPath = 'screenshot.png') {
    if (!this.page) {
      throw new Error('No page available');
    }

    await this.page.screenshot({ path: screenshotPath });
    console.error(`[BrowserManager] Screenshot saved as ${screenshotPath}`);
    return screenshotPath;
  }

  async evaluate(script, arg) {
    if (!this.page) {
      throw new Error('No page available');
    }

    return arg !== undefined
      ? await this.page.evaluate(script, arg)
      : await this.page.evaluate(script);
  }

  async close() {
    if (this.page) {
      try {
        if (!this.page.isClosed()) {
          await this.page.close();
        }
      } catch (e) {
        // Ignore close errors
      }
      this.page = null;
    }

    if (this.context) {
      try {
        await this.context.close();
      } catch (e) {
        // Ignore context close errors
      }
      this.context = null;
    }

    // Don't close the shared browser here, as it might be used by other instances
    this.browser = null;
  }

  // Static method to completely shutdown the browser
  static async closeBrowser() {
    if (BrowserManager.sharedBrowser) {
      console.error('[BrowserManager] Closing shared browser...');
      try {
        await BrowserManager.sharedBrowser.close();
      } catch (e) {
        // Ignore close errors
      }
      BrowserManager.sharedBrowser = null;
      BrowserManager.launchPromise = null;
      console.error('[BrowserManager] Shared browser closed');
    }
  }

  // Method to wait for specific elements or conditions
  async waitForSelector(selector, options = {}) {
    if (!this.page) {
      throw new Error('No page available');
    }

    const normalizedOptions = typeof options === 'number' ? { timeout: options } : options;
    return await this.page.waitForSelector(selector, normalizedOptions);
  }

  // Method to click on elements
  async click(selector) {
    if (!this.page) {
      throw new Error('No page available');
    }

    await this.page.click(selector);
  }

  // Method to fill input fields
  async fill(selector, value) {
    if (!this.page) {
      throw new Error('No page available');
    }

    await this.page.fill(selector, value);
  }

  // Method to get all links on the page
  async getAllLinks() {
    if (!this.page) {
      throw new Error('No page available');
    }

    return await this.page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a'));
      return links.map(link => ({
        text: link.textContent.trim(),
        href: link.href,
        title: link.title
      })).filter(link => link.href && link.text);
    });
  }

  // Method to extract search results (generic implementation)
  async extractSearchResults(resultSelector = '.g', titleSelector = 'h3', linkSelector = 'a', snippetSelector = '.VwiC3b') {
    if (!this.page) {
      throw new Error('No page available');
    }

    return await this.page.evaluate(({ resultSel, titleSel, linkSel, snippetSel }) => {
      const results = [];
      const resultElements = document.querySelectorAll(resultSel);

      resultElements.forEach(element => {
        const titleElement = element.querySelector(titleSel);
        const linkElement = element.querySelector(linkSel);
        const snippetElement = element.querySelector(snippetSel);

        if (titleElement && linkElement) {
          results.push({
            title: titleElement.textContent.trim(),
            url: linkElement.href,
            snippet: snippetElement ? snippetElement.textContent.trim() : ''
          });
        }
      });

      return results;
    }, { resultSel: resultSelector, titleSel: titleSelector, linkSel: linkSelector, snippetSel: snippetSelector });
  }
}

export default BrowserManager;
