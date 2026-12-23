/* global window */
// Screenshots of every unit and building in the real 3D scene, for judging art changes.
// Usage: npm run gfx:review -- [out dir] [shot name...]   (needs Playwright's Chromium, or CHROME_PATH)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require('playwright-core')); }

const [out = 'temp/gfx', ...wanted] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const url = `${server.resolvedUrls.local[0]}src/scripts/gfx/review.html`;
const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
    const page = await browser.newPage({ viewport: { width: 2000, height: 1600 }, deviceScaleFactor: Number(process.env.DPR ?? 1) });
    page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.error('[page]', m.text()); });
    page.on('pageerror', e => console.error('[pageerror]', e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.review, null, { timeout: 60000 });
    const names = await page.evaluate(() => window.review.names);
    for (const name of wanted.length ? names.filter(n => wanted.includes(n)) : names) {
        const size = await page.evaluate(n => window.review.show(n), name);
        await page.screenshot({ path: `${out}/${name}.png`, clip: { x: 0, y: 0, ...size } });
        console.log(`${out}/${name}.png ${size.width}x${size.height}`);
    }
} finally {
    await browser.close();
    await server.close();
}
