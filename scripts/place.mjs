// Placing check (PL-4): on iPhone, iPad (landscape) and a Mac with a mouse, a
// table set including a turn must stand after at most three gestures:
// pick the set, turn it, tap the floor. Runs in CI after the build.
// Usage: npm run build && npm run place [-- --only iphone]
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { preview } from "vite";

const { values } = parseArgs({ options: { only: { type: "string" } } });
const VIEWPORTS = [
  { id: "iphone", width: 390, height: 844, touch: true },
  { id: "ipad", width: 1180, height: 820, touch: true },
  { id: "mac", width: 1280, height: 800, touch: false },
].filter((v) => !values.only || v.id === values.only);

if (!existsSync("dist/index.html")) {
  console.error("dist/ missing – run `npm run build` first.");
  process.exit(1);
}
const executablePath =
  process.env.CHROME_PATH ||
  ["/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find((p) => existsSync(p));
const server = await preview({ preview: { port: 4175, strictPort: false, host: "127.0.0.1" } });
const url = server.resolvedUrls?.local[0] ?? "http://127.0.0.1:4175/";
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

let failed = 0;
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    isMobile: vp.touch,
    hasTouch: vp.touch,
    locale: "de-DE",
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${url}?scenario=demo&lang=de`);
  await page.waitForFunction(() => window.__game && document.querySelector(".chip.cash")?.textContent, null, { timeout: 90000 });
  // Setup (not counted): pause, clear the dining tables, open the build bar.
  const target = await page.evaluate(() => {
    const g = window.__game;
    g.setSpeed?.(0);
    const tables = g.sim.objects.filter((o) => o.type === "table2" || o.type === "table4" || o.type === "chair");
    let spot = null;
    for (const o of tables) {
      if (!spot && o.type === "table4") spot = { x: o.x, z: o.z };
      g.game.command({ type: "sell", id: o.id });
    }
    g.sim.cash = 50000;
    g.game.view.objects.sync(g.sim.objects);
    g.game.setMode("build");
    return spot;
  });
  await page.waitForTimeout(600);
  // Screen point over the target cell (scan, since the camera is tilted).
  const point = await page.evaluate((t) => {
    const rig = window.__game.game.view.rig;
    const c = document.querySelector("canvas").getBoundingClientRect();
    let best = null;
    for (let y = c.top + 10; y < c.bottom - 10; y += 6)
      for (let x = c.left + 10; x < c.right - 10; x += 6) {
        const hit = rig.pickGround(x, y);
        if (!hit) continue;
        const d = Math.abs(hit.x - (t.x + 1)) + Math.abs(hit.z - (t.z + 0.5));
        if (!best || d < best.d) best = { x, y, d };
      }
    return best;
  }, target);
  const tablesBefore = await page.evaluate(() => window.__game.sim.objects.filter((o) => o.type === "table4").length);
  const tap = async (x, y) => (vp.touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const tapEl = async (loc) => {
    const box = await loc.boundingBox();
    if (!box) throw new Error("control not visible");
    await tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  let gestures = 0;
  try {
    await tapEl(page.locator(".catalog-item.is-set").first()); // 1: the four-seater set
    gestures++;
    await page.waitForTimeout(200);
    await tapEl(page.getByRole("button", { name: "Drehen" })); // 2: turn
    gestures++;
    await page.waitForTimeout(200);
    await tap(point.x, point.y); // 3: tap the floor
    gestures++;
    await page.waitForTimeout(400);
  } catch (e) {
    errors.push(String(e));
  }
  const result = await page.evaluate(() => {
    const g = window.__game;
    const t = g.sim.objects.filter((o) => o.type === "table4");
    return { count: t.length, rot: g.game.rot };
  });
  const ok = errors.length === 0 && gestures <= 3 && result.count === tablesBefore + 1 && result.rot === 1;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${vp.id}: ${gestures} Gesten, Tische ${tablesBefore} → ${result.count}, Drehung ${result.rot * 90}°${errors.length ? ` · ${errors.join(" | ")}` : ""}`);
  if (!ok) await page.screenshot({ path: `screenshots/place-${vp.id}.png` });
  await ctx.close();
}
await browser.close();
server.httpServer.close();
process.exit(failed > 0 ? 1 : 0);
