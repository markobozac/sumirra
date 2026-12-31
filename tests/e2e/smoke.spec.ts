import { expect, test } from '@playwright/test';

const pages = [
  ['./', 'Studentski rad u Hrvatskoj, u brojkama'],
  ['./kalkulator/', 'Kalkulator studentskog ugovora'],
  ['./minimalna-satnica/', 'Minimalna studentska satnica kroz godine'],
  ['./o-projektu/', 'O projektu'],
  ['./narucitelji/', 'Naručitelji studentskih poslova'],
  ['./narucitelji/plodine-d-d.html', 'PLODINE d.d.'],
  ['./popis-narucitelja/x/1.html', 'Naručitelji na X'],
  ['./top-narucitelji/', 'Najrasprostranjeniji naručitelji'],
  ['./centri/', 'Studentski centri'],
  ['./centri/zagreb/', 'Studentski centar u Zagrebu'],
  ['./centri/varazdin/', 'Studentski centar Varaždin'],
  ['./centri/split/', 'Studentski centar Split'],
  ['./godine/', 'Pregled po godinama'],
  ['./godine/2021/', 'Studentski rad u 2021.'],
  ['./godine/2025/', 'Studentski rad u 2025.'],
  ['./problematika/', 'Zašto ne znamo koliko studenti zarađuju'],
  ['./podaci/', 'Podaci i izvori'],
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

test('every internal link, asset and source anchor exists under the site folder', async ({
  page,
  request,
}) => {
  const seen = new Set<string>();
  const anchors = new Map<string, Set<string>>();
  for (const [path] of pages) {
    await page.goto(path);
    const urls = await page
      .locator('a[href], link[rel=icon], link[rel=stylesheet], script[src]')
      .evaluateAll((nodes) =>
        nodes.map((n) => (n as HTMLAnchorElement).href || (n as HTMLScriptElement).src),
      );
    const own = urls.map((u) => new URL(u)).filter((u) => u.hostname === '127.0.0.1');
    for (const url of own) {
      expect(url.pathname).toMatch(/^\/studentski-rad\//);
      if (!url.hash) continue;
      if (!anchors.has(url.pathname)) anchors.set(url.pathname, new Set());
      anchors.get(url.pathname)?.add(url.hash.slice(1));
    }
    const fresh = [...new Set(own.map((u) => u.pathname))].filter((p) => !seen.has(p));
    for (const pathname of fresh) seen.add(pathname);
    const statuses = await Promise.all(
      fresh.map(async (p) => [p, (await request.head(p)).status()] as const),
    );
    expect(statuses.filter(([, status]) => status !== 200)).toEqual([]);
  }
  for (const [pathname, ids] of anchors) {
    const html = await (await request.get(pathname)).text();
    expect(
      [...ids].filter((id) => !html.includes(`id="${id}"`)),
      pathname,
    ).toEqual([]);
  }
});

test('client search: typing errors, filters in the URL, and the way to a client', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByLabel('Naziv ili mjesto').fill('plodinne');
  await page.getByRole('button', { name: 'Traži' }).click();
  await expect(page.getByRole('status')).toContainText('sličnog naziva');
  await page.getByLabel('Naziv ili mjesto').fill('plodine');
  await expect(page.getByRole('link', { name: 'PLODINE d.d.', exact: true })).toBeVisible();

  await page.getByLabel('Naziv ili mjesto').fill('');
  await page.getByLabel('Centar').selectOption('Pula');
  await page.getByLabel('Godina').selectOption('2025.');
  await expect(page.getByRole('status')).toHaveText('1.545 naručitelja');
  await expect(page).toHaveURL(/centar=PU&godina=2025/);
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('1.545 naručitelja');

  await page.getByLabel('Naziv ili mjesto').fill('plodine');
  await page.getByRole('link', { name: 'PLODINE d.d.', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('PLODINE d.d.');
});

test('figures carry their source, coverage and gaps', async ({ page }) => {
  await page.goto('./centri/zagreb/');
  const students = page.getByRole('row', { name: /^Studenti kojima su isplaćeni ugovori/ });
  await expect(students.getByRole('link', { name: '44.563' })).toHaveAttribute(
    'href',
    '/studentski-rad/podaci/#zagreb-2025-upitnik',
  );
  await expect(students.getByText('sporno')).toHaveCount(3);

  await page.goto('./godine/2021/');
  await expect(page.getByRole('row', { name: /^Osijek/ })).toContainText('nema izvješća u zbirci');
  await expect(page.getByRole('row', { name: /^Zbroj/ })).toContainText('4 od 6 centara');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the calculator page shows rates and limits, not a dead form', async ({ page }) => {
    await page.goto('./kalkulator/');
    await expect(page.getByLabel('Godina', { exact: true })).toBeHidden();
    await expect(page.getByRole('cell', { name: '12.000,00 €', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'podatak nije dostupan' })).toBeVisible();
  });
  test('clients can be reached through the alphabetical list', async ({ page }) => {
    await page.goto('./narucitelji/');
    await page.getByRole('link', { name: 'Naručitelji na X' }).click();
    await page.getByRole('listitem').getByRole('link', { name: /^X/ }).last().click();
    await expect(page.getByRole('heading', { name: 'Izvorni zapisi' })).toBeVisible();
  });
});
