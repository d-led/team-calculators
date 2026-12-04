// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { test, expect } from "@playwright/test";
import { resetToDefaults, setSlider } from "./helpers.js";

test.describe("worked-out article", () => {
  test("opens directly from disk without module CORS errors", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    const localArticle = new URL(
      "../public/index.html?article=1",
      import.meta.url,
    );
    await page.goto(localArticle.href);

    await expect(page).toHaveTitle("Worked-out team scalability calculations");
    await expect(page.locator("#interactiveApp")).toBeHidden();
    await expect(page.locator("#workedArticle")).toBeVisible();
    await expect(page.locator(".worked-step").first()).toBeVisible();
    await expect(page.locator("#workedArticle math").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("loads every CDN asset with integrity and anonymous CORS", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/?article=1");

    const assets = page.locator(
      "script[src^='https://'], link[href^='https://']",
    );
    await expect(assets).toHaveCount(7);
    for (let index = 0; index < 7; index += 1) {
      const asset = assets.nth(index);
      await expect(asset).toHaveAttribute(
        "integrity",
        /^sha384-[A-Za-z0-9+/]+={0,2}$/,
      );
      await expect(asset).toHaveAttribute("crossorigin", "anonymous");
      await expect(asset).toHaveAttribute("referrerpolicy", "no-referrer");
    }

    await expect(page.locator("article math").first()).toBeVisible();
    await page.waitForFunction(() =>
      document.querySelector(".worked-icon")?.shadowRoot?.querySelector("svg"),
    );
    expect(errors).toEqual([]);
  });

  test("opens the current shared state in a new reader window", async ({
    page,
    context,
  }) => {
    await resetToDefaults(page);
    await setSlider(page, "teamSlider", 9);

    const href = await page.locator("#articleLink").getAttribute("href");
    const url = new URL(href);
    expect(url.searchParams.get("article")).toBe("1");
    expect(url.hash).toContain("#config=");
    expect(url.hash).toBe(new URL(page.url()).hash);

    const popupPromise = context.waitForEvent("page");
    await page.locator("#articleLink").click();
    const articlePage = await popupPromise;
    await articlePage.waitForLoadState("domcontentloaded");

    await expect(articlePage.locator("#interactiveApp")).toBeHidden();
    await expect(articlePage.locator("#workedArticle")).toBeVisible();
    await expect(articlePage.locator("#workedArticle")).not.toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(
      articlePage.locator(".worked-input .step-title").filter({
        hasText: "Input: team size (N) = 9 people",
      }),
    ).toBeVisible();
    await expect(
      articlePage.locator("#workedArticle math").first(),
    ).toBeVisible();
  });

  test("renders every calculator as a semantic worked sheet", async ({
    page,
  }) => {
    await page.goto("/?article=1");

    await expect(page).toHaveTitle("Worked-out team scalability calculations");
    await expect(page.locator("article")).toHaveCount(1);
    await expect(page.locator("article h2")).toHaveCount(4);
    await expect(page.locator(".worked-input").first()).toBeVisible();
    await expect(page.locator(".worked-intermediate").first()).toBeVisible();
    await expect(page.locator(".worked-output").first()).toBeVisible();
    await expect(page.locator("#workedArticle")).toContainText(
      "Overloaded — backlog grows without bound",
    );
    await expect(page.locator("#workedArticle")).not.toContainText("NaN");

    const forwardReferences = await page
      .locator(".worked-step")
      .evaluateAll((steps) =>
        steps.flatMap((step) => {
          const number = Number(step.id.slice("step-".length));
          return [...step.querySelectorAll(".step-ref")]
            .map((ref) =>
              Number(ref.getAttribute("href").slice("#step-".length)),
            )
            .filter((ref) => ref >= number);
        }),
      );
    expect(forwardReferences).toEqual([]);

    const theme = await page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const article = getComputedStyle(
        document.querySelector("#workedArticle"),
      );
      const heading = getComputedStyle(document.querySelector("article h1"));
      return {
        bodyBackground: body.backgroundColor,
        articleBackground: article.backgroundColor,
        articleColor: article.color,
        headingFont: heading.fontFamily,
        mathCount: document.querySelectorAll("article math").length,
        fallbackCount: document.querySelectorAll("article .formula code")
          .length,
      };
    });
    expect(theme.bodyBackground).toBe("rgb(248, 250, 252)");
    expect(theme.articleBackground).toBe("rgb(248, 250, 252)");
    expect(theme.articleColor).toBe("rgb(23, 32, 51)");
    expect(theme.headingFont).toContain("Charter");
    expect(theme.mathCount).toBeGreaterThan(150);
    expect(theme.mathCount).toBeLessThan(250);
    expect(theme.fallbackCount).toBe(0);
  });

  test("traces formulas with numbered badges and never forces print columns", async ({
    page,
  }) => {
    await page.goto("/?article=1");

    await expect(page.locator("#step-11 .step-name")).toHaveText(
      "projected team time",
    );
    await expect(page.locator("#step-11 .step-ref")).toHaveText([
      "8",
      "9",
      "10",
    ]);
    await expect(page.locator("#step-11 .step-name")).toHaveCSS(
      "font-weight",
      "400",
    );
    await expect(page.locator("#step-11 .step-kind")).toHaveCSS(
      "font-weight",
      "700",
    );
    await expect(page.locator("#step-11 .step-badge")).toHaveCSS(
      "border-radius",
      "10.4px",
    );

    await page.locator("#step-11 .step-ref").first().click();
    await expect(page.locator("#step-8")).toBeFocused();
    await expect(page).toHaveURL(/#step-8$/);

    await page.emulateMedia({ media: "print" });
    await expect(page.locator("article section").first()).toHaveCSS(
      "column-count",
      "auto",
    );
    await page.waitForFunction(() =>
      document
        .querySelector("#step-11 .worked-icon")
        ?.shadowRoot?.querySelector("svg"),
    );

    const badgeLayout = await page.locator("#step-11").evaluate((step) => {
      const number = step.querySelector(".step-number").getBoundingClientRect();
      const icon = step.querySelector(".worked-icon").getBoundingClientRect();
      const refs = [...step.querySelectorAll(".step-ref")].map((ref) =>
        ref.getBoundingClientRect().toJSON(),
      );
      const svg = step
        .querySelector(".worked-icon")
        .shadowRoot?.querySelector("svg")
        ?.getBoundingClientRect();
      return {
        iconGap: number.left - icon.right,
        svgGap: svg ? number.left - svg.right : null,
        svgWidth: svg?.width,
        referenceGaps: refs
          .slice(1)
          .map((ref, index) => ref.left - refs[index].right),
        titleCenter:
          step.querySelector(".step-title").getBoundingClientRect().top +
          step.querySelector(".step-title").getBoundingClientRect().height / 2,
        usesCenter:
          step.querySelector(".step-uses").getBoundingClientRect().top +
          step.querySelector(".step-uses").getBoundingClientRect().height / 2,
      };
    });
    expect(badgeLayout.iconGap).toBeGreaterThanOrEqual(4);
    expect(badgeLayout.svgGap).toBeGreaterThanOrEqual(4);
    expect(badgeLayout.svgWidth).toBeLessThanOrEqual(28);
    expect(
      Math.abs(badgeLayout.titleCenter - badgeLayout.usesCenter),
    ).toBeLessThan(2);
    for (const gap of badgeLayout.referenceGaps) {
      expect(gap).toBeGreaterThanOrEqual(3);
    }
  });
});
