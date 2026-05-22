import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { PDFParse } = require('pdf-parse');
import fetch from 'node-fetch';

async function run() {
    const url = 'https://www.city.yokohama.lg.jp/kanagawa/madoguchi-shisetsu/kuyakusho/sonota/lifestage.files/0014_20241010.pdf';
    console.log('Testing PDFParse with Buffer...');
    try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        const nodeBuffer = Buffer.from(arrayBuffer);
        
        // Let's try passing the buffer to the constructor
        const parser = new PDFParse(nodeBuffer);
        const result = await parser.getText();
        console.log('Success with Buffer! Text length:', result.text?.length);
        await parser.destroy();
    } catch (e) {
        console.error('Failed with Buffer:', e.message);
        
        console.log('\nTesting PDFParse with { data: buffer }...');
        try {
            const response = await fetch(url);
            const arrayBuffer = await response.arrayBuffer();
            const nodeBuffer = Buffer.from(arrayBuffer);
            const parser = new PDFParse({ data: nodeBuffer });
            const result = await parser.getText();
            console.log('Success with { data: buffer }! Text length:', result.text?.length);
            await parser.destroy();
        } catch (e2) {
            console.error('Failed with { data: buffer }:', e2.message);
        }
    }
}

run();
