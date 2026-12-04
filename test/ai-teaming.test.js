// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { describe, it, expect } from "vitest";
import "../public/queueing.js";
import "../public/ai-boost.js";
import "../public/teaming.js";

const { calculateAiBoostedPipeline, calculateTeamingPipeline } =
  globalThis.TeamCalculators;

describe("calculateAiBoostedPipeline", () => {
  it("matches baseline unboosted behavior when aiBoost=1 and qaAiBoost=1", () => {
    const res = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      prod: 1.0,
      sync: 0.02,
      aiBoost: 1.0,
      qaAiBoost: 1.0,
      aiDefectDriftPct: 3,
      arrivalRate: 0.08,
      qaDefectPct: 15,
      teamClarifyPct: 10,
      releaseReturnPct: 5,
      qaCapacity: 0.5,
      releaseCadence: 5,
      memberLoadPct: 80,
    });
    // T_team = 20 * (0.3 + 0.7/5 + 0.02*4) = 20 * 0.52 = 10.4
    expect(res.aiTeamUnitTime).toBeCloseTo(10.4, 5);
    expect(res.effectiveQaCapacity).toBeCloseTo(0.5, 5);
    expect(res.effectiveQaDefectPct).toBeCloseTo(15, 5);
    expect(res.wastedAiSpeedupPct).toBe(0);
  });

  it("shifts bottleneck to QA and computes wasted AI capacity when Team AI outpaces QA", () => {
    const teamOnlyAi = calculateAiBoostedPipeline({
      T1: 5,
      P: 0.7,
      N: 8,
      prod: 1.0,
      sync: 0.02,
      aiBoost: 2.0,
      qaAiBoost: 1.0,
      aiDefectDriftPct: 4,
      qaDefectPct: 15,
      arrivalRate: 0.3,
      qaCapacity: 0.15,
    });

    expect(teamOnlyAi.isQaBottleneck).toBe(true);
    expect(teamOnlyAi.bottleneckStage).toBe("QA Stage");
    // Defect drift: 15 + 4 * (2.0 - 1.0) = 19%
    expect(teamOnlyAi.effectiveQaDefectPct).toBeCloseTo(19, 5);
    expect(teamOnlyAi.systemMaxThroughput).toBeCloseTo(
      teamOnlyAi.qaNetCeiling,
      5,
    );
    expect(teamOnlyAi.wastedAiSpeedupPct).toBeGreaterThan(0);
  });

  it("relieves QA bottleneck when qaAiBoost matches aiBoost", () => {
    const imbalanced = calculateAiBoostedPipeline({
      T1: 5,
      P: 0.7,
      N: 8,
      prod: 1.0,
      sync: 0.02,
      aiBoost: 2.0,
      qaAiBoost: 1.0,
      aiDefectDriftPct: 4,
      qaDefectPct: 15,
      arrivalRate: 0.02,
      qaCapacity: 0.05,
    });

    const balanced = calculateAiBoostedPipeline({
      T1: 5,
      P: 0.7,
      N: 8,
      prod: 1.0,
      sync: 0.02,
      aiBoost: 2.0,
      qaAiBoost: 2.0,
      aiDefectDriftPct: 4,
      qaDefectPct: 15,
      arrivalRate: 0.02,
      qaCapacity: 0.05,
    });

    expect(balanced.effectiveQaCapacity).toBeCloseTo(0.05 * 2.0, 5);
    expect(balanced.effectiveQaDefectPct).toBeCloseTo(15, 5);
    expect(balanced.qaQueueWait).toBeLessThan(imbalanced.qaQueueWait);
    expect(balanced.systemMaxThroughput).toBeGreaterThan(
      imbalanced.systemMaxThroughput,
    );
    expect(balanced.wastedAiSpeedupPct).toBeLessThan(
      imbalanced.wastedAiSpeedupPct,
    );
  });
});

describe("calculateTeamingPipeline", () => {
  it("reduces sync overhead quadratically and slashes loops in Dev-Only Teaming", () => {
    const devMob = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      sync: 0.04,
      teamingPct: 100,
      wholeStreamTeaming: false,
      baseQaDefectPct: 20,
      baseTeamClarifyPct: 16,
      baseReleaseReturnPct: 6,
      qaCapacity: 0.5,
    });

    expect(devMob.mode).toBe("Dev-Only Teaming");
    expect(devMob.effectiveSyncPct).toBeCloseTo(0, 5);
    // QA defects drop 65% (20 -> 7), PM clarifications drop 50% (16 -> 8)
    expect(devMob.effectiveQaDefectPct).toBeCloseTo(7.0, 5);
    expect(devMob.effectiveClarifyPct).toBeCloseTo(8.0, 5);
    expect(devMob.qaQueueWait).toBeGreaterThan(0);
  });

  it("eliminates separate QA queue wait in Whole-Stream Teaming", () => {
    const wholeStreamMob = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      teamingPct: 100,
      wholeStreamTeaming: true,
      arrivalRate: 0.12,
      qaCapacity: 0.25,
    });

    expect(wholeStreamMob.mode).toBe("Whole-Stream Teaming (PM + Team + QA)");
    expect(wholeStreamMob.qaQueueWait).toBe(0);
    expect(wholeStreamMob.isQaBottleneck).toBe(false);
  });

  it("blends smoothly between 0% and 100% teaming participation", () => {
    const halfMob = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 4,
      sync: 0.04,
      teamingPct: 50,
      wholeStreamTeaming: false,
      baseQaDefectPct: 20,
    });

    // effectiveSync = 0.04 * (1 - 0.5)^2 = 0.01 => 1.0%
    expect(halfMob.effectiveSyncPct).toBeCloseTo(1.0, 5);
    // effectiveQaDefectPct = 20 * (1 - 0.65 * 0.5) = 13.5%
    expect(halfMob.effectiveQaDefectPct).toBeCloseTo(13.5, 5);
  });
});

describe("teaming + AI boost composition", () => {
  it("whole-stream teaming zeroes out all return loops", () => {
    const res = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      teamingPct: 100,
      wholeStreamTeaming: true,
      arrivalRate: 0.12,
      qaCapacity: 0.25,
    });
    expect(res.effectiveQaDefectPct).toBe(0);
    expect(res.effectiveClarifyPct).toBe(0);
    expect(res.loopMultiplier).toBeCloseTo(1);
  });

  it("AI boost compresses teaming unit time", () => {
    const noAi = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      teamingPct: 80,
      aiBoost: 1.0,
    });
    const withAi = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      teamingPct: 80,
      aiBoost: 2.0,
    });
    expect(withAi.unitTime).toBeLessThan(noAi.unitTime);
  });
});

describe("calculateAiBoostedPipeline edge cases", () => {
  it("caps defect drift at 95%", () => {
    const res = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      aiBoost: 10,
      qaAiBoost: 1,
      aiDefectDriftPct: 20,
      qaDefectPct: 50,
    });
    expect(res.effectiveQaDefectPct).toBe(95);
  });

  it("has zero net AI gap when QA AI matches or exceeds team AI", () => {
    const res = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      aiBoost: 1.5,
      qaAiBoost: 2.0,
      aiDefectDriftPct: 4,
      qaDefectPct: 15,
    });
    expect(res.effectiveQaDefectPct).toBeCloseTo(15, 5);
  });

  it("guards prod <= 0", () => {
    const res = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      prod: 0,
      aiBoost: 1.0,
      qaAiBoost: 1.0,
    });
    expect(Number.isFinite(res.aiTeamUnitTime)).toBe(true);
  });

  it("reports zero wasted AI speedup when QA is not the bottleneck", () => {
    const res = calculateAiBoostedPipeline({
      T1: 5,
      P: 0.7,
      N: 8,
      aiBoost: 1.0,
      qaAiBoost: 1.0,
      arrivalRate: 0.01,
      qaCapacity: 100,
    });
    expect(res.wastedAiSpeedupPct).toBe(0);
  });

  it("scales finite PM capacity by the PM AI boost", () => {
    const boosted = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      pmAiBoost: 2.0,
      pmCapacity: 0.5,
    });
    expect(boosted.effectivePmCapacity).toBeCloseTo(1.0, 5);

    const unboosted = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      pmAiBoost: 1.0,
      pmCapacity: 0.5,
    });
    expect(unboosted.effectivePmCapacity).toBeCloseTo(0.5, 5);
  });

  it("leaves infinite PM capacity unbounded regardless of PM AI boost", () => {
    const res = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      pmAiBoost: 3.0,
      pmCapacity: Infinity,
    });
    expect(res.effectivePmCapacity).toBe(Infinity);
  });
});

describe("whole-stream teaming zeroes sync", () => {
  it("sets effective sync to 0 in whole-stream mode", () => {
    const res = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      sync: 0.04,
      teamingPct: 100,
      wholeStreamTeaming: true,
    });
    expect(res.effectiveSyncPct).toBe(0);
  });
});

describe("end-to-end flow efficiency", () => {
  it("AI pipeline reports flow efficiency that drops as queues grow", () => {
    const light = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      aiBoost: 1.0,
      qaAiBoost: 1.0,
      arrivalRate: 0.01,
      qaCapacity: 100,
    });
    const heavy = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      aiBoost: 1.0,
      qaAiBoost: 1.0,
      arrivalRate: 0.05,
      qaCapacity: 0.15,
    });
    expect(heavy.systemUnstable).toBe(false);
    expect(light.flowEfficiencyPct).toBeGreaterThan(heavy.flowEfficiencyPct);
    expect(light.flowEfficiencyPct).toBeGreaterThan(0);
    expect(light.flowEfficiencyPct).toBeLessThanOrEqual(100);
  });

  it("AI pipeline separates completed-item efficiency from queue instability", () => {
    const res = calculateAiBoostedPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      aiBoost: 1.0,
      qaAiBoost: 1.0,
      arrivalRate: 10,
      qaCapacity: 0.01,
    });
    expect(res.systemUnstable).toBe(true);
    expect(res.totalAvgWaitTime).toBe(Infinity);
    expect(res.flowEfficiencyPct).toBeGreaterThan(0);
    expect(res.actualDeliveredThroughput).toBeGreaterThan(0);
  });

  it("teaming pipeline exposes flow efficiency in both modes", () => {
    const dev = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      teamingPct: 80,
      wholeStreamTeaming: false,
      arrivalRate: 0.05,
      qaCapacity: 0.5,
    });
    const whole = calculateTeamingPipeline({
      T1: 20,
      P: 0.7,
      N: 5,
      teamingPct: 80,
      wholeStreamTeaming: true,
      arrivalRate: 0.05,
      qaCapacity: 0.5,
    });
    expect(dev.flowEfficiencyPct).toBeGreaterThan(0);
    expect(dev.flowEfficiencyPct).toBeLessThanOrEqual(100);
    expect(whole.flowEfficiencyPct).toBeGreaterThan(0);
    expect(whole.flowEfficiencyPct).toBeLessThanOrEqual(100);
  });
});
