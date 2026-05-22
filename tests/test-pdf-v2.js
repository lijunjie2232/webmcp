import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { PDFParse } = require('pdf-parse');

async function run() {
    const url = 'https://www.city.yokohama.lg.jp/kanagawa/madoguchi-shisetsu/kuyakusho/sonota/lifestage.files/0014_20241010.pdf';
    console.log('Testing PDFParse with URL:', url);
    try {
        const parser = new PDFParse({ url });
        const result = await parser.getText();
        // The user's snippet says result.text, let's check if it returns an object or a string
        console.log('Result type:', typeof result);
        const text = typeof result === 'string' ? result : result.text;
        console.log('Text length:', text?.length);
        console.log('First 200 chars:', text?.substring(0, 200).replace(/\n/g, ' '));
        await parser.destroy();
    } catch (e) {
        console.error('Failed:', e);
    }
}

run();
