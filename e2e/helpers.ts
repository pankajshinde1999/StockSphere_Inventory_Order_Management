import { Page, expect } from '@playwright/test';

export type DemoRole = 'ADMIN' | 'MANAGER' | 'STAFF' | 'VIEWER';

export const USERS: Record<DemoRole, { email: string; password: string; name?: string }> = {
  ADMIN: { email: 'admin@stocksphere.in', password: 'Admin@123' },
  MANAGER: { email: 'manager@stocksphere.in', password: 'Manager@123' },
  STAFF: { email: 'staff@stocksphere.in', password: 'Staff@123' },
  VIEWER: { email: 'viewer@stocksphere.in', password: 'Viewer@123' },
};

/** Signs in through the login form and waits for the dashboard. */
export async function login(page: Page, role: DemoRole): Promise<void> {
  const { email, password } = USERS[role];
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

export async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
}

/** Collects uncaught page errors and console errors so a test can assert there were none. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Picks an option from a mat-select identified by its label. */
export async function selectOption(page: Page, label: string | RegExp, option: string | RegExp): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).first().click();
}

export async function expectSnack(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.locator('mat-snack-bar-container').filter({ hasText: text }).first()).toBeVisible();
}
