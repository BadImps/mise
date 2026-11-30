import { test, expect } from '@playwright/test';

test('phone recipe keeps batch controls and collapsible panels usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html#/recipe/chili');
  const print = page.getByRole('button', { name: 'Print recipe' });
  await expect(print).toBeVisible();
  const source = page.getByRole('link', { name: 'Open source' });
  await expect(source).toBeVisible();
  const sourceBox = await source.boundingBox();
  const printBox = await print.boundingBox();
  expect(sourceBox.x + sourceBox.width).toBeLessThanOrEqual(printBox.x);
  await expect(print).toHaveText('');
  await expect(page.getByRole('button', { name: 'Add to Favourites' })).toBeVisible();
  const stepBadges = page.locator('.ingredient-step-badges').first();
  await expect(stepBadges).toContainText('Viewed in Step');
  await expect(stepBadges.locator('.ingredient-step-badge').first()).toHaveText(/^\d+$/);
  await expect(page.locator('.recipe-ingredients .usage-track')).toHaveCount(0);
  const method = page.locator('.recipe-fold[aria-labelledby="steps-title"]');
  await expect(method).not.toHaveAttribute('open', '');
  await method.locator('summary').evaluate(el => el.scrollIntoView({ block: 'center' }));
  await method.locator('summary').click();
  await expect(method.locator('.step-list')).toBeVisible();
  const group = page.locator('.ingredient-group').first();
  const ingredient = group.locator('.ing-name').first();
  await expect(ingredient).toBeVisible();
  await group.locator('summary').evaluate(el => el.scrollIntoView({ block: 'center' }));
  await group.locator('summary').click();
  await expect(ingredient).toBeHidden();
  await page.getByLabel('Batch').selectOption('2');
  await expect(page.locator('.recipe-ingredients')).toContainText('Scaled ×2');
  await expect(method.locator('.step-list')).toBeVisible();
  await expect(ingredient).toBeHidden();
  await group.locator('summary').click();
  await expect(ingredient).toBeVisible();
});

test('navbar stays in the same five-cell alignment on every non-cook page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const routes = ['/', '/kitchen', '/library', '/library?tab=catalogue', '/recipe/chili', '/list', '/settings'];
  let expected = null;
  for (const route of routes) {
    await page.goto('/index.html#' + route);
    const nav = page.locator('.tabbar');
    const links = page.locator('.tabbar a');
    await expect(nav).toBeVisible();
    const box = await nav.boundingBox();
    const items = await links.evaluateAll(elements => elements.map((el, i) => {
      const child = el.getBoundingClientRect();
      const icon = el.querySelector('svg').getBoundingClientRect();
      return { i, x: child.x, y: child.y, width: child.width, height: child.height, iconX: icon.x, iconY: icon.y, iconWidth: icon.width, iconHeight: icon.height };
    }));
    const snapshot = { box: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) },
      items: items.map((item, i) => ({ i: item.i, cell: [item.x, item.y, item.width, item.height].map(value => Math.round(value * 10) / 10),
        ...(i === 2 ? {} : Object.fromEntries(Object.entries(Object.fromEntries(
          Object.entries(item).filter(([key]) => /^icon/.test(key)).map(([k, v]) => [k, Math.round(v * 10) / 10])
        )))) })) };
    if (expected) expect(snapshot).toEqual(expected);
    else expected = snapshot;
    await page.goto('/index.html#/cook/chili?step=3');
    await expect(page.locator('.tabbar')).toBeHidden();
    await page.goBack();
  }
});

test('calorie slider groups and sorts meals within the selected maximum', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/index.html#/library?tab=catalogue');
  const slider = page.getByRole('slider', { name: 'Maximum calories per serving' });
  await slider.press('Home');
  await expect(page.locator('.calorie-meal .live-row')).toHaveCount(0);
  for (let step = 0; step < 6; step++) await slider.press('ArrowRight');
  await expect(page.locator('#lib-calorie-value')).toHaveText('250 kcal');
  await expect(page.locator('#calorie-breakfast + p')).toHaveText('No matching recipes at this limit.');
  await expect(page.locator('.calorie-meal')).toContainText([
    'Breakfast', 'Bahamian Conch Salad', 'Nutmeg Chicken (Grenadian Inspired)',
  ]);
  const at250 = await page.locator('.calorie-meal .live-row').allTextContents();
  expect(at250.every(text => Number(text.match(/(\d+) kcal per publisher serving/)[1]) <= 250)).toBe(true);
  await slider.press('End');
  await expect(page.locator('#lib-calorie-value')).toHaveText('1200 kcal');
  for (const meal of ['breakfast', 'lunch', 'dinner']) {
    const rows = page.locator(`section[aria-labelledby="calorie-${meal}"] .live-row`);
    const values = (await rows.allTextContents()).map(text => Number(text.match(/(\d+) kcal per publisher serving/)[1]));
    expect(values.length).toBeGreaterThan(0);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  }
});

for (const width of [320, 390, 430]) {
  test(`main screens fit a ${width}px phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    const failures = [];
    for (const route of ['/', '/kitchen', '/kitchen/dinner', '/library', '/library?tab=catalogue',
      '/recipe/chili', '/cook/chili?step=3', '/list', '/settings']) {
      await page.goto('/index.html#' + route);
      await expect(page.locator('#view .page').first()).toBeVisible();
      const overflow = await page.locator('#view .page').first().evaluate(page => {
        const { left, right } = page.getBoundingClientRect();
        return [...page.querySelectorAll('.panel, .hub-card, .btn, input, select, h1, h2')]
          .filter(el => el.getClientRects().length && !el.closest('[hidden]'))
          .filter(el => {
            const rect = el.getBoundingClientRect();
            return rect.right > right + 1 || rect.left < left - 1;
          }).slice(0, 5).map(el => el.className || el.tagName);
      });
      if (overflow.length) failures.push(`${route}: ${overflow.join(', ')}`);
      const extraWidth = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (extraWidth > 1) failures.push(`${route}: ${extraWidth}px horizontal page overflow`);
    }
    expect(failures).toEqual([]);
    await page.goto('/index.html#/cook/chili?step=3');
    const header = page.locator('.cook-top');
    const list = await header.getByRole('button', { name: 'List', exact: true }).boundingBox();
    const exit = await header.getByRole('link', { name: 'Exit', exact: true }).boundingBox();
    const title = await header.locator('.cook-back').boundingBox();
    expect(list.x + list.width).toBeLessThanOrEqual(exit.x);
    expect(title.y + title.height).toBeLessThanOrEqual(list.y);
  });
}
