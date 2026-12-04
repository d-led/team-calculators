// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Calculator B: Teaming / Mob Programming Mode (Dev-Only or Whole-Stream
// PM+Team+QA). Pure calculation logic, free of DOM/canvas dependencies.

(() => {
  const TC = (globalThis.TeamCalculators ??= {});
  const { calculateQueueingSystem } = TC;

  /**
   * Teaming / mob programming pipeline. Industry defaults: teamingPct = 80%,
   * sync = 2%.
   */
  function calculateTeamingPipeline({
    T1 = 20,
    P = 0.7,
    N = 5,
    prod = 1.0,
    sync = 0.03,
    teamingPct = 80,
    wholeStreamTeaming = false,
    aiBoost = 1.0,
    qaAiBoost = 1.0,
    aiDefectDriftPct = 3,
    arrivalRate = 0.15,
    pmCapacity = Infinity,
    baseQaDefectPct = 18,
    baseTeamClarifyPct = 15,
    baseReleaseReturnPct = 6,
    qaCapacity = 0.25,
    releaseCadence = 5,
    memberLoadPct = 85,
    horizonUnits = 20,
    pmLeadTime = null,
    teamLeadTime = null,
  }) {
    const m = Math.min(1, Math.max(0, teamingPct / 100));
    const safeAi = Math.max(1.0, aiBoost);
    const safeQaAi = Math.max(1.0, qaAiBoost);

    // 1. Teaming cuts async meeting/merge overhead quadratically. In
    // whole-stream teaming everyone sits in the same room, so sync is zero.
    const effectiveSync = wholeStreamTeaming ? 0 : sync * Math.pow(1 - m, 2);

    // 2. Sub-linear ensemble scaling: N people mobbing achieve ~N^0.72
    // effective throughput, blended with the siloed fraction (1 - m).
    const mobEffectiveWorkers = Math.pow(N, 0.72);
    const blendedWorkers =
      (1 - m) * (N * prod) + m * (mobEffectiveWorkers * prod);

    // AI boost compresses the team's service time (same as ai-boost.js).
    const seqTime = (T1 * (1 - P)) / (1 + 0.15 * (safeAi - 1));
    const parTime = T1 * (P / (Math.max(0.01, blendedWorkers) * safeAi));
    const syncTime = T1 * effectiveSync * (N - 1);
    const devUnitTime = seqTime + parTime + syncTime;

    // 3. Live continuous review slashes defect & clarification loops. AI drift
    // (team AI outpacing QA AI) raises the base defect rate first.
    const netAiGap = Math.max(0, safeAi - safeQaAi);
    const driftedQaDefectPct = Math.min(
      95,
      baseQaDefectPct + aiDefectDriftPct * netAiGap,
    );
    const effectiveQaDefectPct = driftedQaDefectPct * (1 - 0.65 * m);
    const effectiveClarifyPct =
      baseTeamClarifyPct * (1 - (wholeStreamTeaming ? 0.85 : 0.5) * m);
    const effectiveReleaseReturnPct = baseReleaseReturnPct * (1 - 0.5 * m);

    // QA capacity scaled by QA AI boost.
    const effectiveQaCapacity = Math.max(0.001, qaCapacity) * safeQaAi;

    if (!wholeStreamTeaming) {
      // Mode B1: Dev-only teaming (QA remains a separate downstream stage).
      const pipeline = calculateQueueingSystem({
        teamUnitTime: devUnitTime,
        arrivalRate,
        pmCapacity,
        qaDefectPct: effectiveQaDefectPct,
        teamClarifyPct: effectiveClarifyPct,
        releaseReturnPct: effectiveReleaseReturnPct,
        qaCapacity: effectiveQaCapacity,
        releaseCadence,
        memberLoadPct,
        horizonUnits,
        pmLeadTime,
        teamLeadTime,
      });

      return {
        mode: "Dev-Only Teaming",
        participation: m,
        mobEffectiveWorkers,
        blendedWorkers,
        timeComponents: { seqTime, parTime, syncTime },
        driftedQaDefectPct,
        effectiveReleaseReturnPct,
        effectiveQaCapacity,
        effectiveSyncPct: effectiveSync * 100,
        effectiveQaDefectPct,
        effectiveClarifyPct,
        unitTime: devUnitTime,
        ...pipeline,
      };
    }

    // Mode B2: Complete Whole-Stream Teaming (PM + Team + QA work as one unit).
    // Everyone sits in the same mob, so QA happens live and concurrently with
    // development — there is no separate QA phase to add on top. Handoff queues
    // and return loops vanish entirely.
    const unifiedSquadUnitTime = devUnitTime;

    const unifiedPipeline = calculateQueueingSystem({
      teamUnitTime: unifiedSquadUnitTime,
      arrivalRate,
      pmCapacity,
      qaDefectPct: 0,
      teamClarifyPct: 0,
      releaseReturnPct: 0,
      qaCapacity: Infinity,
      releaseCadence,
      memberLoadPct,
      horizonUnits,
      pmLeadTime,
      teamLeadTime,
    });

    return {
      mode: "Whole-Stream Teaming (PM + Team + QA)",
      participation: m,
      mobEffectiveWorkers,
      blendedWorkers,
      timeComponents: { seqTime, parTime, syncTime },
      driftedQaDefectPct,
      effectiveReleaseReturnPct: 0,
      effectiveQaCapacity: Infinity,
      effectiveSyncPct: effectiveSync * 100,
      effectiveQaDefectPct: 0,
      effectiveClarifyPct: 0,
      unitTime: unifiedSquadUnitTime,
      ...unifiedPipeline,
    };
  }

  TC.calculateTeamingPipeline = calculateTeamingPipeline;
})();
