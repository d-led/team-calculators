// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { describe, it, expect } from "vitest";
import "../public/storage.js";
import "../public/share-url.js";

const { decodeSharedInputs, encodeSharedInputs, sharedConfigHash, DEFAULTS } =
  globalThis.TeamCalculators;

describe("shareable configuration URLs", () => {
  it("round-trips a complete calculator configuration", () => {
    const inputs = {
      ...DEFAULTS,
      soloTime: 3.5,
      unit: "days",
      team: 9,
      pmLeadTimeKnown: true,
      teamLeadTimeKnown: true,
      wholeStream: true,
    };
    const hash = sharedConfigHash(inputs);
    expect(hash).toMatch(/^#config=[A-Za-z0-9_-]+$/);
    expect(decodeSharedInputs(hash)).toEqual(inputs);
  });

  it("sanitizes out-of-range and malformed values at the URL boundary", () => {
    const payload = {
      ...DEFAULTS,
      team: 500,
      unit: "fortnights",
      pmLeadTimeKnown: "yes",
    };
    const decoded = decodeSharedInputs(sharedConfigHash(payload));
    expect(decoded.team).toBe(500);
    expect(decoded.unit).toBe("weeks");
    expect(decoded.pmLeadTimeKnown).toBe(false);
  });

  it("rejects invalid, oversized, and non-object payloads", () => {
    expect(decodeSharedInputs("#config=not-base64!!!")).toBeNull();
    expect(() => sharedConfigHash(null)).toThrow(TypeError);
    expect(() => sharedConfigHash([1, 2, 3])).toThrow(TypeError);
    expect(decodeSharedInputs(`#config=${"A".repeat(20001)}`)).toBeNull();
  });

  it("returns null when no configuration hash is present", () => {
    expect(decodeSharedInputs("")).toBeNull();
    expect(decodeSharedInputs("#formulas")).toBeNull();
    expect(decodeSharedInputs(undefined)).toBeNull();
  });

  it("produces a compact payload containing only known input fields", () => {
    const encoded = encodeSharedInputs({
      ...DEFAULTS,
      unexpectedSecret: "do-not-share",
    });
    expect(encoded).not.toContain("unexpectedSecret");
    expect(encoded.length).toBeLessThan(2000);
  });
});
