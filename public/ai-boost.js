// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Calculator A: AI-Boosted Development Team + Configurable QA AI Boost.
// Pure calculation logic, free of DOM/canvas dependencies.

(() => {
  const TC = (globalThis.TeamCalculators ??= {});
  const { calculateQueueingSystem, toFinite } = TC;

  /**
   * AI-boosted dev team feeding a (possibly AI-boosted) QA stage.
   * Defaults reflect an AI-accelerated dev team (1.35x) feeding an unboosted
   * QA stage (1.0x), so you can raise qaAiBoost to see when the QA bottleneck
   * clears.
   */
  function calculateAiBoostedPipeline({
    T1 = 20,
    P = 0.7,
    N = 5,
    prod = 1.0,
    sync = 0.02,
    aiBoost = 1.35,
    qaAiBoost = 1.0,
    pmAiBoost = 1.0,
    aiDefectDriftPct = 3,
    arrivalRate = 0.15,
    pmCapacity = Infinity,
    qaDefectPct = 18,
    teamClarifyPct = 12,
    releaseReturnPct = 5,
    qaCapacity = 0.25,
    releaseCadence = 10,
    memberLoadPct = 85,
    horizonUnits = 20,
    pmLeadTime = null,
    teamLeadTime = null,
  }) {
    const safeTeamAi = toFinite(aiBoost, 1.0, Infinity, 1.0);
    const safeQaAi = toFinite(qaAiBoost, 1.0, Infinity, 1.0);
    const safePmAi = toFinite(pmAiBoost, 1.0, Infinity, 1.0);

    // 1. Team service time compressed by Team AI boost.
    const seqTime = (T1 * (1 - P)) / (1 + 0.15 * (safeTeamAi - 1));
    const parTime = T1 * (P / (N * Math.max(0.01, prod) * safeTeamAi));
    const syncTime = T1 * sync * (N - 1);
    const aiTeamUnitTime = seqTime + parTime + syncTime;

    // 2. QA capacity scaled by QA AI boost.
    const effectiveQaCapacity = Math.max(0.001, qaCapacity) * safeQaAi;

    // PM capacity scaled by PM AI boost (spec refinement, story splitting).
    const effectivePmCapacity =
      Number.isFinite(pmCapacity) && pmCapacity !== Infinity
        ? Math.max(0.001, pmCapacity) * safePmAi
        : Infinity;

    // 3. Defect drift occurs when Team AI outpaces QA AI review/test coverage.
    const netAiGap = Math.max(0, safeTeamAi - safeQaAi);
    const effectiveQaDefectPct = Math.min(
      95,
      qaDefectPct + aiDefectDriftPct * netAiGap,
    );

    // 4. Feed both boosted stages into the coupled queueing & bottleneck model.
    const pipeline = calculateQueueingSystem({
      teamUnitTime: aiTeamUnitTime,
      arrivalRate,
      pmCapacity: effectivePmCapacity,
      qaDefectPct: effectiveQaDefectPct,
      teamClarifyPct,
      releaseReturnPct,
      qaCapacity: effectiveQaCapacity,
      releaseCadence,
      memberLoadPct,
      horizonUnits,
      pmLeadTime,
      teamLeadTime,
    });

    // 5. Measure how much Team AI capacity is still bottlenecked by QA.
    const wastedAiSpeedupPct =
      pipeline.isQaBottleneck && pipeline.qaNetCeiling > 0
        ? Math.max(
            0,
            (1 - pipeline.qaNetCeiling / pipeline.teamNetCeiling) * 100,
          )
        : 0;

    // End-to-end flow efficiency is computed inside calculateQueueingSystem
    // (single-pass processing ÷ loop-amplified processing + queue wait), so it
    // shares the load-scaled service-time basis with the waits.
    return {
      aiTeamUnitTime,
      aiTimeComponents: { seqTime, parTime, syncTime },
      aiDefectDriftPct,
      netAiGap,
      effectiveQaCapacity,
      effectivePmCapacity,
      effectiveQaDefectPct,
      wastedAiSpeedupPct,
      ...pipeline,
    };
  }

  TC.calculateAiBoostedPipeline = calculateAiBoostedPipeline;
})();
