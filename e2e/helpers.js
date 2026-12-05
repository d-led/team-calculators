// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Shared helpers for the team-calculators e2e suite.
// Keeps specs focused on UI behaviour; the maths lives in Vitest.

import { expect } from "@playwright/test";

// The app persists inputs to localStorage under this key (see storage.js).
export const STORAGE_KEY = "team-calculator-inputs";

// Reset the app to a known state before each test: clear persisted inputs and
// reload so the page re-initialises from DEFAULTS.
export async function resetToDefaults(page) {
  await page.goto("/");
  await page.evaluate((key) => localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
}

// Read the persisted inputs object from localStorage (or null).
export async function readStoredInputs(page) {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, STORAGE_KEY);
}

// Assert a metric box shows the given text. Metrics are identified by their
// label (the `.metric-label` text) rather than fragile DOM ids. When multiple
// cards share a label (e.g. "Projected team time"), pass `scope` to narrow to
// a specific section.
export async function expectMetric(page, label, expected, scope) {
  let box = page.locator(".metric-box").filter({
    has: page.locator(".metric-label", { hasText: label }),
  });
  if (scope) {
    box = page
      .locator(scope)
      .locator(".metric-box")
      .filter({
        has: page.locator(".metric-label", { hasText: label }),
      });
  }
  await expect(box.locator(".metric-number")).toHaveText(expected);
}

// Set a range slider to a value and wait for the app to re-render.
export async function setSlider(page, id, value) {
  const slider = page.locator(`#${id}`);
  await slider.fill(String(value));
  // Range inputs fire `input` on fill; give the synchronous update a tick.
  await page.waitForTimeout(50);
}

// Set a number input to a value and wait for the app to re-render.
export async function setNumberInput(page, id, value) {
  const input = page.locator(`#${id}`);
  await input.fill(String(value));
  await input.blur();
  await page.waitForTimeout(50);
}
