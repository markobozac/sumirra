import { expect, test } from '@playwright/test';

const pages = [
  ['./', 'Studentski rad u Hrvatskoj, u brojkama'],
  ['./kalkulator/', 'Kalkulator studentskog ugovora'],
  ['./minimalna-satnica/', 'Minimalna studentska satnica kroz godine'],
  ['./o-projektu/', 'O projektu'],
] as const;

for (const [path, heading] of pages) {
  test(`${path} renders, fits 360 px and loads nothing from third parties`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    page.on('request', (request) => {
      if (new URL(request.url()).hostname !== '127.0.0.1') problems.push(request.url());
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    expect(problems).toEqual([]);
    expect(await page.context().cookies()).toEqual([]);
  });
}

test('calculator loads its inputs from the URL and writes changes back', async ({ page }) => {
  await page.goto('./kalkulator/?mode=net&iznos=1000&godina=2026&zaradeno=11500&stopa=20');
  const student = page.getByRole('region', { name: 'Student dobiva' });
  await expect(student).toContainText('900,00 €');
  await expect(page.getByText('prelaziš neoporezivi prag')).toBeVisible();

  await page.getByLabel('Već zarađeno').fill('0');
  await expect(student).toContainText('11.000,00 €');
  await expect(page).toHaveURL(/zaradeno=0/);

  await page.getByLabel('Iznos na ugovoru, neto').fill('-5');
  await expect(page.getByText('Upiši iznos od 0 do 1.000.000 €.')).toBeVisible();
  await expect(student).toHaveCount(0);
});

test('modes work from the keyboard', async ({ page }) => {
  await page.goto('./kalkulator/?mode=net&iznos=7.12&godina=2026');
  await expect(page.getByLabel('Iznos na ugovoru, neto')).toHaveValue('7,12');
  await page.getByRole('radio', { name: 'Budžet naručitelja' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Satnica' })).toBeChecked();
  await expect(page.getByRole('region', { name: 'Po satu' })).toContainText('8,40 €');
});

test('the wage page links to the calculator in hourly mode', async ({ page }) => {
  await page.goto('./minimalna-satnica/');
  await expect(page.getByRole('row', { name: /^2021\./ })).toContainText('vrijednost u provjeri');
  await page.getByRole('link', { name: /Izračunaj trošak/ }).click();
  await expect(page.getByRole('radio', { name: 'Satnica' })).toBeChecked();
});

test('every internal link and asset exists under the site folder', async ({ page, request }) => {
  for (const [path] of pages) {
    await page.goto(path);
    const urls = await page
      .locator('a[href], link[href], script[src]')
      .evaluateAll((nodes) =>
        nodes.map((n) => (n as HTMLAnchorElement).href || (n as HTMLScriptElement).src),
      );
    for (const url of new Set(urls.filter((u) => new URL(u).hostname === '127.0.0.1'))) {
      expect(new URL(url).pathname).toMatch(/^\/studentski-rad\//);
      expect((await request.get(url)).status(), url).toBe(200);
    }
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the calculator page shows rates and limits, not a dead form', async ({ page }) => {
    await page.goto('./kalkulator/');
    await expect(page.getByLabel('Godina', { exact: true })).toBeHidden();
    await expect(page.getByRole('cell', { name: '12.000,00 €' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'podatak nije dostupan' })).toBeVisible();
  });
});
