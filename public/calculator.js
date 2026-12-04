// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Pure calculation logic for the Amdahl's Law & Team Scalability calculator.
// Kept free of DOM/canvas dependencies so it can be unit-tested with Vitest.

// Keep the original source indentation inside this file-local script scope.
// prettier-ignore
(() => {
  const TC = (globalThis.TeamCalculators ??= {});

  function calcIdealAmdahl(P, N) {
    const safeP = Math.min(1, Math.max(0, P));
    const safeN = Math.max(1, N);
    return 1 / (1 - safeP + safeP / safeN);
  }

  function calcTimeComponents(T1, P, N, prod, sync) {
    const safeT1 = Math.max(0, T1);
    const safeP = Math.min(1, Math.max(0, P));
    const safeN = Math.max(1, N);
    const safeProd = Math.max(0.01, prod);
    const safeSync = Math.max(0, sync);

    const seqTime = safeT1 * (1 - safeP);
    const parTime = safeP === 0 ? 0 : safeT1 * (safeP / (safeN * safeProd));
    const syncTime = safeT1 * safeSync * (safeN - 1);
    const totalTime = seqTime + parTime + syncTime;
    const speedup = totalTime > 0 ? safeT1 / totalTime : 0;
    return { seqTime, parTime, syncTime, totalTime, speedup };
  }

  function formatDuration(val, unit) {
    const safeVal = Number.isFinite(val) ? Math.max(0, val) : 0;
    const rounded = safeVal >= 100 ? safeVal.toFixed(0) : safeVal.toFixed(1);
    const label = Number.parseFloat(rounded) === 1 ? unit.slice(0, -1) : unit;
    return `${rounded} ${label}`;
  }

  function findOptimalTeam(T1, P, prod, sync, maxN = 1000) {
    const upperN = Math.max(1, Math.floor(maxN));
    let bestN = 1;
    let bestRes = calcTimeComponents(T1, P, 1, prod, sync);
    for (let i = 2; i <= upperN; i++) {
      const res = calcTimeComponents(T1, P, i, prod, sync);
      if (res.totalTime < bestRes.totalTime - 1e-9) {
        bestRes = res;
        bestN = i;
      }
    }
    return { bestN, bestRes };
  }

  // Flow efficiency: fraction of elapsed time that is actual value-added work
  // (the solo baseline T1) vs. the total elapsed time (including waiting,
  // rework, and coordination). 100% = no waste. Capped at 100% because
  // value-added time can never exceed elapsed time (a productivity boost that
  // finishes faster than the solo baseline is still 100% value-added).
  function flowEfficiency(T1, totalTime) {
    if (totalTime <= 0) return 0;
    return Math.min(100, (T1 / totalTime) * 100);
  }

  // A measured lead time is an observation of the whole delivery system, not
  // another delay to add to the Amdahl service time. Use the longer of the
  // measured and modeled elapsed times so an unrealistically short measurement
  // cannot make the team's active work exceed the calendar time available.
  function effectiveLeadTime(measuredLeadTime, modeledTime) {
    if (!Number.isFinite(measuredLeadTime) || measuredLeadTime <= 0) {
      return Math.max(0, modeledTime);
    }
    return Math.max(measuredLeadTime, Math.max(0, modeledTime));
  }

  // The two clocks have different commitment points. PM intake-to-deploy must
  // include the team-start-to-deploy interval whenever both are known.
  function validateLeadTimes(pmLeadTime, teamLeadTime) {
    const pmKnown = Number.isFinite(pmLeadTime) && pmLeadTime > 0;
    const teamKnown = Number.isFinite(teamLeadTime) && teamLeadTime > 0;
    return {
      valid: !pmKnown || !teamKnown || teamLeadTime <= pmLeadTime,
      message:
        "DORA team lead time cannot be longer than PM intake-to-deploy lead time.",
    };
  }

  // Resource efficiency: value-added output per person-time. This is the
  // speedup divided by team size (how much each person contributes).
  function resourceEfficiency(speedup, N) {
    if (N <= 0) return 0;
    return (speedup / N) * 100;
  }

  Object.assign(TC, {
    calcIdealAmdahl,
    calcTimeComponents,
    formatDuration,
    findOptimalTeam,
    flowEfficiency,
    effectiveLeadTime,
    validateLeadTimes,
    resourceEfficiency,
  });
})();
