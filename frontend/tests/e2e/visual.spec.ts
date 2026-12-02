import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const routes = {home: "/", catalog: "/organizations", detail: "/organizations/demo-robotics",
  discover: "/discover", feedback: "/feedback", events: "/events", "event-detail": "/events/demo-code-meetup"};
for (const width of [1440, 1280, 768, 390, 360]) {
  test(`responsive pages at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
    const output = process.env.CAMPUS_CAPTURE_DIR;
    if (output) mkdirSync(output, { recursive: true });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    for (const [name, url] of Object.entries(routes)) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (name === "discover") {
        await page.getByRole("button", { name: "Начать подбор" }).click();
        await expect(page.getByRole("heading", { name: "Что тебе интересно?" })).toBeVisible();
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(overflow, name).toBe(false);
      await page.evaluate(() => document.fonts.ready);
      if (name === "home") await page.locator("main picture img").evaluate(img => (img as HTMLImageElement).decode());
      if (process.env.CAMPUS_COMPARE_VISUAL === "1" && ["home", "detail", "discover", "feedback"].includes(name)) {
        await expect(page).toHaveScreenshot(`${name}-${width}.png`, { maxDiffPixelRatio: .012 });
      }
      if (output) await page.screenshot({path: `${output}/${name}-${width}.png`, animations: "disabled"});
    }
    await page.getByRole("button", { name: "Открыть меню" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("link", { name: "Главная" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Открыть меню" })).toBeFocused();
    expect(errors).toEqual([]);
  });
}
