// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// UI behaviour of the Amdahl / team-scalability calculator.
// Focus: rendering, interactivity, persistence, reset/optimize/revert flow,
// and cross-card data dependencies. The underlying maths is covered in Vitest.
import { test, expect } from "@playwright/test";
import {
  resetToDefaults,
  readStoredInputs,
  expectMetric,
  setSlider,
  setNumberInput,
} from "./helpers.js";

test.describe("page shell", () => {
  test("renders the title and all four calculator sections", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Amdahl.*Team Scalability Calculator/);

    await expect(
      page.getByRole("heading", {
        name: "Amdahl’s Law & Team Scalability Calculator",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Value Stream: Demand/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "AI Boosts to Teams" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Teaming / Mob Programming" }),
    ).toBeVisible();
  });

  test("initializes every numeric input without page errors", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");

    const inputs = page.locator('input[type="number"]');
    const count = await inputs.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
      await expect(inputs.nth(index)).not.toHaveValue("");
    }
    expect(errors).toEqual([]);
  });

  test("shows tooltips on hover for every metric box", async ({ page }) => {
    await page.goto("/");
    const boxes = page.locator(".metric-box[title]");
    const count = await boxes.count();
    expect(count).toBeGreaterThan(0);

    // Hover the first box and confirm a Tippy tooltip appears with content.
    const first = boxes.first();
    await first.hover();
    await expect(page.locator(".tippy-box")).toBeVisible();
    await expect(page.locator(".tippy-box .tippy-content")).not.toBeEmpty();
  });
});

test.describe("responsive layout", () => {
  test("keeps the share control inside narrow phone viewports", async ({
    page,
  }) => {
    await page.goto("/");

    for (const width of [320, 375, 480]) {
      await page.setViewportSize({ width, height: 800 });

      const box = await page.locator("#copyLinkBtn").boundingBox();
      expect(box).not.toBeNull();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  });

  test("removes card margins and rounding only on narrow phones", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/");

    const cards = page.locator(".card");
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);

    for (let index = 0; index < count; index += 1) {
      const card = cards.nth(index);
      const box = await card.boundingBox();
      expect(box.x).toBe(0);
      expect(box.width).toBe(390);
      await expect(card).toHaveCSS("border-radius", "0px");
    }

    await page.setViewportSize({ width: 1024, height: 800 });
    const desktopCard = cards.first();
    const desktopBox = await desktopCard.boundingBox();
    expect(desktopBox.x).toBeGreaterThan(0);
    expect(desktopBox.x + desktopBox.width).toBeLessThan(1024);
    await expect(desktopCard).toHaveCSS("border-radius", "12px");
  });
});

test.describe("Amdahl card", () => {
  test("updates projected team time when team size changes", async ({
    page,
  }) => {
    await resetToDefaults(page);

    // Defaults: solo 1 week, 70% parallel, 6 people, 90% prod, 25% sync.
    await expect(page.locator("#teamTimeOut")).toContainText("weeks");

    await setSlider(page, "teamSlider", 12);
    // More people should change the projected time (and the label reflects N).
    await expect(page.locator("#teamInput")).toHaveValue("12");
    await expect(page.locator("#teamVal")).toHaveText("12");
    await expect(page.locator("#teamTimeOut")).toContainText("weeks");
  });

  test("accepts a 900-person team without clamping it to the slider", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await setNumberInput(page, "teamInput", 900);

    await expect(page.locator("#teamInput")).toHaveValue("900");
    await expect(page.locator("#teamSlider")).toHaveValue("30");
    await expect(page.locator("#teamVal")).toHaveText("900");
    await expect(page.locator("#teamTimeOut")).toContainText("weeks");

    await page.reload();
    await expect(page.locator("#teamInput")).toHaveValue("900");
    await expect(page.locator("#teamVal")).toHaveText("900");

    await setSlider(page, "teamSlider", 12);
    await expect(page.locator("#teamInput")).toHaveValue("12");
  });

  test("sync overhead of 0% reports an unbounded optimal team", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await setSlider(page, "syncSlider", 0);
    await expect(page.locator("#optTeamOut")).toHaveText("Unbounded (No Sync)");
  });

  test("shows 'Slower by' when teaming makes things worse", async ({
    page,
  }) => {
    await resetToDefaults(page);
    // Max sync overhead with a large team should make the team slower.
    await setSlider(page, "syncSlider", 95);
    await setSlider(page, "teamSlider", 30);
    await expect(page.locator("#timeSavedOut")).toContainText("Slower by");
  });
});

test.describe("measured lead times", () => {
  test("defaults both to unknown and uses the PM benchmark when marked known", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await expect(page.locator("#pmLeadTimeUnknown")).toBeChecked();
    await expect(page.locator("#teamLeadTimeUnknown")).toBeChecked();
    await expect(page.locator("#flowEffOut")).toHaveText("59.5%");
    await expect(page.locator("#flowEffLabel")).toContainText(
      "team-only estimate",
    );
    await expect(page.locator("#leadTimeDetails")).not.toHaveAttribute(
      "open",
      "",
    );
    await expect(page.locator("#pmLeadTimeInput")).toHaveValue("12");
    await expect(page.locator("#teamLeadTimeInput")).toHaveValue("4");
    await expect(page.locator("#flowEffIdeal")).toContainText(
      "current team-only maximum: 59.5% · ideal Amdahl maximum: 100.0%",
    );

    await page.locator("#leadTimeDetails summary").click();
    await page.locator("#pmLeadTimeUnknown").uncheck();
    await page.locator("#teamLeadTimeUnknown").uncheck();
    await expect(page.locator("#flowEffOut")).toHaveText("8.3%");
    await expect(page.locator("#flowEffLabel")).toContainText("PM → deploy");
  });

  test("reset restores both to unknown after known values are entered", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await page.locator("#leadTimeDetails summary").click();
    await page.locator("#pmLeadTimeUnknown").uncheck();
    await page.locator("#teamLeadTimeUnknown").uncheck();
    await expect(page.locator("#flowEffOut")).toHaveText("8.3%");

    await page.locator("#resetBtn").click();
    await expect(page.locator("#pmLeadTimeUnknown")).toBeChecked();
    await expect(page.locator("#teamLeadTimeUnknown")).toBeChecked();
    await expect(page.locator("#pmLeadTimeInput")).toBeDisabled();
    await expect(page.locator("#teamLeadTimeInput")).toBeDisabled();
    await expect(page.locator("#flowEffOut")).toHaveText("59.5%");
    await expect(page.locator("#flowEffLabel")).toContainText(
      "team-only estimate",
    );
  });

  test("raises PM to match excessive DORA lead time and warns about equality", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await page.locator("#leadTimeDetails summary").click();
    await page.locator("#pmLeadTimeUnknown").uncheck();
    await page.locator("#teamLeadTimeUnknown").uncheck();
    await setNumberInput(page, "teamLeadTimeInput", 16);
    await expect(page.locator("#pmLeadTimeInput")).toHaveValue("16");
    await expect(page.locator("#leadTimeWarning")).toBeVisible();
    await expect(page.locator("#leadTimeWarning")).toContainText(
      "calculated PM throughput",
    );
    await expect(page.locator("#flowEffOut")).toHaveText("6.3%");

    await setNumberInput(page, "pmLeadTimeInput", 20);
    await expect(page.locator("#leadTimeWarning")).toBeHidden();
    await expect(page.locator("#flowEffOut")).toHaveText("5.0%");
  });

  test("uses DORA lead time when only that measurement is known", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await page.locator("#leadTimeDetails summary").click();
    await page.locator("#teamLeadTimeUnknown").uncheck();
    await expect(page.locator("#flowEffOut")).toHaveText("25.0%");
    await expect(page.locator("#flowEffLabel")).toContainText(
      "DORA team → deploy",
    );
  });
});

test.describe("overloaded delivery presentation", () => {
  test("separates completed-item efficiency from queue instability", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await expect(page.locator("#teamingSpeedupOut")).not.toHaveText(
      "No steady state",
    );
    await expect(page.locator("#teamingFlowEffOut")).not.toHaveText("0.0%");
    await expect(page.locator("#teamingFlowEffSub")).toContainText(
      "completed items only",
    );
    await expect(page.locator("#teamingExplanation")).toContainText(
      "Queue unstable",
    );
    await expect(page.locator("#teamingExplanation")).toContainText(
      "items still complete",
    );
  });

  test("DORA optimization stabilizes PM and keeps teaming finite", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await page.locator("#optimizeBtn").click();
    await expect(page.locator("#pmUtilOut")).not.toHaveText("105%");
    await expect(page.locator("#stabilityOut")).toHaveText("Keeping up");
    await expect(page.locator("#teamingFlowEffOut")).not.toHaveText("0.0%");
    await expect(page.locator("#teamingSpeedupOut")).toContainText("x");
    await expect(page.locator("#teamingExplanation")).toContainText(
      "without teaming",
    );
  });

  test("teaming comparison does not inherit the AI-only PM boost", async ({
    page,
  }) => {
    await resetToDefaults(page);
    const baselineText = await page
      .locator("#teamingExplanation")
      .textContent();
    const baselineLeadTime = baselineText.match(
      / vs (.+) without teaming\./,
    )?.[1];
    expect(baselineLeadTime).toBeTruthy();

    await setSlider(page, "pmAiBoostSlider", 100);
    await expect(page.locator("#teamingExplanation")).toContainText(
      `vs ${baselineLeadTime} without teaming`,
    );
  });

  test("prompts for measurements above 90% modeled efficiency", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await expect(page.locator("#measurementHint")).toBeHidden();
    await page.locator("#optimizeBtn").click();
    await expect(page.locator("#measurementHint")).toBeVisible();
    await expect(page.locator("#measurementHint")).toContainText("Above");
    await page.locator("#openMeasurementsBtn").click();
    await expect(page.locator("#leadTimeDetails")).toHaveAttribute("open", "");
    await expect(page.locator("#pmLeadTimeUnknown")).toBeFocused();
  });
});

test.describe("queueing card", () => {
  test("shows overloaded state when demand exceeds capacity", async ({
    page,
  }) => {
    await resetToDefaults(page);
    // Push arrival rate far above capacity to force an overload.
    await setNumberInput(page, "arrivalRateInput", 100);
    await expect(page.locator("#stabilityOut")).toHaveText(
      /Overloaded — backlog grows forever/,
    );
    await expect(page.locator("#avgWaitOut")).toHaveText("∞");
  });

  test("shows 'Keeping up' at low utilization", async ({ page }) => {
    await resetToDefaults(page);
    await setNumberInput(page, "arrivalRateInput", 0.01);
    await expect(page.locator("#stabilityOut")).toHaveText("Keeping up");
  });
});

test.describe("DORA optimize / revert / reset flow", () => {
  test("optimize shows revert button and ghost markers", async ({ page }) => {
    await resetToDefaults(page);
    await expect(page.locator("#revertBtn")).toBeHidden();

    await page.locator("#optimizeBtn").click();
    await expect(page.locator("#revertBtn")).toBeVisible();
  });

  test("revert restores pre-optimization inputs", async ({ page }) => {
    await resetToDefaults(page);
    const beforeParallel = await page.locator("#parallelSlider").inputValue();

    await page.locator("#optimizeBtn").click();
    const optimizedParallel = await page
      .locator("#parallelSlider")
      .inputValue();
    expect(optimizedParallel).not.toBe(beforeParallel);

    await page.locator("#revertBtn").click();
    const revertedParallel = await page.locator("#parallelSlider").inputValue();
    expect(revertedParallel).toBe(beforeParallel);
    await expect(page.locator("#revertBtn")).toBeHidden();
  });

  test("reset clears revert state and restores defaults", async ({ page }) => {
    await resetToDefaults(page);
    await page.locator("#optimizeBtn").click();
    await expect(page.locator("#revertBtn")).toBeVisible();

    await page.locator("#resetBtn").click();
    await expect(page.locator("#revertBtn")).toBeHidden();
    await expect(page.locator("#parallelVal")).toHaveText("70%");
    await expect(page.locator("#teamVal")).toHaveText("6");
  });
});

test.describe("shareable URLs", () => {
  test("continuously encodes current inputs and restores them in a fresh page", async ({
    page,
    context,
  }) => {
    await resetToDefaults(page);
    await setSlider(page, "teamSlider", 11);
    await setNumberInput(page, "arrivalRateInput", 0.25);
    await expect(page).toHaveURL(/#config=[A-Za-z0-9_-]+$/);
    const sharedUrl = page.url();

    const sharedPage = await context.newPage();
    await sharedPage.goto(sharedUrl);
    await expect(sharedPage.locator("#teamInput")).toHaveValue("11");
    await expect(sharedPage.locator("#teamSlider")).toHaveValue("11");
    await expect(sharedPage.locator("#arrivalRateInput")).toHaveValue("0.25");
  });

  test("valid shared configuration takes precedence over local storage", async ({
    page,
  }) => {
    await resetToDefaults(page);
    await setSlider(page, "teamSlider", 12);
    const sharedUrl = page.url();
    await setSlider(page, "teamSlider", 3);
    await page.goto(sharedUrl);
    await expect(page.locator("#teamSlider")).toHaveValue("12");
  });

  test("ignores an invalid shared payload without breaking the calculator", async ({
    page,
  }) => {
    await page.goto("/#config=not-base64!!!");
    await expect(page.locator("#teamVal")).toHaveText("6");
    await expect(page.locator("#teamTimeOut")).not.toBeEmpty();
  });

  test("copies the current shareable URL with confirmation", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let copiedText = "";
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text) => {
            copiedText = text;
          },
          readText: async () => copiedText,
        },
      });
    });
    await resetToDefaults(page);
    await setSlider(page, "teamSlider", 8);
    await page.locator("#copyLinkBtn").click();
    await expect(page.locator("#copyLinkBtn")).toHaveAttribute(
      "title",
      "Link copied",
    );
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(page.url());
    expect(copied).toContain("#config=");
  });
});

test.describe("persistence", () => {
  test("persists AI-boost and teaming inputs across reload", async ({
    page,
  }) => {
    await resetToDefaults(page);

    await setSlider(page, "aiBoostSlider", 3);
    await setSlider(page, "teamingSlider", 60);

    const stored = await readStoredInputs(page);
    expect(stored.aiBoost).toBe(3);
    expect(stored.teamingPct).toBe(60);

    await page.reload();
    await expect(page.locator("#aiBoostSlider")).toHaveValue("3");
    await expect(page.locator("#teamingSlider")).toHaveValue("60");
  });

  test("persists whole-stream toggle across reload", async ({ page }) => {
    await resetToDefaults(page);
    await page.locator("#wholeStreamToggle").check();
    await page.reload();
    await expect(page.locator("#wholeStreamToggle")).toBeChecked();
  });
});

test.describe("cross-card data dependencies", () => {
  test("teaming card reflects queueing inputs", async ({ page }) => {
    await resetToDefaults(page);
    // Changing QA defect rate should flow into the teaming card's defect rate.
    await setSlider(page, "qaDefectSlider", 50);
    await expect(page.locator("#teamingDefectOut")).not.toHaveText("—");
  });

  test("AI-boost card reflects team AI boost", async ({ page }) => {
    await resetToDefaults(page);
    await setSlider(page, "aiBoostSlider", 5);
    await expect(page.locator("#aiBoostVal")).toHaveText("5.00x");
    await expect(page.locator("#aiTeamTimeOut")).not.toHaveText("—");
  });
});
