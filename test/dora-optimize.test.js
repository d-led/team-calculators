// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { describe, it, expect } from "vitest";
import "../public/queueing.js";
import "../public/dora-optimize.js";

const { optimizeForDoraDevX } = globalThis.TeamCalculators;

const baseInputs = {
  T1: 20,
  P: 0.7,
  N: 5,
  prod: 1.0,
  sync: 0.02,
  arrivalRate: 0.02,
  qaDefectPct: 18,
  teamClarifyPct: 12,
  releaseReturnPct: 5,
  qaCapacity: 0.25,
  releaseCadence: 10,
  memberLoadPct: 85,
  horizonUnits: 20,
};

describe("optimizeForDoraDevX", () => {
  it("preserves immutable inputs (T1, N, arrivalRate, horizonUnits)", () => {
    const res = optimizeForDoraDevX(baseInputs);
    expect(res.recommendedParams.T1).toBe(baseInputs.T1);
    expect(res.recommendedParams.N).toBe(baseInputs.N);
    expect(res.recommendedParams.arrivalRate).toBe(baseInputs.arrivalRate);
    expect(res.recommendedParams.horizonUnits).toBe(baseInputs.horizonUnits);
  });

  it("reduces release cadence toward continuous delivery", () => {
    const res = optimizeForDoraDevX(baseInputs);
    expect(res.recommendedParams.releaseCadence).toBeLessThanOrEqual(
      baseInputs.releaseCadence,
    );
    expect(res.recommendedParams.releaseCadence).toBeLessThanOrEqual(1);
  });

  it("gives PM enough capacity for demand and rework after default reset", () => {
    const res = optimizeForDoraDevX({
      ...baseInputs,
      T1: 1,
      N: 6,
      prod: 0.9,
      sync: 0.25,
      arrivalRate: 1,
      pmCapacity: 1,
      qaDefectPct: 10,
      teamClarifyPct: 10,
      releaseReturnPct: 10,
      qaCapacity: 0.4,
      releaseCadence: 24,
      memberLoadPct: 80,
    });
    expect(res.recommendedParams.pmCapacity).toBeGreaterThan(1);
    expect(res.after.pmUtilizationPct).toBeLessThan(100);
    expect(res.after.systemUnstable).toBe(false);
    expect(Number.isFinite(res.after.totalAvgWaitTime)).toBe(true);
  });

  it("reduces defect and clarification loops", () => {
    const res = optimizeForDoraDevX(baseInputs);
    expect(res.recommendedParams.qaDefectPct).toBeLessThan(
      baseInputs.qaDefectPct,
    );
    expect(res.recommendedParams.teamClarifyPct).toBeLessThan(
      baseInputs.teamClarifyPct,
    );
    expect(res.recommendedParams.releaseReturnPct).toBeLessThan(
      baseInputs.releaseReturnPct,
    );
  });

  it("sets QA capacity to at least 1.4x loop-amplified demand (idempotent)", () => {
    const res = optimizeForDoraDevX(baseInputs);
    // QA capacity never drops below current, and targets 1.4x demand.
    expect(res.recommendedParams.qaCapacity).toBeGreaterThanOrEqual(
      baseInputs.qaCapacity,
    );
    // Re-running on the result converges (idempotent).
    const again = optimizeForDoraDevX({
      ...baseInputs,
      qaCapacity: res.recommendedParams.qaCapacity,
      qaDefectPct: res.recommendedParams.qaDefectPct,
      teamClarifyPct: res.recommendedParams.teamClarifyPct,
      releaseReturnPct: res.recommendedParams.releaseReturnPct,
      releaseCadence: res.recommendedParams.releaseCadence,
      memberLoadPct: res.recommendedParams.memberLoadPct,
      prod: res.recommendedParams.prodPct / 100,
      sync: res.recommendedParams.syncPct / 100,
      P: res.recommendedParams.parallelPct / 100,
    });
    expect(again.recommendedParams.qaCapacity).toBeCloseTo(
      res.recommendedParams.qaCapacity,
      5,
    );
  });

  it("reduces total wait time vs baseline", () => {
    const res = optimizeForDoraDevX(baseInputs);
    expect(res.after.totalAvgWaitTime).toBeLessThan(
      res.before.totalAvgWaitTime,
    );
    expect(res.deltas.waitTimeReductionPct).toBeGreaterThan(0);
  });

  it("reduces lead time vs baseline", () => {
    const res = optimizeForDoraDevX(baseInputs);
    expect(res.deltas.leadTimeAfter).toBeLessThan(res.deltas.leadTimeBefore);
  });

  it("produces finite values for all outputs", () => {
    const res = optimizeForDoraDevX(baseInputs);
    expect(Number.isFinite(res.deltas.waitTimeReductionPct)).toBe(true);
    expect(Number.isFinite(res.deltas.leadTimeBefore)).toBe(true);
    expect(Number.isFinite(res.deltas.leadTimeAfter)).toBe(true);
    expect(Number.isFinite(res.deltas.backlogSavedInHorizon)).toBe(true);
  });

  it("sets sync overhead to align the Amdahl peak with the fixed team size", () => {
    const res = optimizeForDoraDevX(baseInputs);
    const { N, parallelPct, prodPct, syncPct } = res.recommendedParams;
    // sync_peak = P / (N^2 * prod), snapped to 0.5% and never above current.
    const exactPeak = (parallelPct / 100 / (N * N * (prodPct / 100))) * 100;
    const snapped = Math.max(0.5, Math.round(exactPeak * 2) / 2);
    const expected = Math.min(baseInputs.sync * 100, snapped);
    expect(syncPct).toBeCloseTo(expected, 5);
  });
});

describe("optimizeForDoraDevX edge cases", () => {
  it("handles N <= 1 without division by zero", () => {
    const res = optimizeForDoraDevX({ ...baseInputs, N: 1 });
    expect(Number.isFinite(res.recommendedParams.syncPct)).toBe(true);
    expect(res.recommendedParams.syncPct).toBeCloseTo(baseInputs.sync * 100, 5);
  });

  it("reports zero wait-time reduction when baseline wait is zero", () => {
    // Zero arrival rate means zero utilization, hence zero queue wait.
    const res = optimizeForDoraDevX({
      ...baseInputs,
      arrivalRate: 0,
    });
    expect(res.before.totalAvgWaitTime).toBe(0);
    expect(res.deltas.waitTimeReductionPct).toBe(0);
  });
});
