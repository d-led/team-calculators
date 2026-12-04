// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Defaults and per-input validation ranges (source of truth for both the
// HTML attributes and localStorage sanitization).

(() => {
  const TC = (globalThis.TeamCalculators ??= {});

  const STORAGE_KEY = "team-calculator-inputs";

  const DEFAULTS = {
    soloTime: 1,
    unit: "weeks",
    parallel: 70,
    team: 6,
    prod: 90,
    sync: 25,
    // Preserved benchmark values in the selected unit. Both start Unknown;
    // users explicitly opt into these illustrative 12-week PM and 4-week DORA
    // measurements. Null means unknown, not zero.
    pmLeadTime: 12,
    teamLeadTime: 4,
    pmLeadTimeKnown: false,
    teamLeadTimeKnown: false,
    // Queueing-network inputs (PM -> Team -> QA -> Release).
    arrivalRate: 1,
    pmCapacity: 1,
    qaDefectPct: 10,
    teamClarifyPct: 10,
    releaseReturnPct: 10,
    qaCapacity: 0.4,
    releaseCadence: 24,
    memberLoadPct: 80,
    horizonUnits: 4,
    // AI-boost and teaming inputs (not part of the queueing network).
    aiBoost: 1.35,
    qaAiBoost: 1,
    pmAiBoost: 1,
    teamingPct: 80,
    wholeStream: false,
  };

  const RANGES = {
    soloTime: { min: 0.5, max: 10000 },
    unit: ["hours", "days", "weeks"],
    parallel: { min: 0, max: 100 },
    team: { min: 1, max: 1000 },
    prod: { min: 10, max: 150 },
    sync: { min: 0, max: 95 },
    pmLeadTime: { min: 0.1, max: 10000 },
    teamLeadTime: { min: 0.1, max: 10000 },
    arrivalRate: { min: 0.01, max: 1000 },
    pmCapacity: { min: 0.01, max: 1000 },
    qaDefectPct: { min: 0, max: 99 },
    teamClarifyPct: { min: 0, max: 99 },
    releaseReturnPct: { min: 0, max: 99 },
    qaCapacity: { min: 0.01, max: 1000 },
    releaseCadence: { min: 0.1, max: 52 },
    memberLoadPct: { min: 1, max: 100 },
    horizonUnits: { min: 1, max: 52 },
    aiBoost: { min: 1, max: 10 },
    qaAiBoost: { min: 1, max: 10 },
    pmAiBoost: { min: 1, max: 100 },
    teamingPct: { min: 0, max: 100 },
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function sanitizeNumber(value, { min, max }, fallback) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      typeof value === "boolean"
    ) {
      return fallback;
    }
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return clamp(n, min, max);
  }

  function sanitizeUnit(value) {
    return RANGES.unit.includes(value) ? value : DEFAULTS.unit;
  }

  // Pure: coerce and clamp a raw (possibly malformed) inputs object into a
  // valid one. Never throws; every field is either valid or the default.
  function sanitizeInputs(raw) {
    if (!raw || typeof raw !== "object") {
      return { ...DEFAULTS };
    }
    return {
      soloTime: sanitizeNumber(
        raw.soloTime,
        RANGES.soloTime,
        DEFAULTS.soloTime,
      ),
      unit: sanitizeUnit(raw.unit),
      parallel: sanitizeNumber(
        raw.parallel,
        RANGES.parallel,
        DEFAULTS.parallel,
      ),
      team: Math.round(sanitizeNumber(raw.team, RANGES.team, DEFAULTS.team)),
      prod: sanitizeNumber(raw.prod, RANGES.prod, DEFAULTS.prod),
      sync: sanitizeNumber(raw.sync, RANGES.sync, DEFAULTS.sync),
      pmLeadTime: sanitizeNumber(
        raw.pmLeadTime,
        RANGES.pmLeadTime,
        DEFAULTS.pmLeadTime,
      ),
      teamLeadTime: sanitizeNumber(
        raw.teamLeadTime,
        RANGES.teamLeadTime,
        DEFAULTS.teamLeadTime,
      ),
      pmLeadTimeKnown:
        raw.pmLeadTimeKnown === undefined
          ? DEFAULTS.pmLeadTimeKnown
          : raw.pmLeadTimeKnown === true,
      teamLeadTimeKnown:
        raw.teamLeadTimeKnown === undefined
          ? DEFAULTS.teamLeadTimeKnown
          : raw.teamLeadTimeKnown === true,
      arrivalRate: sanitizeNumber(
        raw.arrivalRate,
        RANGES.arrivalRate,
        DEFAULTS.arrivalRate,
      ),
      pmCapacity: sanitizeNumber(
        raw.pmCapacity,
        RANGES.pmCapacity,
        DEFAULTS.pmCapacity,
      ),
      qaDefectPct: sanitizeNumber(
        raw.qaDefectPct,
        RANGES.qaDefectPct,
        DEFAULTS.qaDefectPct,
      ),
      teamClarifyPct: sanitizeNumber(
        raw.teamClarifyPct,
        RANGES.teamClarifyPct,
        DEFAULTS.teamClarifyPct,
      ),
      releaseReturnPct: sanitizeNumber(
        raw.releaseReturnPct,
        RANGES.releaseReturnPct,
        DEFAULTS.releaseReturnPct,
      ),
      qaCapacity: sanitizeNumber(
        raw.qaCapacity,
        RANGES.qaCapacity,
        DEFAULTS.qaCapacity,
      ),
      releaseCadence: sanitizeNumber(
        raw.releaseCadence,
        RANGES.releaseCadence,
        DEFAULTS.releaseCadence,
      ),
      memberLoadPct: sanitizeNumber(
        raw.memberLoadPct,
        RANGES.memberLoadPct,
        DEFAULTS.memberLoadPct,
      ),
      horizonUnits: sanitizeNumber(
        raw.horizonUnits,
        RANGES.horizonUnits,
        DEFAULTS.horizonUnits,
      ),
      aiBoost: sanitizeNumber(raw.aiBoost, RANGES.aiBoost, DEFAULTS.aiBoost),
      qaAiBoost: sanitizeNumber(
        raw.qaAiBoost,
        RANGES.qaAiBoost,
        DEFAULTS.qaAiBoost,
      ),
      pmAiBoost: sanitizeNumber(
        raw.pmAiBoost,
        RANGES.pmAiBoost,
        DEFAULTS.pmAiBoost,
      ),
      teamingPct: sanitizeNumber(
        raw.teamingPct,
        RANGES.teamingPct,
        DEFAULTS.teamingPct,
      ),
      wholeStream: raw.wholeStream === true,
    };
  }

  // Boundary: read from localStorage and sanitize.
  function loadInputs() {
    let stored;
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch {
      stored = null;
    }
    return sanitizeInputs(stored);
  }

  // Boundary: write to localStorage, ignoring failures.
  function saveInputs(inputs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(inputs));
    } catch {
      // Ignore storage failures (e.g. private mode / quota exceeded).
    }
  }

  Object.assign(TC, {
    STORAGE_KEY,
    DEFAULTS,
    RANGES,
    sanitizeInputs,
    loadInputs,
    saveInputs,
  });
})();
