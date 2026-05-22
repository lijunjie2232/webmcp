import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pdf = require('pdf-parse');
import fs from 'fs';

async function test() {
    const buffer = fs.readFileSync('tests/debug-pdf.js'); // Not a PDF but let's see how it handles it or use the actual PDF if I had it.
    // Actually I fetched the PDF in the previous step but didn't save it.
    console.log('Keys:', Object.keys(pdf));
    console.log('PDFParse:', pdf.PDFParse);
    
    // Let's try to fetch the PDF again and test with the new library
    const url = 'https://www.city.yokohama.lg.jp/kanagawa/madoguchi-shisetsu/kuyakusho/sonota/lifestage.files/0014_20241010.pdf';
    try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        const nodeBuffer = Buffer.from(arrayBuffer);
        
        console.log('Attempting to parse with PDFParse...');
        // Based on common patterns for such TS libraries
        // Let's try to see if it's a static method or instance
        const parser = new pdf.PDFParse(nodeBuffer);
        const result = await parser.parse();
        console.log('Result text length:', result.text?.length);
        console.log('First 100 chars:', result.text?.substring(0, 100));
    } catch (e) {
        console.error('Failed:', e);
    }
}

test();
