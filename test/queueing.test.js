// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { describe, it, expect } from "vitest";
import "../public/queueing.js";

const { calculateQueueingSystem, generateLeSSQueueingCurves } =
  globalThis.TeamCalculators;

const base = {
  teamUnitTime: 10.3,
  arrivalRate: 1,
  qaDefectPct: 20,
  teamClarifyPct: 20,
  releaseReturnPct: 20,
  qaCapacity: 2,
  releaseCadence: 1,
  memberLoadPct: 80,
  horizonUnits: 4,
};

describe("calculateQueueingSystem", () => {
  it("computes loop multiplier from the three rework gates", () => {
    // passThrough = 0.8^3 = 0.512 -> multiplier = 1/0.512 = 1.953125
    const res = calculateQueueingSystem(base);
    expect(res.loopMultiplier).toBeCloseTo(1 / 0.512);
  });

  it("returns loop multiplier 1 when there is no rework", () => {
    const res = calculateQueueingSystem({
      ...base,
      qaDefectPct: 0,
      teamClarifyPct: 0,
      releaseReturnPct: 0,
    });
    expect(res.loopMultiplier).toBeCloseTo(1);
  });

  it("computes effective arrival rates", () => {
    const res = calculateQueueingSystem(base);
    expect(res.effTeamArrival).toBeCloseTo(1 / 0.512);
    expect(res.effQaArrival).toBeCloseTo(1 / (0.8 * 0.8));
  });

  it("clamps release batch size to at least 1 (continuous flow)", () => {
    // With tiny delivered throughput, batch size clamps to 1, so the
    // variability factor is 1.0 (never below single-item M/M/1).
    const res = calculateQueueingSystem({ ...base, releaseCadence: 4 });
    expect(res.releaseBatchSize).toBeGreaterThanOrEqual(1);
    expect(res.batchVariabilityFactor).toBeGreaterThanOrEqual(1);
  });

  it("computes batch size from delivered throughput when it exceeds 1", () => {
    // Small teamUnitTime => high team capacity => delivered throughput
    // large enough that batch size = deliveredThroughput * cadence > 1.
    const res = calculateQueueingSystem({
      ...base,
      teamUnitTime: 0.1,
      arrivalRate: 10,
      qaCapacity: 100,
      releaseCadence: 4,
    });
    expect(res.releaseBatchSize).toBeGreaterThan(1);
    expect(res.batchVariabilityFactor).toBeCloseTo(
      (1 + res.releaseBatchSize) / 2,
    );
  });

  it("flags an unstable system when team utilization >= 100%", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 100,
      memberLoadPct: 5,
    });
    expect(res.systemUnstable).toBe(true);
  });

  it("reports negative (draining) backlog change when the system keeps up", () => {
    // effTeamCapacity = 0.8 / 10.3 ≈ 0.0777; keep arrival well below that.
    // With signed backlog change, a stable system drains its backlog, so the
    // net change is negative (not clamped to zero).
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 0.01,
      qaCapacity: 10,
    });
    expect(res.totalBacklogGrowthPerTime).toBeLessThan(0);
    expect(res.extraWorkTimePerTimeUnit).toBeLessThan(0);
    expect(res.additionalBacklogInHorizon).toBeLessThan(0);
    expect(res.additionalBacklogInHorizon).toBeCloseTo(
      res.totalBacklogGrowthPerTime * 4,
    );
  });

  it("accumulates backlog over the horizon when overloaded", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 10,
      memberLoadPct: 5,
      horizonUnits: 4,
    });
    expect(res.totalBacklogGrowthPerTime).toBeGreaterThan(0);
    expect(res.additionalBacklogInHorizon).toBeCloseTo(
      res.totalBacklogGrowthPerTime * 4,
    );
  });

  it("clamps percentages to avoid division by zero", () => {
    const res = calculateQueueingSystem({
      ...base,
      qaDefectPct: 100,
      teamClarifyPct: 100,
      releaseReturnPct: 100,
    });
    expect(Number.isFinite(res.loopMultiplier)).toBe(true);
    expect(res.loopMultiplier).toBeGreaterThan(0);
  });

  it("reports infinite wait time when a stage is overloaded", () => {
    const res = calculateQueueingSystem(base);
    // base has teamUtilization > 100%, so wait time is infinite.
    expect(res.totalAvgWaitTime).toBe(Infinity);
  });

  it("reports finite wait time when the system keeps up", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 0.01,
      qaCapacity: 10,
    });
    expect(Number.isFinite(res.totalAvgWaitTime)).toBe(true);
  });

  it("computes QA loop multiplier separately from team loop multiplier", () => {
    const res = calculateQueueingSystem(base);
    // qaLoopMult = 1/((1-rQA)(1-rRel)) = 1/(0.8*0.8) = 1.5625
    expect(res.qaLoopMult).toBeCloseTo(1 / (0.8 * 0.8));
    // teamLoopMult = 1/(0.8^3) = 1.953125
    expect(res.loopMultiplier).toBeCloseTo(1 / 0.512);
  });

  it("computes net delivery ceilings and system max throughput", () => {
    const res = calculateQueueingSystem(base);
    // teamGrossCap = load / teamUnitTime = 0.8 / 10.3
    const teamGrossCap = 0.8 / 10.3;
    const teamNetCeiling = teamGrossCap / res.loopMultiplier;
    const qaNetCeiling = 2 / res.qaLoopMult;
    expect(res.teamNetCeiling).toBeCloseTo(teamNetCeiling);
    expect(res.qaNetCeiling).toBeCloseTo(qaNetCeiling);
    expect(res.systemMaxThroughput).toBeCloseTo(
      Math.min(teamNetCeiling, qaNetCeiling),
    );
  });

  it("identifies the bottleneck stage by higher utilization", () => {
    const res = calculateQueueingSystem(base);
    const expected =
      res.qaUtilizationPct > res.teamUtilizationPct ? "QA Stage" : "Team";
    expect(res.bottleneckStage).toBe(expected);
  });

  it("caps delivered throughput at the system bottleneck", () => {
    const res = calculateQueueingSystem(base);
    expect(res.actualDeliveredThroughput).toBeCloseTo(
      Math.min(base.arrivalRate, res.systemMaxThroughput),
    );
  });

  it("applies multi-visit penalty to queue wait times", () => {
    const res = calculateQueueingSystem(base);
    // teamQueueWait includes teamLoopMult; qaQueueWait includes qaLoopMult.
    expect(res.teamQueueWait).toBeGreaterThan(0);
    expect(res.qaQueueWait).toBeGreaterThan(0);
    expect(res.totalAvgWaitTime).toBeCloseTo(
      res.teamQueueWait + res.qaQueueWait,
    );
  });
});

describe("generateLeSSQueueingCurves", () => {
  const curveParams = {
    teamUnitTime: 10.3,
    arrivalRate: 0.08,
    qaDefectPct: 15,
    teamClarifyPct: 10,
    releaseReturnPct: 5,
    releaseCadence: 14,
  };

  it("samples utilization from 0% to 98%", () => {
    const curves = generateLeSSQueueingCurves(curveParams);
    expect(curves.points.length).toBe(99);
    expect(curves.points[0].utilizationPct).toBe(0);
    expect(curves.points[98].utilizationPct).toBe(98);
  });

  it("computes a loop multiplier and batch factor", () => {
    const curves = generateLeSSQueueingCurves(curveParams);
    expect(curves.loopMultiplier).toBeGreaterThan(1);
    expect(curves.batchFactor).toBeGreaterThan(1);
  });

  it("finds an optimal utilization between 0 and 98", () => {
    const curves = generateLeSSQueueingCurves(curveParams);
    expect(curves.optimalUtilizationPct).toBeGreaterThanOrEqual(0);
    expect(curves.optimalUtilizationPct).toBeLessThanOrEqual(98);
  });

  it("normalizes net throughput to a 0-100 scale", () => {
    const curves = generateLeSSQueueingCurves(curveParams);
    const max = Math.max(...curves.points.map((p) => p.netThroughputNorm));
    expect(max).toBeCloseTo(100);
  });

  it("produces finite ratios across all points", () => {
    const curves = generateLeSSQueueingCurves(curveParams);
    for (const pt of curves.points) {
      expect(Number.isFinite(pt.normalizedRatio)).toBe(true);
      expect(Number.isFinite(pt.mm1Ratio)).toBe(true);
      expect(Number.isFinite(pt.mythRatio)).toBe(true);
    }
  });
});

describe("PM stage", () => {
  it("identifies PM as the bottleneck when pmCapacity is low", () => {
    const res = calculateQueueingSystem({
      teamUnitTime: 1,
      arrivalRate: 1,
      pmCapacity: 0.1,
      qaDefectPct: 0,
      teamClarifyPct: 0,
      releaseReturnPct: 0,
      qaCapacity: 100,
      releaseCadence: 1,
      memberLoadPct: 100,
    });
    expect(res.bottleneckStage).toBe("PM");
    expect(res.pmUtilizationPct).toBeGreaterThan(100);
  });

  it("defaults pmCapacity to Infinity (no PM bottleneck)", () => {
    const res = calculateQueueingSystem(base);
    expect(res.pmUtilizationPct).toBe(0);
    expect(res.pmNetCeiling).toBe(Infinity);
  });

  it("accounts for loop-back traffic in PM utilization", () => {
    // PM receives new arrivals PLUS team clarifications and release returns.
    // pmLoopMult = (1 - rQA + rQA*rPM) / ((1-rPM)(1-rQA)(1-rRel))
    //            = (1 - 0.2 + 0.04) / 0.8^3 = 0.84 / 0.512 = 1.640625
    const res = calculateQueueingSystem({
      teamUnitTime: 1,
      arrivalRate: 1,
      pmCapacity: 1,
      qaDefectPct: 20,
      teamClarifyPct: 20,
      releaseReturnPct: 20,
      qaCapacity: 100,
      releaseCadence: 1,
      memberLoadPct: 100,
    });
    expect(res.pmUtilizationPct).toBeCloseTo(164.0625);
    expect(res.pmNetCeiling).toBeCloseTo(1 / 1.640625);
  });

  it("PM utilization is just arrival/capacity when there are no loops", () => {
    const res = calculateQueueingSystem({
      teamUnitTime: 1,
      arrivalRate: 1,
      pmCapacity: 2,
      qaDefectPct: 0,
      teamClarifyPct: 0,
      releaseReturnPct: 0,
      qaCapacity: 100,
      releaseCadence: 1,
      memberLoadPct: 100,
    });
    expect(res.pmUtilizationPct).toBeCloseTo(50);
    expect(res.pmNetCeiling).toBeCloseTo(2);
  });

  it("picks the upstream stage when two stages share the top utilization", () => {
    const res = calculateQueueingSystem({
      teamUnitTime: 1,
      arrivalRate: 0.5,
      pmCapacity: Infinity,
      qaDefectPct: 0,
      teamClarifyPct: 0,
      releaseReturnPct: 0,
      qaCapacity: 1,
      releaseCadence: 1,
      memberLoadPct: 100,
    });
    // teamUtil = 0.5, qaUtil = 0.5, pmUtil = 0 -> Team and QA tie; Team wins.
    expect(res.teamUtilizationPct).toBeCloseTo(50);
    expect(res.qaUtilizationPct).toBeCloseTo(50);
    expect(res.bottleneckStage).toBe("Team");
  });

  it("falls back to a safe service time for non-finite teamUnitTime", () => {
    const res = calculateQueueingSystem({
      ...base,
      teamUnitTime: NaN,
      arrivalRate: 0.01,
      qaCapacity: 10,
    });
    expect(Number.isFinite(res.teamUtilizationPct)).toBe(true);
    expect(Number.isFinite(res.totalAvgWaitTime)).toBe(true);
  });

  it("treats non-finite rework percentages as zero", () => {
    const res = calculateQueueingSystem({
      ...base,
      qaDefectPct: NaN,
      teamClarifyPct: Infinity,
      releaseReturnPct: NaN,
    });
    expect(res.loopMultiplier).toBeCloseTo(1);
  });

  it("computes flow efficiency as single-pass over loop-amplified lead time", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 0.01,
      qaCapacity: 10,
    });
    // onePass = team + pm + qa service times; touch = loop-amplified sum.
    expect(res.flowEfficiencyPct).toBeGreaterThan(0);
    expect(res.flowEfficiencyPct).toBeLessThanOrEqual(100);
    expect(Number.isFinite(res.leadTimePerUnit)).toBe(true);
    expect(res.leadTimePerUnit).toBeGreaterThan(0);
  });

  it("keeps completed-item efficiency finite when the queue is unstable", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 100,
      memberLoadPct: 5,
    });
    expect(res.systemUnstable).toBe(true);
    expect(res.totalAvgWaitTime).toBe(Infinity);
    expect(res.completedItemLeadTime).toBeGreaterThan(0);
    expect(Number.isFinite(res.completedItemLeadTime)).toBe(true);
    expect(res.flowEfficiencyPct).toBeGreaterThan(0);
  });

  it("excludes upstream PM intake age from average-item delivery efficiency", () => {
    const inputs = { ...base, arrivalRate: 0.01, qaCapacity: 10 };
    const modeled = calculateQueueingSystem(inputs);
    const res = calculateQueueingSystem({
      ...inputs,
      pmLeadTime: 100,
      teamLeadTime: 40,
    });
    expect(res.flowEfficiencyBasis).toBe("team-measured");
    expect(res.measuredLeadTime).toBe(40);
    expect(res.leadTimePerUnit).toBe(40);
    expect(res.totalAvgWaitTime).toBe(modeled.totalAvgWaitTime);
    expect(res.flowEfficiencyPct).toBeLessThan(modeled.flowEfficiencyPct);

    const longerUpstreamIntake = calculateQueueingSystem({
      ...inputs,
      pmLeadTime: 1000,
      teamLeadTime: 40,
    });
    expect(longerUpstreamIntake.flowEfficiencyPct).toBe(
      res.flowEfficiencyPct,
    );
  });

  it("uses DORA lead time when PM lead time is unknown", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 0.01,
      qaCapacity: 10,
      pmLeadTime: null,
      teamLeadTime: 100,
    });
    expect(res.flowEfficiencyBasis).toBe("team-measured");
    expect(res.leadTimePerUnit).toBe(100);
  });

  it("retains the modeled lead time when both measurements are unknown", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 0.01,
      qaCapacity: 10,
      pmLeadTime: null,
      teamLeadTime: null,
    });
    expect(res.flowEfficiencyBasis).toBe("modeled");
    expect(res.leadTimePerUnit).toBe(res.modeledLeadTimePerUnit);
  });

  it("does not let measured lead time shorter than touch time exceed 100%", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 0.01,
      qaCapacity: 10,
      pmLeadTime: 0.001,
      teamLeadTime: 0.001,
    });
    expect(res.leadTimePerUnit).toBeGreaterThanOrEqual(res.measuredLeadTime);
    expect(res.flowEfficiencyPct).toBeLessThanOrEqual(100);
  });

  it("uses measured completed-item lead time without hiding queue instability", () => {
    const res = calculateQueueingSystem({
      ...base,
      arrivalRate: 100,
      memberLoadPct: 5,
      pmLeadTime: 500,
      teamLeadTime: 500,
    });
    expect(res.systemUnstable).toBe(true);
    expect(res.flowEfficiencyBasis).toBe("team-measured");
    expect(res.totalAvgWaitTime).toBe(Infinity);
    expect(res.completedItemLeadTime).toBe(500);
    expect(res.flowEfficiencyPct).toBeGreaterThan(0);
  });
});
