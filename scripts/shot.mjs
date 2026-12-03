// Screenshot the production build in an iPhone-sized, touch-enabled viewport.
// Usage: npm run build && npm run shot [-- --query "scenario=demo&debug=1" --name demo-debug]
import { existsSync, mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const { values } = parseArgs({
  options: {
    query: { type: 'string', default: 'scenario=demo' },
    name: { type: 'string', default: 'demo' },
    wait: { type: 'string', default: '1500' },
    scale: { type: 'string', default: '2' },
  },
});

if (!existsSync('dist/index.html')) {
  console.error('dist/ missing – run `npm run build` first.');
  process.exit(1);
}

const executablePath =
  process.env.CHROME_PATH ||
  ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p));

const server = await preview({ preview: { port: 4173, strictPort: false, host: '127.0.0.1' } });
const url = server.resolvedUrls?.local[0] ?? 'http://127.0.0.1:4173/';

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: Number(values.scale),
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${url}?${values.query}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(Number(values.wait));
  mkdirSync('screenshots', { recursive: true });
  const file = `screenshots/${values.name}.png`;
  await page.screenshot({ path: file });
  console.log(`Saved ${file} (${url}?${values.query})`);
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}

if (errors.length) {
  console.error('Page errors:\n' + errors.join('\n'));
  process.exit(1);
}
