// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { describe, it, expect, beforeEach, vi } from "vitest";
import "../public/storage.js";

const { DEFAULTS, STORAGE_KEY, sanitizeInputs, loadInputs, saveInputs } =
  globalThis.TeamCalculators;

describe("sanitizeInputs", () => {
  it("returns defaults for null/undefined/non-object input", () => {
    expect(sanitizeInputs(null)).toEqual(DEFAULTS);
    expect(sanitizeInputs(undefined)).toEqual(DEFAULTS);
    expect(sanitizeInputs("garbage")).toEqual(DEFAULTS);
    expect(sanitizeInputs(42)).toEqual(DEFAULTS);
  });

  it("passes through a fully valid object", () => {
    const valid = {
      soloTime: 1,
      unit: "weeks",
      parallel: 70,
      team: 6,
      prod: 90,
      sync: 25,
      pmLeadTime: 12,
      teamLeadTime: 4,
      pmLeadTimeKnown: false,
      teamLeadTimeKnown: false,
      arrivalRate: 1,
      qaDefectPct: 10,
      teamClarifyPct: 10,
      releaseReturnPct: 10,
      qaCapacity: 2,
      releaseCadence: 24,
      memberLoadPct: 80,
      horizonUnits: 4,
      pmCapacity: 1,
      aiBoost: 1.35,
      qaAiBoost: 1,
      pmAiBoost: 1,
      teamingPct: 80,
      wholeStream: false,
    };
    expect(sanitizeInputs(valid)).toEqual(valid);
  });

  it("clamps out-of-range numbers to the allowed bounds", () => {
    const out = sanitizeInputs({
      soloTime: 999999,
      parallel: 500,
      team: 0,
      prod: -5,
      sync: 200,
    });
    expect(out.soloTime).toBe(10000);
    expect(out.parallel).toBe(100);
    expect(out.team).toBe(1);
    expect(out.prod).toBe(10);
    expect(out.sync).toBe(95);
  });

  it("falls back to defaults for malformed values", () => {
    const out = sanitizeInputs({
      soloTime: null,
      unit: "fortnights",
      parallel: "not-a-number",
      team: "",
      prod: undefined,
      sync: false,
    });
    expect(out.soloTime).toBe(DEFAULTS.soloTime);
    expect(out.unit).toBe(DEFAULTS.unit);
    expect(out.parallel).toBe(DEFAULTS.parallel);
    expect(out.team).toBe(DEFAULTS.team);
    expect(out.prod).toBe(DEFAULTS.prod);
    expect(out.sync).toBe(DEFAULTS.sync);
  });

  it("rounds team size to a whole number", () => {
    expect(sanitizeInputs({ team: 6.7 }).team).toBe(7);
    expect(sanitizeInputs({ team: 6.2 }).team).toBe(6);
  });

  it("supports manual team sizes up to 1000", () => {
    expect(sanitizeInputs({ team: 900 }).team).toBe(900);
    expect(sanitizeInputs({ team: 1000 }).team).toBe(1000);
    expect(sanitizeInputs({ team: 1001 }).team).toBe(1000);
  });

  it("preserves unknown lead-time flags and their last entered values", () => {
    const out = sanitizeInputs({
      pmLeadTime: 12,
      teamLeadTime: 3,
      pmLeadTimeKnown: false,
      teamLeadTimeKnown: false,
    });
    expect(out.pmLeadTime).toBe(12);
    expect(out.teamLeadTime).toBe(3);
    expect(out.pmLeadTimeKnown).toBe(false);
    expect(out.teamLeadTimeKnown).toBe(false);
  });

  it("defaults both lead times to unknown but retains benchmark values", () => {
    const out = sanitizeInputs({});
    expect(out.pmLeadTime).toBe(12);
    expect(out.teamLeadTime).toBe(4);
    expect(out.pmLeadTimeKnown).toBe(false);
    expect(out.teamLeadTimeKnown).toBe(false);
  });
});

describe("loadInputs / saveInputs", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
    });
  });

  it("loadInputs returns defaults when nothing is stored", () => {
    expect(loadInputs()).toEqual(DEFAULTS);
  });

  it("loadInputs sanitizes stored JSON", () => {
    localStorage.getItem.mockReturnValue(
      JSON.stringify({ soloTime: 999999, unit: "weeks", team: 3 }),
    );
    const out = loadInputs();
    expect(out.soloTime).toBe(10000);
    expect(out.unit).toBe("weeks");
    expect(out.team).toBe(3);
  });

  it("loadInputs returns defaults on malformed JSON", () => {
    localStorage.getItem.mockReturnValue("{not valid json");
    expect(loadInputs()).toEqual(DEFAULTS);
  });

  it("saveInputs writes JSON to localStorage", () => {
    const inputs = { soloTime: 40, unit: "hours" };
    saveInputs(inputs);
    expect(localStorage.setItem).toHaveBeenCalledWith(
      STORAGE_KEY,
      JSON.stringify(inputs),
    );
  });

  it("saveInputs swallows storage errors", () => {
    localStorage.setItem.mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    expect(() => saveInputs({})).not.toThrow();
  });
});
