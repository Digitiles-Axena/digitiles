import { expect, type Page } from '@playwright/test';

export const PASSWORD = 'demo1234';
/** Field labels end with " *" when required; match the label text exactly either way. */
export const lbl = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\*)?$`);

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

/** Signs in through the real login form (English UI) and waits for the landing workspace. */
export async function signIn(page: Page, email: string, next?: string) {
  await page.goto(`/en/login${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  await page.getByLabel(lbl('Email or mobile')).fill(email);
  await page.getByLabel(lbl('Password')).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Admin console has its own login + MFA step. */
export async function signInAdmin(page: Page) {
  await page.goto('/en/admin/login');
  await page.getByLabel(lbl('Email')).fill('admin@digitiles.test');
  await page.getByLabel(lbl('Password')).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/mfa/);
  await page.getByLabel(/verification code/i).fill('123456');
  await page.getByRole('button', { name: /verify/i }).click();
  await expect(page).toHaveURL(/\/en\/admin\/?$/);
}

export const main = (page: Page) => page.locator('main');
