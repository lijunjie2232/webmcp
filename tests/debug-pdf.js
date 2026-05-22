import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pdf = require('pdf-parse-fork');
import fetch from 'node-fetch';

async function testPdf() {
  const url = 'https://www.city.yokohama.lg.jp/kanagawa/madoguchi-shisetsu/kuyakusho/sonota/lifestage.files/0014_20241010.pdf';
  console.log('Fetching PDF:', url);
  
  try {
    const response = await fetch(url, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const buffer = await response.arrayBuffer();
    console.log('Buffer size:', buffer.byteLength);
    
    const nodeBuffer = Buffer.from(buffer);
    const data = await pdf(nodeBuffer);
    console.log('PDF Title:', data.info?.Title);
    console.log('Text content length:', data.text.length);
    console.log('First 200 chars:', data.text.substring(0, 200).replace(/\n/g, ' '));
    
  } catch (error) {
    console.error('Test failed:', error.message);
  }
}

testPdf();
