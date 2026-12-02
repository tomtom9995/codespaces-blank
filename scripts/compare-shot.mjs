// Fixed-camera screenshot of the demo for before/after comparisons.
// Usage: node scripts/compare-shot.mjs <name> [ticks] [auto]
//   auto = keep the game's own start camera instead of the fixed one
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const name = process.argv[2] ?? 'compare';
const ticks = Number(process.argv[3] ?? 900);
const auto = process.argv[4] === 'auto';
const server = await preview({ preview: { port: 4195, host: '127.0.0.1' } });
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(String(e)));
await p.goto('http://127.0.0.1:4195/?scenario=demo&seed=7');
await p.waitForTimeout(800);
await p.evaluate(
  ([n, keep]) => {
    const g = window.__game;
    g.skip(n);
    g.setSpeed(0);
    if (!keep) {
      const rig = g.game.view.rig;
      rig.yaw = Math.PI / 4;
      rig.distance = 30;
      rig.focus(6, 9);
    }
    document.querySelector('.tip')?.remove();
  },
  [ticks, auto],
);
await p.waitForTimeout(1500);
await p.screenshot({ path: `screenshots/${name}.png` });
await b.close();
server.httpServer.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`screenshots/${name}.png`);
