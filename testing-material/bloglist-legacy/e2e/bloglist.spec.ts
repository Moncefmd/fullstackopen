import { expect, test } from '@playwright/test';

test.describe('Bloglist E2E', () => {
  test.beforeEach(async ({ request }) => {
    const res = await request.post('/api/testing/reset');
    expect(res.status()).toBe(204);
  });

  test('renders seeded blogs on the page', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('React patterns')).toBeVisible();
    await expect(page.getByText('Go To Statement Considered Harmful')).toBeVisible();
    await expect(page.getByText('Canonical string reduction')).toBeVisible();
    await expect(page.getByText('Signals in Preact')).toBeVisible();
  });

  test('logs in as alice and creates a new blog', async ({ page }) => {
    await page.goto('/');

    await page.getByLabel('Username').fill('alice');
    await page.getByLabel('Password').fill('sekret');
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page.getByText('Logged in as Alice Ada (alice)')).toBeVisible();

    await page.getByLabel('Title').fill('Full-Stack TypeScript Guide');
    await page.getByLabel('Author').fill('Alice Ada');
    await page.getByLabel('URL').fill('https://fullstackopen.com/en/');
    await page.getByLabel('Tags').fill('typescript,testing');
    await page.getByRole('button', { name: 'Create blog' }).click();

    await expect(page.getByText('Full-Stack TypeScript Guide')).toBeVisible();
  });
});
