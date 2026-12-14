import { expect, Page } from '@playwright/test';

/** Wartet, bis die Startseite mit den geladenen Daten steht. */
export async function waitForHome(page: Page) {
  await expect(page.locator('[data-testid="today-panel"]')).toBeVisible({ timeout: 10000 });
}

/** Von der Startseite in die Projektliste. */
export async function openProjectList(page: Page) {
  await waitForHome(page);
  await page.locator('[data-testid="home-app-tile-projects"]').click();
  await expect(page.locator('[data-testid="projects-view"]')).toBeVisible();
}

/** Von der Startseite in ein Projekt, ohne Angabe in das erste. */
export async function openProject(page: Page, id?: string) {
  await openProjectList(page);
  const card = id
    ? page.locator(`[data-testid="home-project-card-${id}"]`)
    : page.locator('[data-testid^="home-project-card-"]').first();
  await card.click();
  await expect(page.locator('[data-testid="header-drawer-logo-btn"]')).toBeVisible();
}
