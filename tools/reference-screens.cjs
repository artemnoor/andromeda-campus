const { chromium } = require("../frontend/node_modules/playwright");
const fs = require("node:fs");
const path = require("node:path");

(async () => {
  const output = "docs/screenshots/reference";
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch();
  const routes = {home: "/", catalog: "/programs", discover: "/discover", feedback: "/feedback"};
  const response = await fetch("https://andromedabmstu.ru/api/v1/programs?limit=1").catch(() => null);
  if (response?.ok) {
    const { items } = await response.json();
    if (items[0]) {
      const probe = await browser.newPage();
      await probe.goto("https://andromedabmstu.ru/programs");
      const entry = probe.locator('a[href^="/programs/"]').first();
      const href = await entry.getAttribute("href", {timeout: 7000}).catch(() => null);
      if (href) routes.detail = href;
      await probe.close();
    }
  }
  for (const width of [1440, 1280, 768, 390, 360]) {
    const page = await browser.newPage({ viewport: { width, height: width < 800 ? 844 : 1000 }, reducedMotion: "reduce" });
    for (const [name, url] of Object.entries(routes)) {
      try {
        await page.goto("https://andromedabmstu.ru" + url, {waitUntil: "domcontentloaded", timeout: 20000});
        await page.locator("main h1").first().waitFor({timeout: 12000});
        if (name === "home") {
          await page.locator("main picture img").first().evaluate(img => img.decode()).catch(() => undefined);
        }
        if (name === "discover") {
          await page.getByText("Готовим профтест", {exact: false}).first().waitFor({ state: "hidden", timeout: 14000 }).catch(() => undefined);
        }
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({path: path.join(output, name + "-" + width + ".png"), animations: "disabled"});
        console.log(width, name, await page.title());
      } catch (error) {
        console.error(width, name, error.message);
        process.exitCode = 1;
      }
    }
    await page.close();
  }
  await browser.close();
})().catch(error => { console.error(error); process.exitCode = 1; });

