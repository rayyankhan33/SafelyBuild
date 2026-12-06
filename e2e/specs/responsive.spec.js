// TC-E2E-UI: phone-width layouts and the light/dark themes (NFR-07).
import { expect, test } from '@playwright/test';
import { openDemoProject, openTab } from '../helpers.js';

const noSideScroll = async (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test.describe('phone width (390 x 844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const who of ['investor', 'engineer', 'admin']) {
    test(`${who} pages fit the screen without sideways scrolling`, async ({ page }) => {
      await page.goto('/login');
      expect(await noSideScroll(page), 'login').toBe(true);
      await openDemoProject(page, who);
      const tabs = await page.getByRole('tab').allTextContents();
      for (const t of tabs) {
        await openTab(page, t.trim());
        // wide tables may scroll inside their own card; the page itself must not
        expect(await noSideScroll(page), `${who}: ${t}`).toBe(true);
      }
    });
  }
});

for (const scheme of ['light', 'dark']) {
  test(`the ${scheme} theme renders the dashboard with readable text`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openDemoProject(page, 'investor');
    const [fg, bg] = await page.evaluate(() => {
      const css = (el, p) => getComputedStyle(el).getPropertyValue(p);
      return [css(document.querySelector('main h1'), 'color'), css(document.body, 'background-color')];
    });
    expect(fg).not.toEqual(bg);
  });
}
