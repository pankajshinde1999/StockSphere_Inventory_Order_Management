import { expect, test } from '@playwright/test';
import { login, trackErrors } from './helpers';

/** Every page renders for ADMIN without uncaught errors (complements the spec's E2E flows). */
const PAGES: { path: string; heading: RegExp }[] = [
  { path: '/dashboard', heading: /good (morning|afternoon|evening)/i },
  { path: '/products', heading: /products/i },
  { path: '/products/new', heading: /new product/i },
  { path: '/products/1', heading: /.+/ },
  { path: '/products/1/edit', heading: /edit product/i },
  { path: '/categories', heading: /categories/i },
  { path: '/suppliers', heading: /suppliers/i },
  { path: '/suppliers/new', heading: /new supplier/i },
  { path: '/customers', heading: /customers/i },
  { path: '/customers/1/edit', heading: /edit customer/i },
  { path: '/inventory/stock', heading: /stock/i },
  { path: '/inventory/movements', heading: /movements/i },
  { path: '/inventory/warehouses', heading: /warehouses/i },
  { path: '/purchase-orders', heading: /purchase orders/i },
  { path: '/purchase-orders/new', heading: /new purchase order/i },
  { path: '/purchase-orders/1', heading: /PO-/i },
  { path: '/sales-orders', heading: /sales orders/i },
  { path: '/sales-orders/new', heading: /new sales order/i },
  { path: '/sales-orders/1', heading: /SO-/i },
  { path: '/users', heading: /users/i },
  { path: '/users/new', heading: /new user/i },
  { path: '/audit-log', heading: /audit log/i },
  { path: '/settings', heading: /settings|profile/i },
  { path: '/does-not-exist', heading: /not found/i },
];

test('every page renders without errors', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = trackErrors(page);
  await login(page, 'ADMIN');
  const problems: string[] = [];
  for (const p of PAGES) {
    errors.length = 0;
    await page.goto(p.path);
    const h1 = page.getByRole('heading', { level: 1 }).first();
    try {
      await expect(h1).toHaveText(p.heading, { timeout: 5_000 });
    } catch {
      problems.push(`${p.path}: heading was "${(await h1.textContent().catch(() => null)) ?? '(none)'}"`);
    }
    await page.waitForLoadState('networkidle');
    for (const e of errors) problems.push(`${p.path}: ${e}`);
  }
  expect(problems).toEqual([]);
});
