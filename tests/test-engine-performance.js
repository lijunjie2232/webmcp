import SearchMCPServer from '../src/SearchMCPServer.js';

async function runPerformanceTest() {
  const server = new SearchMCPServer();
  const keyword = '横浜市 婚姻届 必要書類';
  const engines = ['google', 'bing', 'duckduckgo', 'yahoojapan'];
  const performanceData = [];

  console.log(`=== MCP Engine Performance & Stability Test (deep_search) ===`);
  console.log(`Keyword: ${keyword}`);
  console.log(`Parameters: maxResultsPerEngine=3, parserNum=2\n`);

  for (const engine of engines) {
    console.log(`\n>>> Testing Engine: ${engine} ...`);
    const startTime = Date.now();
    let status = 'SUCCESS';
    let errorMsg = '';
    let docCount = 0;

    try {
      const results = await server.handleToolCall('deep_search', {
        keyword,
        engines: [engine],
        maxResultsPerEngine: 3,
        parserNum: 2
      });

      docCount = results.length;
      
      results.forEach((doc, index) => {
        console.log(`\n--- [${engine}] Document ${index + 1}: ${doc.title} ---`);
        console.log(`URL: ${doc.url}`);
        console.log(`Content Preview (first 500 chars):\n${doc.content?.substring(0, 500)}...`);
        console.log(`Full Content Length: ${doc.content?.length || 0} characters`);
        console.log('-'.repeat(50));
      });

    } catch (error) {
      status = 'FAILED';
      errorMsg = error.message;
      console.error(`[${engine}] Error: ${error.message}`);
    }

    const duration = Date.now() - startTime;
    performanceData.push({
      engine,
      status,
      duration: `${(duration / 1000).toFixed(2)}s`,
      docCount,
      error: errorMsg || '-'
    });
  }

  console.log('\n' + '='.repeat(60));
  console.log('PERFORMANCE SUMMARY');
  console.table(performanceData);
  console.log('='.repeat(60));

  await server.cleanup();
}

runPerformanceTest().catch(async (err) => {
  console.error('Fatal error in performance test:', err);
  process.exit(1);
});
