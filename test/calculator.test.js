// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { describe, it, expect } from "vitest";
import "../public/calculator.js";

const {
  calcIdealAmdahl,
  calcTimeComponents,
  formatDuration,
  findOptimalTeam,
  flowEfficiency,
  effectiveLeadTime,
  validateLeadTimes,
  resourceEfficiency,
} = globalThis.TeamCalculators;

describe("calcIdealAmdahl", () => {
  it("returns 1 for a fully sequential workload (P=0)", () => {
    expect(calcIdealAmdahl(0, 10)).toBeCloseTo(1);
  });

  it("returns N for a fully parallel workload (P=1)", () => {
    expect(calcIdealAmdahl(1, 8)).toBeCloseTo(8);
  });

  it("matches Amdahl's law for a mixed workload", () => {
    // P=0.7, N=6 -> 1 / (0.3 + 0.7/6)
    expect(calcIdealAmdahl(0.7, 6)).toBeCloseTo(1 / (0.3 + 0.7 / 6));
  });
});

describe("calcTimeComponents", () => {
  it("splits time into sequential, parallel, and sync components", () => {
    const res = calcTimeComponents(40, 0.7, 6, 0.9, 0.25);
    expect(res.seqTime).toBeCloseTo(40 * 0.3);
    expect(res.parTime).toBeCloseTo(40 * (0.7 / (6 * 0.9)));
    expect(res.syncTime).toBeCloseTo(40 * 0.25 * 5);
    expect(res.totalTime).toBeCloseTo(res.seqTime + res.parTime + res.syncTime);
    expect(res.speedup).toBeCloseTo(40 / res.totalTime);
  });

  it("has no sync overhead for a single person", () => {
    const res = calcTimeComponents(40, 0.7, 1, 0.9, 0.25);
    expect(res.syncTime).toBe(0);
  });
});

describe("formatDuration", () => {
  it("pluralizes the unit for values other than 1", () => {
    expect(formatDuration(20, "days")).toBe("20.0 days");
  });

  it("singularizes the unit for a value of 1", () => {
    expect(formatDuration(1, "days")).toBe("1.0 day");
  });

  it("drops decimals for large values", () => {
    expect(formatDuration(150, "hours")).toBe("150 hours");
  });
});

describe("findOptimalTeam", () => {
  it("returns N=1 when sync overhead makes any team slower", () => {
    const { bestN } = findOptimalTeam(40, 0.7, 0.9, 0.95);
    expect(bestN).toBe(1);
  });

  it("finds a team larger than 1 when parallelization helps", () => {
    const { bestN, bestRes } = findOptimalTeam(40, 0.9, 0.9, 0.05);
    expect(bestN).toBeGreaterThan(1);
    // The optimal result must be no slower than any other team size.
    for (let n = 1; n <= 30; n++) {
      const res = calcTimeComponents(40, 0.9, n, 0.9, 0.05);
      expect(bestRes.totalTime).toBeLessThanOrEqual(res.totalTime + 1e-9);
    }
  });

  it("finds optima beyond the 30-person slider range", () => {
    const { bestN, bestRes } = findOptimalTeam(40, 0.999, 1, 0.0001);
    expect(bestN).toBeGreaterThan(30);
    expect(bestN).toBeLessThanOrEqual(1000);
    expect(bestRes.totalTime).toBeLessThan(
      calcTimeComponents(40, 0.999, 30, 1, 0.0001).totalTime,
    );
  });
});

describe("edge cases", () => {
  it("calcTimeComponents guards against prod=0 and N=0", () => {
    const res = calcTimeComponents(40, 0.7, 0, 0, 0.25);
    expect(Number.isFinite(res.totalTime)).toBe(true);
    expect(Number.isFinite(res.speedup)).toBe(true);
    expect(res.parTime).toBeGreaterThan(0);
  });

  it("calcTimeComponents guards against P=0 and prod=0 (0/0)", () => {
    const res = calcTimeComponents(40, 0, 6, 0, 0.25);
    expect(Number.isFinite(res.totalTime)).toBe(true);
    expect(Number.isNaN(res.totalTime)).toBe(false);
  });

  it("calcIdealAmdahl clamps P to [0,1] and N to >=1", () => {
    expect(calcIdealAmdahl(1.5, 1)).toBeCloseTo(1);
    expect(calcIdealAmdahl(-0.5, 1)).toBeCloseTo(1);
    expect(calcIdealAmdahl(0.7, 0)).toBeCloseTo(1);
  });

  it("calcTimeComponents returns speedup 0 when T1=0", () => {
    const res = calcTimeComponents(0, 0.7, 6, 0.9, 0.25);
    expect(res.speedup).toBe(0);
  });

  it("findOptimalTeam guards against maxN < 1", () => {
    const { bestN } = findOptimalTeam(40, 0.7, 0.9, 0.25, 0);
    expect(bestN).toBe(1);
  });

  it("formatDuration guards against non-finite values", () => {
    expect(formatDuration(Infinity, "days")).toBe("0.0 days");
    expect(formatDuration(NaN, "days")).toBe("0.0 days");
  });
});

describe("flowEfficiency / resourceEfficiency", () => {
  it("flowEfficiency is value-added time over elapsed time", () => {
    expect(flowEfficiency(20, 20)).toBeCloseTo(100);
    expect(flowEfficiency(20, 40)).toBeCloseTo(50);
    expect(flowEfficiency(20, 0)).toBe(0);
  });

  it("resourceEfficiency is speedup per person", () => {
    expect(resourceEfficiency(2, 4)).toBeCloseTo(50);
    expect(resourceEfficiency(1, 1)).toBeCloseTo(100);
    expect(resourceEfficiency(1, 0)).toBe(0);
  });

  it("uses the 15% PM benchmark as elapsed time without adding service time", () => {
    const elapsed = effectiveLeadTime(20 / 3, 1.68);
    expect(elapsed).toBeCloseTo(20 / 3);
    expect(flowEfficiency(1, elapsed)).toBeCloseTo(15);
  });

  it("uses the DORA measurement when it is the only known lead time", () => {
    expect(flowEfficiency(1, effectiveLeadTime(4, 1.68))).toBeCloseTo(25);
  });

  it("falls back to modeled time for unknown or invalid measurements", () => {
    expect(effectiveLeadTime(null, 1.68)).toBe(1.68);
    expect(effectiveLeadTime(NaN, 1.68)).toBe(1.68);
    expect(effectiveLeadTime(0, 1.68)).toBe(1.68);
  });

  it("does not let a short measurement exceed modeled active time", () => {
    expect(effectiveLeadTime(1, 2)).toBe(2);
    expect(flowEfficiency(1, effectiveLeadTime(1, 2))).toBe(50);
  });
});

describe("validateLeadTimes", () => {
  it("accepts team lead time up to the PM-to-deploy boundary", () => {
    expect(validateLeadTimes(6, 4).valid).toBe(true);
    expect(validateLeadTimes(4, 4).valid).toBe(true);
  });

  it("rejects DORA team lead time longer than PM lead time", () => {
    const result = validateLeadTimes(4, 6);
    expect(result.valid).toBe(false);
    expect(result.message).toContain("cannot be longer");
  });

  it("does not constrain a known value when the other is unknown", () => {
    expect(validateLeadTimes(null, 6).valid).toBe(true);
    expect(validateLeadTimes(4, null).valid).toBe(true);
    expect(validateLeadTimes(null, null).valid).toBe(true);
  });
});
