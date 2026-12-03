// Layout check: opens every menu on phone, tablet and desktop sizes and reports
// controls that stick out of the screen, have cut-off text, are covered by
// other controls or (on touch screens) are too small to tap.
// Usage: npm run build && npm run layout [-- --only iphone --lang en --text large]
// Exits with 1 when problems are found (used in CI).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { preview } from "vite";

const { values } = parseArgs({
  options: {
    only: { type: "string" },
    // Also report undersized touch targets as errors (default: warnings).
    strict: { type: "boolean", default: false },
    // Interface language (de, en): longer texts overflow differently.
    lang: { type: "string", default: "de" },
    // Text size (normal, large): Options › Text makes the whole overlay 15 % bigger.
    text: { type: "string", default: "normal" },
  },
});

const VIEWPORTS = [
  { id: "iphone", width: 390, height: 844, touch: true },
  { id: "ipad", width: 1180, height: 820, touch: true },
  { id: "mac", width: 1280, height: 800, touch: false },
];

const LANG = values.lang === "en" ? "en" : "de";
const TEXT = values.text === "large" ? "large" : "normal";
/** English labels of the controls the scenes click (only these few are needed here). */
const EN_LABELS = {
  Bauen: "Build",
  Personal: "Staff",
  Wochenplan: "Weekly plan",
  Bewerber: "Applicants",
  Zutaten: "Ingredients",
  Stadt: "Town",
  Stamm: "Locals",
  Ziele: "Goals",
  Speisekarte: "Menu",
  Betrieb: "Operations",
  Kasse: "Cash",
  Ausbau: "Expansion",
  Marketing: "Marketing",
  "Restaurant-Check": "Restaurant check",
  "Finanzen und Statistik": "Finances and statistics",
  "Stufe und Ziele": "Level and goals",
  Optionen: "Options",
  Menü: "Game menu",
  "☰ Optionen": "☰ Options",
  Auslastung: "Workload",
  Fertig: "Done",
  Schließen: "Close",
};
const L = (s) => (LANG === "en" ? (EN_LABELS[s] ?? s) : s);

/** Scenes: HUD alone, then each menu opened from its HUD button. */
const SCENES = [
  { id: "hud" },
  { id: "bauen", open: "Bauen" },
  { id: "personal", open: "Personal" },
  { id: "wochenplan", open: "Personal", tab: "Wochenplan" },
  { id: "bewerber", open: "Personal", tab: "Bewerber" },
  { id: "speisekarte", open: "Speisekarte" },
  { id: "zutaten", open: "Speisekarte", tab: "Zutaten" },
  { id: "betrieb", open: "Betrieb" },
  { id: "kasse", open: "Betrieb", tab: "Kasse" },
  { id: "ausbau", open: "Betrieb", tab: "Ausbau" },
  { id: "marketing", open: "Marketing" },
  { id: "check", open: "Restaurant-Check" },
  { id: "stadt", open: "Restaurant-Check", tab: "Stadt" },
  { id: "stamm", open: "Restaurant-Check", tab: "Stamm" },
  { id: "ziele", open: "Restaurant-Check", tab: "Ziele" },
  { id: "finanzen", open: "Finanzen und Statistik" },
  { id: "stufe", open: "Stufe und Ziele" },
  { id: "pause", open: "Menü" },
  { id: "optionen", open: "Menü", then: "☰ Optionen" },
  { id: "auslastung", open: "Auslastung" },
  { id: "bericht", report: true },
];

if (!existsSync("dist/index.html")) {
  console.error("dist/ missing – run `npm run build` first.");
  process.exit(1);
}
const executablePath =
  process.env.CHROME_PATH ||
  ["/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find((p) =>
    existsSync(p),
  );
const server = await preview({
  preview: { port: 4174, strictPort: false, host: "127.0.0.1" },
});
const url = server.resolvedUrls?.local[0] ?? "http://127.0.0.1:4174/";
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    "--no-sandbox",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});

/** Runs in the page: finds layout problems among the visible controls. */
function inspect(touch) {
  const W = innerWidth;
  const H = innerHeight;
  const sel =
    'button, a[href], input, select, textarea, [role="button"], .chip';
  const label = (e) =>
    (e.getAttribute("aria-label") || e.textContent || e.tagName)
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 40);
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let n = e; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (
        cs.display === "none" ||
        cs.visibility === "hidden" ||
        Number(cs.opacity) < 0.05
      )
        return false;
    }
    return true;
  };
  /** Closest ancestor that clips (scroll containers): its visible rect. */
  const clipRect = (e) => {
    for (
      let n = e.parentElement;
      n && n !== document.body;
      n = n.parentElement
    ) {
      const cs = getComputedStyle(n);
      if (
        /(auto|scroll|hidden)/.test(cs.overflow + cs.overflowX + cs.overflowY)
      )
        return n.getBoundingClientRect();
    }
    return null;
  };
  const issues = [];
  const els = [...document.querySelectorAll(sel)].filter(visible);
  for (const e of els) {
    const r = e.getBoundingClientRect();
    const clip = clipRect(e);
    // Part of the control visible at all (inside its scroll box and the screen)?
    const box = clip ?? { left: 0, top: 0, right: W, bottom: H };
    const vis = {
      left: Math.max(r.left, box.left, 0),
      top: Math.max(r.top, box.top, 0),
      right: Math.min(r.right, box.right, W),
      bottom: Math.min(r.bottom, box.bottom, H),
    };
    if (vis.right - vis.left < 2 || vis.bottom - vis.top < 2) continue; // scrolled out of view: fine
    // 1) Sticks out of the screen.
    if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) {
      if (!clip || r.right > W + 1 || r.left < -1) {
        // Inside a vertical scroll box, being below the fold is fine; sideways never is.
        const sideways = r.left < -1 || r.right > W + 1;
        if (sideways || !clip)
          issues.push({
            kind: "overflow",
            el: label(e),
            rect: [r.left, r.top, r.width, r.height].map(Math.round),
          });
      }
    }
    // 2) Cut-off text (not intentional ellipsis).
    const cs = getComputedStyle(e);
    if (
      e.scrollWidth > e.clientWidth + 2 &&
      cs.textOverflow !== "ellipsis" &&
      e.clientWidth > 0
    ) {
      issues.push({
        kind: "clipped",
        el: label(e),
        detail: `${e.scrollWidth}>${e.clientWidth}`,
      });
    }
    // 3) Covered by another control: sample the visible centre.
    const cx = (vis.left + vis.right) / 2;
    const cy = (vis.top + vis.bottom) / 2;
    const hit = document.elementFromPoint(cx, cy);
    // Only within one layer: a dialog lying over the HUD is meant to cover it.
    const layer = (n) =>
      n.closest('.modal, .sheet, .modal-backdrop, [role="dialog"]');
    if (hit && !e.contains(hit) && !hit.contains(e)) {
      const other = hit.closest(sel);
      if (other && other !== e && layer(other) === layer(e))
        issues.push({ kind: "covered", el: label(e), by: label(other) });
    }
    // 4) Touch targets.
    if (touch && (r.width < 43 || r.height < 43) && e.tagName !== "INPUT") {
      issues.push({
        kind: "small",
        el: label(e),
        detail: `${Math.round(r.width)}×${Math.round(r.height)}`,
      });
    }
  }
  // 5) Broken text on screen: values that never got formatted.
  const text = document.body.innerText;
  for (const m of text.matchAll(
    /[^\n]{0,30}(undefined|NaN|\[object Object\]|null €|Infinity)[^\n]{0,30}/g,
  )) {
    issues.push({ kind: "text", el: m[0].trim() });
  }
  return issues;
}

const report = [];
let errors = 0;
let warnings = 0;
const record = (vp, scene, issues) => {
  for (const i of issues) {
    const isError = i.kind !== "small" || values.strict;
    if (isError) errors++;
    else warnings++;
    report.push({
      viewport: vp.id,
      scene,
      level: isError ? "error" : "warn",
      ...i,
    });
  }
};
mkdirSync("screenshots/layout", { recursive: true });
try {
  for (const vp of VIEWPORTS) {
    if (values.only && values.only !== vp.id) continue;
    // One page per screen size; menus are opened and closed in turn.
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
      isMobile: vp.touch && vp.width < 800,
      hasTouch: vp.touch,
      locale: LANG === "en" ? "en-GB" : "de-DE",
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(String(e)));
    await page.goto(`${url}?scenario=demo&quality=low&lang=${LANG}&text=${TEXT}`, {
      waitUntil: "load",
    });
    await page.waitForSelector(`[aria-label="${L("Menü")}"]`, {
      timeout: 60000,
    });
    // Self-test: the checker must find deliberately broken controls, or it is blind.
    const planted = await page.evaluate((fn) => {
      const a = document.createElement("button");
      a.textContent = "Test ragt raus";
      a.style.cssText =
        "position:fixed;left:" +
        (innerWidth - 40) +
        "px;top:300px;width:120px;height:48px;z-index:9999";
      const b = document.createElement("button");
      b.textContent = "Test unten";
      b.style.cssText =
        "position:fixed;left:20px;top:400px;width:120px;height:48px;z-index:9998";
      const c = document.createElement("button");
      c.textContent = "Test oben";
      c.style.cssText =
        "position:fixed;left:20px;top:400px;width:120px;height:48px;z-index:9999";
      document.body.append(a, b, c);
      // eslint-disable-next-line no-new-func
      const found = new Function("return " + fn)()(false);
      a.remove();
      b.remove();
      c.remove();
      return found.map((i) => i.kind + ":" + i.el);
    }, inspect.toString());
    if (
      !planted.includes("overflow:Test ragt raus") ||
      !planted.includes("covered:Test unten")
    ) {
      console.error(
        `Selbsttest fehlgeschlagen (${vp.id}): ${planted.join(", ")}`,
      );
      process.exitCode = 2;
    }
    // Tips would sit over everything: dismiss them. Run a bit so there is something to show.
    await page.evaluate(() => {
      document.querySelectorAll(".tip button").forEach((b) => b.click());
      window.__game.skip(600);
    });
    for (const scene of SCENES) {
      if (scene.report) {
        await page.evaluate(() => {
          const g = window.__game;
          for (let i = 0; i < 40 && g.sim.phase === "running"; i++) g.skip(200);
        });
        await page.waitForTimeout(800);
      } else if (scene.open) {
        await page.click(`[aria-label="${L(scene.open)}"]`);
        await page.waitForTimeout(300);
        if (scene.then) {
          await page
            .locator("button:visible", { hasText: L(scene.then) })
            .first()
            .click();
          await page.waitForTimeout(300);
        }
        if (scene.tab) {
          await page
            .locator(".tab:visible", { hasText: L(scene.tab) })
            .first()
            .click();
          await page.waitForTimeout(250);
        }
      }
      await page.evaluate(() =>
        document.querySelectorAll(".tip button").forEach((b) => b.click()),
      );
      await page.waitForTimeout(200);
      // Sliding panels and pop-ups must have arrived (slow CI machines).
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => {})),
        ),
      );
      const issues = await page.evaluate(inspect, vp.touch);
      await page.screenshot({
        path: `screenshots/layout/${vp.id}-${scene.id}.png`,
      });
      record(vp, scene.id, issues);
      // Close what the scene opened.
      if (scene.open === "Bauen")
        await page
          .locator("button:visible", { hasText: L("Fertig") })
          .first()
          .click();
      else if (scene.open === "Auslastung")
        await page.click(`[aria-label="${L("Auslastung")}"]`);
      await page.evaluate(
        (close) =>
          document.querySelectorAll(`[aria-label="${close}"]`).forEach((b) => {
            if (b.offsetParent) b.click();
          }),
        L("Schließen"),
      );
      await page.waitForTimeout(150);
    }
    // Start screen (P2f): only shown outside the demo, ?menu=1 forces it.
    await page.goto(`${url}?scenario=demo&menu=1&quality=low&lang=${LANG}&text=${TEXT}`, { waitUntil: "load" });
    await page.waitForSelector(".start-menu", { timeout: 60000 });
    await page.waitForTimeout(400);
    record(vp, "start", await page.evaluate(inspect, vp.touch));
    await page.screenshot({ path: `screenshots/layout/${vp.id}-start.png` });
    record(
      vp,
      "all",
      pageErrors.map((p) => ({ kind: "pageerror", el: p.slice(0, 120) })),
    );
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}

writeFileSync(
  "screenshots/layout/report.json",
  JSON.stringify(report, null, 2),
);
const KIND = {
  overflow: "ragt heraus",
  clipped: "Text abgeschnitten",
  covered: "verdeckt",
  small: "zu klein zum Tippen",
  pageerror: "Seitenfehler",
  text: "kaputter Text",
};
for (const r of report) {
  console.log(
    `${r.level === "error" ? "✗" : "·"} ${r.viewport}/${r.scene}: ${KIND[r.kind]} – „${r.el}“${r.by ? ` von „${r.by}“` : ""}${r.detail ? ` (${r.detail})` : ""}`,
  );
}
console.log(
  `\n${errors} Fehler, ${warnings} Hinweise. Screenshots: screenshots/layout/`,
);
process.exit(errors > 0 ? 1 : (process.exitCode ?? 0));
