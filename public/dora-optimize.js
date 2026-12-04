// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// DORA + DevEx optimization: computes an elite-practice alternative while
// keeping Team Size (N), Solo Effort (T1), and external PM arrival rate
// (lambda_0) immutable. Pure calculation logic, free of DOM dependencies.

(() => {
  const TC = (globalThis.TeamCalculators ??= {});
  const { calculateQueueingSystem } = TC;

  /**
   * Compute an elite DORA + DevEx optimization alternative.
   *
   * Immutable (locked): T1, N, arrivalRate, horizonUnits.
   * Optimized levers: parallelPct, prodPct, syncPct, qaDefectPct,
   * teamClarifyPct, releaseReturnPct, pmCapacity, qaCapacity, releaseCadence,
   * memberLoadPct.
   */
  function optimizeForDoraDevX(currentInputs) {
    const {
      T1,
      P,
      N,
      prod,
      sync,
      arrivalRate,
      pmCapacity = Infinity,
      qaDefectPct,
      teamClarifyPct,
      releaseReturnPct,
      qaCapacity,
      releaseCadence,
      memberLoadPct,
      horizonUnits,
    } = currentInputs;

    // 1. DORA Deployment Frequency: continuous delivery (cadence -> 1).
    const optReleaseCadence = Math.min(releaseCadence, 1);

    // 2. DORA Change Failure Rate & automated quality gates: target elite
    // floors (3% change failure, 1.5% rollback), never worsening current.
    const optQaDefectPct = Math.min(qaDefectPct, 3);
    const optReleaseReturnPct = Math.min(releaseReturnPct, 1.5);

    // 3. DevEx flow & cognitive load improvements: target elite ceilings
    // (90% parallelizable, 125% productivity, 3% clarification), never
    // worsening current.
    const optParallelPct = Math.max(Math.round(P * 100), 90);
    const optProdPct = Math.max(Math.round(prod * 100), 125);
    const optTeamClarifyPct = Math.min(teamClarifyPct, 3);

    const optP = optParallelPct / 100;
    const optProd = optProdPct / 100;

    // Solve for the exact meeting/sync overhead that makes the fixed Team
    // Size (N) the Amdahl peak: dT/dN = 0 => sync = P / (N^2 * prod).
    // Snap to 0.5% slider increments, never increasing sync above current.
    let optSyncPct;
    if (N <= 1) {
      optSyncPct = Number((sync * 100).toFixed(1));
    } else {
      const exactPeakSyncPct = (optP / (N * N * optProd)) * 100;
      const snappedPeakSyncPct = Math.max(
        0.5,
        Math.round(exactPeakSyncPct * 2) / 2,
      );
      optSyncPct = Math.min(
        Number((sync * 100).toFixed(1)),
        snappedPeakSyncPct,
      );
    }
    const optSync = optSyncPct / 100;

    // Recompute Amdahl team service time with DevEx improvements (fixed N, T1).
    const optTeamUnitTime =
      T1 * (1 - optP + optP / (N * optProd) + optSync * (N - 1));

    // 4. Automated QA capacity: at least 2x current OR 1.4x loop-amplified
    // demand (eliminates QA bottleneck).
    const rQA = optQaDefectPct / 100;
    const rPM = optTeamClarifyPct / 100;
    const rRel = optReleaseReturnPct / 100;
    const optLoopMult = 1 / ((1 - rPM) * (1 - rQA) * (1 - rRel));
    const neededQaRate = arrivalRate / ((1 - rQA) * (1 - rRel));
    // Target 1.4x loop-amplified demand, never reducing below current capacity.
    // This is idempotent: once capacity meets demand, repeated presses converge.
    const optQaCapacity = Math.max(
      qaCapacity,
      Number((neededQaRate * 1.4).toFixed(2)),
    );

    // PM must also keep up with new demand plus clarification and release
    // returns. Give the stage 40% headroom, matching the QA optimization, so
    // optimizing delivery cannot leave an overloaded upstream PM queue.
    const optPmLoopMult = 1 + rPM * optLoopMult + rRel / (1 - rRel);
    const neededPmRate = arrivalRate * optPmLoopMult;
    const optPmCapacity = Number.isFinite(pmCapacity)
      ? Math.max(pmCapacity, Number((neededPmRate * 1.4).toFixed(2)))
      : Infinity;

    // 5. DevEx sustainable slack: target ~78% load, raised only if needed.
    const minRequiredLoadPct = Math.ceil(
      arrivalRate * optLoopMult * optTeamUnitTime * 100 * 1.2,
    );
    const optMemberLoadPct = Math.min(85, Math.max(78, minRequiredLoadPct));

    // Baseline vs. optimized queueing simulation.
    const baselineTeamUnitTime = T1 * (1 - P + P / (N * prod) + sync * (N - 1));
    const before = calculateQueueingSystem({
      teamUnitTime: baselineTeamUnitTime,
      arrivalRate,
      pmCapacity,
      qaDefectPct,
      teamClarifyPct,
      releaseReturnPct,
      qaCapacity,
      releaseCadence,
      memberLoadPct,
      horizonUnits,
    });

    const after = calculateQueueingSystem({
      teamUnitTime: optTeamUnitTime,
      arrivalRate,
      pmCapacity: optPmCapacity,
      qaDefectPct: optQaDefectPct,
      teamClarifyPct: optTeamClarifyPct,
      releaseReturnPct: optReleaseReturnPct,
      qaCapacity: optQaCapacity,
      releaseCadence: optReleaseCadence,
      memberLoadPct: optMemberLoadPct,
      horizonUnits,
    });

    return {
      recommendedParams: {
        T1,
        N,
        arrivalRate,
        horizonUnits,
        parallelPct: optParallelPct,
        prodPct: optProdPct,
        syncPct: optSyncPct,
        qaDefectPct: optQaDefectPct,
        teamClarifyPct: optTeamClarifyPct,
        releaseReturnPct: optReleaseReturnPct,
        pmCapacity: optPmCapacity,
        qaCapacity: optQaCapacity,
        releaseCadence: optReleaseCadence,
        memberLoadPct: optMemberLoadPct,
      },
      before: { teamUnitTime: baselineTeamUnitTime, ...before },
      after: { teamUnitTime: optTeamUnitTime, ...after },
      deltas: {
        waitTimeReductionPct:
          before.totalAvgWaitTime > 0
            ? ((before.totalAvgWaitTime - after.totalAvgWaitTime) /
                before.totalAvgWaitTime) *
              100
            : 0,
        leadTimeBefore: before.completedItemLeadTime,
        leadTimeAfter: after.completedItemLeadTime,
        backlogSavedInHorizon: Math.max(
          0,
          before.additionalBacklogInHorizon - after.additionalBacklogInHorizon,
        ),
      },
    };
  }

  TC.optimizeForDoraDevX = optimizeForDoraDevX;
})();
