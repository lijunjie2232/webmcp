
import assert from 'assert';
import DeepSearch from '../src/tool/DeepSearch.js';

// Mock BrowserManager to avoid actual browser initialization
// We don't need to actually call initialize() for this test
class MockBrowserManager {
  constructor(options) {
    this.options = options;
  }
  async initialize() {}
}

// Replace the real BrowserManager with the mock for testing
// This is a simple way to test the constructor logic without side effects
import BrowserManager from '../src/BrowserManager.js';

async function testDeepSearchOptions() {
  console.log('Running tests for DeepSearch option precedence...');

  // Test Case 1: Default values (no env, no options)
  console.log('\nCase 1: Default values');
  process.env.DEEP_SEARCH_PARALLEL_NUM = '';
  process.env.DEEP_SEARCH_ENGINES = '';
  process.env.DEEP_SEARCH_MAX_RESULTS = '';
  
  const ds1 = new DeepSearch();
  assert.strictEqual(ds1.parserNum, 2, 'Default parserNum should be 2');
  assert.deepStrictEqual(ds1.defaultEngines, ['yahoojapan'], 'Default engines should be [yahoojapan]');
  assert.strictEqual(ds1.defaultMaxResultsPerEngine, 3, 'Default maxResults should be 3');
  console.log('✓ Default values passed');

  // Test Case 2: Environment variables
  console.log('\nCase 2: Environment variables');
  process.env.DEEP_SEARCH_PARALLEL_NUM = '5';
  process.env.DEEP_SEARCH_ENGINES = 'google,bing';
  process.env.DEEP_SEARCH_MAX_RESULTS = '10';
  
  const ds2 = new DeepSearch();
  assert.strictEqual(ds2.parserNum, 5, 'parserNum should be read from env');
  assert.deepStrictEqual(ds2.defaultEngines, ['google', 'bing'], 'engines should be read from env');
  assert.strictEqual(ds2.defaultMaxResultsPerEngine, 10, 'maxResults should be read from env');
  console.log('✓ Environment variables passed');

  // Test Case 3: Constructor options override environment variables
  console.log('\nCase 3: Constructor options override env vars');
  const ds3 = new DeepSearch({
    parserNum: 1,
    engines: ['duckduckgo'],
    maxResultsPerEngine: 2
  });
  assert.strictEqual(ds3.parserNum, 1, 'parserNum option should override env');
  assert.deepStrictEqual(ds3.defaultEngines, ['duckduckgo'], 'engines option should override env');
  assert.strictEqual(ds3.defaultMaxResultsPerEngine, 2, 'maxResults option should override env');
  console.log('✓ Constructor options override passed');

  // Test Case 4: Zero and falsy values in options
  console.log('\nCase 4: Falsy values in options');
  const ds4 = new DeepSearch({
    parserNum: 0,
    maxResultsPerEngine: 0
  });
  // parserNum uses undefined check, but engines/maxResults use fallback
  assert.strictEqual(ds4.parserNum, 0, 'parserNum: 0 should be respected');
  // maxResultsPerEngine uses undefined check too
  assert.strictEqual(ds4.defaultMaxResultsPerEngine, 0, 'maxResultsPerEngine: 0 should be respected');
  console.log('✓ Falsy values passed');

  console.log('\nAll tests passed successfully!');
}

// Clear env before starting
delete process.env.DEEP_SEARCH_PARALLEL_NUM;
delete process.env.DEEP_SEARCH_ENGINES;
delete process.env.DEEP_SEARCH_MAX_RESULTS;

testDeepSearchOptions().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
