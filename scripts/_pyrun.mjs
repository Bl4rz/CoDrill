import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const p = await b.newPage();
await p.goto('http://localhost:8766/index.html');
await p.waitForFunction(() => window.R, null, { timeout: 180000 });
console.log(JSON.stringify(await p.evaluate(() => window.R), null, 1));
await b.close();
