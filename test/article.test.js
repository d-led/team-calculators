// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { describe, expect, it } from "vitest";
import "../public/calculator.js";
import "../public/storage.js";
import "../public/queueing.js";
import "../public/ai-boost.js";
import "../public/teaming.js";
import "../public/article.js";

const { DEFAULTS, buildWorksheet, formatNumber, renderWorksheet } =
  globalThis.TeamCalculators;

describe("worked-out article", () => {
  it("uses the calculator's exact default intermediate values", () => {
    const { derived, queue, ai, teaming } = buildWorksheet(DEFAULTS);

    expect(derived.components.seqTime).toBeCloseTo(0.3);
    expect(derived.components.parTime).toBeCloseTo(0.7 / 5.4);
    expect(derived.components.syncTime).toBeCloseTo(1.25);
    expect(derived.components.totalTime).toBeCloseTo(1.6796296296);
    expect(derived.components.speedup).toBeCloseTo(0.595359);
    expect(queue.passThroughProb).toBeCloseTo(0.729);
    expect(queue.loopMultiplier).toBeCloseTo(1 / 0.729);
    expect(queue.pmLoopMult).toBeCloseTo(1 + 0.1 / 0.729 + 0.1 / 0.9);
    expect(queue.teamServiceTime).toBeCloseTo(
      derived.components.totalTime / 0.8,
    );
    expect(ai.aiTimeComponents.seqTime).toBeCloseTo(0.3 / 1.0525);
    expect(ai.effectiveQaDefectPct).toBeCloseTo(11.05);
    expect(teaming.effectiveSyncPct).toBeCloseTo(1);
    expect(teaming.mobEffectiveWorkers).toBeCloseTo(6 ** 0.72);
  });

  it("renders labeled inputs, symbolic formulas, substitutions, and outputs", () => {
    const html = renderWorksheet(DEFAULTS);

    expect(html).toContain("Input:");
    expect(html).toContain("solo baseline effort");
    expect(html).toContain("(T₁)");
    expect(html).toContain("1 weeks");
    expect(html).toContain("Intermediate result:");
    expect(html).toContain("sequential time");
    expect(html).toContain("T_{\\mathrm{seq}} = T_1(1-P) = 1(1-0.7) = 0.3");
    expect(html).toContain("Output:");
    expect(html).toContain("projected team time");
    expect(html).toContain("total average queue wait");
    expect(html).toContain("AI-boosted team time");
    expect(html).toContain("teaming active work per item");
    expect(html).toContain("lead-time improvement versus no teaming");
    expect(html).toContain("data-tex=");
  });

  it("numbers every box and links deduplicated formula inputs", () => {
    const html = renderWorksheet(DEFAULTS);
    const ids = [...html.matchAll(/id="step-(\d+)"/g)].map((match) =>
      Number(match[1]),
    );

    expect(ids).toEqual(Array.from({ length: ids.length }, (_, i) => i + 1));
    expect(html).toContain('<span class="step-number">1</span>');
    expect(html).toContain('class="step-ref" href="#step-1"');
    expect(html).toContain('class="step-ref" href="#step-2"');
    expect(html).toContain('class="step-ref" href="#step-3"');
    expect(html).toContain("Uses:");
    expect(html).not.toContain("columns: 2");
  });

  it("never references a later step, including in what-if scenarios", () => {
    for (const inputs of [
      DEFAULTS,
      { ...DEFAULTS, wholeStream: true },
      { ...DEFAULTS, pmAiBoost: 3, aiBoost: 2, qaAiBoost: 1.5 },
    ]) {
      const html = renderWorksheet(inputs);
      const steps = html.split('<div class="worked-step ').slice(1);
      for (const step of steps) {
        const number = Number(step.match(/id="step-(\d+)"/)[1]);
        const refs = [...step.matchAll(/href="#step-(\d+)"/g)].map((match) =>
          Number(match[1]),
        );
        expect(refs.every((ref) => ref < number)).toBe(true);
      }
    }
  });

  it("makes unknown measurements and unstable queues explicit", () => {
    const html = renderWorksheet(DEFAULTS);

    expect(html).toContain("PM intake-to-deploy lead time");
    expect(html).toContain("(L_PM)");
    expect(html).toContain("Unknown");
    expect(html).toContain("team-only modeled estimate");
    expect(html).toContain("Overloaded — backlog grows without bound");
    expect(html).toContain(
      "An unstable steady-state queue does not mean completed items waited forever",
    );
    expect(html).not.toContain("NaN");
  });

  it("escapes dynamic text and formats non-finite values", () => {
    const html = renderWorksheet({ ...DEFAULTS, unit: "<script>" });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(formatNumber(Infinity)).toBe("∞");
    expect(formatNumber(NaN)).toBe("undefined");
    expect(formatNumber(1.23456789)).toBe("1.2346");
  });
});
