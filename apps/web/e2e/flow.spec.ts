import { expect, test } from '@playwright/test';

// Requires the full stack (see README): create account -> post -> reply -> vote.
test('post, reply and vote', async ({ page }) => {
  const id = Date.now().toString().slice(-8);
  await page.goto('/register');
  await page.getByLabel('Email').fill(`e2e${id}@example.com`);
  await page.getByLabel('Username').fill(`e2e_${id}`);
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`@e2e_${id}`)).toBeVisible();

  await page.goto('/new');
  await page.getByLabel('Title').fill(`E2E post ${id}`);
  await page.getByLabel('Body (Markdown)').fill('Hello from **Playwright**');
  await page.getByRole('button', { name: 'Publish post' }).click();
  await expect(page.getByRole('heading', { name: `E2E post ${id}` })).toBeVisible();

  await page.getByLabel('Reply').first().fill('First reply');
  await page.getByRole('button', { name: 'Post reply' }).click();
  await expect(page.getByText('First reply')).toBeVisible();

  await page.getByLabel('Upvote').first().click();
  await expect(page.getByLabel('Upvote').first()).toHaveClass(/bg-teal/);
});
