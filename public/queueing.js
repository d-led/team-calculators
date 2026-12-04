// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Queueing-network model for a sequential PM -> Team -> QA -> Release
// pipeline with feedback loops, based on Jackson networks and LeSS queueing
// theory. Pure calculation logic, free of DOM/canvas dependencies.

(() => {
  const TC = (globalThis.TeamCalculators ??= {});

  // Clamp a percentage (0-100) to a probability in [0, 0.99] so the loop
  // amplification never divides by zero. Non-finite input maps to 0.
  function toProbability(pct) {
    if (!Number.isFinite(pct)) return 0;
    return Math.min(0.99, Math.max(0, pct / 100));
  }

  // Coerce a possibly-malformed number to a finite value, clamped to [min, max].
  // Infinity is preserved when it is within [min, max] (e.g. an unbounded stage).
  function toFinite(value, min, max, fallback) {
    if (value === Infinity && max === Infinity) return Infinity;
    const n = Number.isFinite(value) ? value : fallback;
    return Math.min(max, Math.max(min, n));
  }

  // Steady-state M[X]/M/1 queue wait: infinite when overloaded (rho >= 1),
  // otherwise serviceTime * batchFactor * rho/(1-rho), times loop visits.
  function queueWait(utilization, serviceTime, batchFactor, loopMult) {
    if (utilization >= 1) return Infinity;
    return (
      loopMult * serviceTime * batchFactor * (utilization / (1 - utilization))
    );
  }

  // Identify the bottleneck stage from the three utilizations. The bottleneck
  // is always a specific station: the one with the highest utilization. On a
  // near-tie, the upstream stage wins, since in a series network it constrains
  // everything downstream of it.
  function bottleneckStage(teamUtilization, qaUtilization, pmUtilization) {
    const stages = [
      { name: "PM", util: pmUtilization },
      { name: "Team", util: teamUtilization },
      { name: "QA Stage", util: qaUtilization },
    ];
    const max = Math.max(...stages.map((s) => s.util));
    const top = stages.filter((s) => Math.abs(s.util - max) < 0.02);
    return top[0].name;
  }

  // Cascading backlog change: each stage's net change is capped by what the
  // upstream stage can actually pass forward, so overloads are not double
  // counted. Values are signed — positive when a stage's queue grows,
  // negative when it drains. Returns per-stage change and the weighted
  // extra work time (also signed).
  function backlogBuildup({
    effPmArrival,
    safePmCapacity,
    effTeamArrival,
    effTeamCapacity,
    rPM,
    effQaCapacity,
    pmServiceTime,
    effTeamServiceTime,
    qaServiceTime,
  }) {
    // Signed net backlog change per stage per time unit: positive when the
    // stage's queue grows (demand > capacity), negative when it drains
    // (capacity > demand). Upstream throttling (Math.min) still caps each
    // stage's inflow by what the stage above can actually pass forward, so
    // overloads are not double counted. A stage with infinite capacity has no
    // queue to grow or drain, so its change is 0 (not -Infinity).
    const pmExcessUnitsPerTime = Number.isFinite(safePmCapacity)
      ? effPmArrival - safePmCapacity
      : 0;
    const actualPmOutflow = Math.min(effPmArrival, safePmCapacity);
    const teamExcessUnitsPerTime = Number.isFinite(effTeamCapacity)
      ? Math.min(effTeamArrival, actualPmOutflow) - effTeamCapacity
      : 0;
    const actualTeamOutflow = Math.min(effTeamArrival, effTeamCapacity);
    const actualQaInflow = actualTeamOutflow * (1 - rPM);
    const qaExcessUnitsPerTime = Number.isFinite(effQaCapacity)
      ? actualQaInflow - effQaCapacity
      : 0;

    const totalBacklogGrowthPerTime =
      pmExcessUnitsPerTime + teamExcessUnitsPerTime + qaExcessUnitsPerTime;
    const extraWorkTimePerTimeUnit =
      pmExcessUnitsPerTime * pmServiceTime +
      teamExcessUnitsPerTime * effTeamServiceTime +
      qaExcessUnitsPerTime * qaServiceTime;

    return {
      pmExcessUnitsPerTime,
      teamExcessUnitsPerTime,
      qaExcessUnitsPerTime,
      totalBacklogGrowthPerTime,
      extraWorkTimePerTimeUnit,
    };
  }

  // Flow efficiency applies to a representative item that entered delivery
  // and subsequently completed. It is not an average of percentages, and items
  // stuck in an unstable queue are not completed items with infinite lead time.
  // Queue instability is therefore reported separately from completed-item flow.
  function calibrateLeadTime({
    modeledLeadTimePerUnit,
    deliveryTouchTime,
    teamLeadTime,
  }) {
    if (Number.isFinite(teamLeadTime) && teamLeadTime > 0) {
      return {
        measuredLeadTime: teamLeadTime,
        leadTimePerUnit: Math.max(teamLeadTime, deliveryTouchTime),
        flowEfficiencyBasis: "team-measured",
      };
    }
    return {
      measuredLeadTime: null,
      leadTimePerUnit: modeledLeadTimePerUnit,
      flowEfficiencyBasis: "modeled",
    };
  }

  // Steady-state M[X]/M/1 queue waits for all three stages, plus the per-stage
  // share of total wait. Overloaded stages (rho >= 1) yield infinite wait.
  function queueWaits({
    pmUtilization,
    pmServiceTime,
    pmLoopMult,
    teamUtilization,
    effTeamServiceTime,
    loopMultiplier,
    qaUtilization,
    qaServiceTime,
    qaLoopMult,
    batchVariabilityFactor,
  }) {
    const pmQueueWait = queueWait(
      pmUtilization,
      pmServiceTime,
      batchVariabilityFactor,
      pmLoopMult,
    );
    const teamQueueWait = queueWait(
      teamUtilization,
      effTeamServiceTime,
      batchVariabilityFactor,
      loopMultiplier,
    );
    const qaQueueWait = queueWait(
      qaUtilization,
      qaServiceTime,
      batchVariabilityFactor,
      qaLoopMult,
    );
    const totalAvgWaitTime = pmQueueWait + teamQueueWait + qaQueueWait;

    const share = (wait) =>
      totalAvgWaitTime > 0 && Number.isFinite(totalAvgWaitTime)
        ? (wait / totalAvgWaitTime) * 100
        : 0;

    return {
      pmQueueWait,
      teamQueueWait,
      qaQueueWait,
      totalAvgWaitTime,
      pmWaitSharePct: share(pmQueueWait),
      teamWaitSharePct: share(teamQueueWait),
      qaWaitSharePct: share(qaQueueWait),
    };
  }

  /**
   * Calculate queueing-network metrics for the pipeline.
   *
   * @param {Object} params
   * @param {number} params.teamUnitTime      - Projected Team Time for 1 work unit (from the Amdahl card).
   * @param {number} params.arrivalRate       - New work units added to the backlog per time unit (lambda_0).
   * @param {number} params.pmCapacity        - Work units PM can process per time unit (mu_pm; Infinity = no PM bottleneck).
   * @param {number} params.qaDefectPct       - % of QA work returned to Team (0-99).
   * @param {number} params.teamClarifyPct    - % of Team work returned to PM (0-99).
   * @param {number} params.releaseReturnPct  - % of Release work returned to PM (0-99).
   * @param {number} params.qaCapacity        - Work units QA can process per time unit (mu_qa).
   * @param {number} params.releaseCadence    - Release interval in time units (>= 0.1).
   * @param {number} params.memberLoadPct     - Average load/utilization cap of a team member (1-100).
   * @param {number} params.horizonUnits      - Projection window N for backlog buildup.
   * @param {number|null} params.pmLeadTime   - Measured PM intake-to-deploy elapsed time; null/NaN = unknown.
   * @param {number|null} params.teamLeadTime - Measured DORA team-start-to-deploy elapsed time; null/NaN = unknown.
   * @returns {Object} queueing metrics.
   */
  function calculateQueueingSystem({
    teamUnitTime,
    arrivalRate,
    pmCapacity = Infinity,
    qaDefectPct,
    teamClarifyPct,
    releaseReturnPct,
    qaCapacity,
    releaseCadence,
    memberLoadPct,
    horizonUnits = 4,
    pmLeadTime = null,
    teamLeadTime = null,
  }) {
    const safeTeamTime = toFinite(teamUnitTime, 0.001, Infinity, 0.001);
    const safeArrival = toFinite(arrivalRate, 0, Infinity, 0);
    const safeHorizon = toFinite(horizonUnits, 0, Infinity, 0);
    const safePmCapacity = toFinite(pmCapacity, 0.001, Infinity, Infinity);

    const rQA = toProbability(qaDefectPct);
    const rPM = toProbability(teamClarifyPct);
    const rRel = toProbability(releaseReturnPct);
    const load = toFinite(memberLoadPct / 100, 0.05, 1.0, 1.0);

    // 1. Jackson Network Loop Amplification.
    const passThroughProb = (1 - rPM) * (1 - rQA) * (1 - rRel);
    const loopMultiplier = 1 / passThroughProb;
    const qaLoopMult = 1 / ((1 - rQA) * (1 - rRel));
    // PM is the first station: it receives the external demand plus every
    // clarification bounce (rPM * loopMultiplier) and post-release return
    // (rRel / (1 - rRel)), so its inflow is amplified too.
    const pmLoopMult = 1 + rPM * loopMultiplier + rRel / (1 - rRel);

    // Demanded arrival rates (work units per time unit).
    const effPmArrival = safeArrival * pmLoopMult;
    const effTeamArrival = safeArrival * loopMultiplier;
    const effQaArrival = safeArrival * qaLoopMult;

    // 2. Effective capacities & utilizations.
    const effTeamServiceTime = safeTeamTime / load;
    const effTeamCapacity = 1 / effTeamServiceTime;
    const effQaCapacity = toFinite(qaCapacity, 0.001, Infinity, 0.001);
    const qaServiceTime = 1 / effQaCapacity;

    const teamUtilization = effTeamArrival / effTeamCapacity;
    const qaUtilization = effQaArrival / effQaCapacity;
    // PM is the first stage: its inflow is the raw arrival rate (plus release
    // returns), and its capacity is pmCapacity.
    const pmUtilization = effPmArrival / safePmCapacity;
    const systemUnstable =
      teamUtilization >= 1 || qaUtilization >= 1 || pmUtilization >= 1;

    // Net customer-delivered ceilings (max sustainable new arrivals).
    const teamNetCeiling = effTeamCapacity / loopMultiplier;
    const qaNetCeiling = effQaCapacity / qaLoopMult;
    const pmNetCeiling = safePmCapacity / pmLoopMult;
    const systemMaxThroughput = Math.min(
      teamNetCeiling,
      qaNetCeiling,
      pmNetCeiling,
    );
    const actualDeliveredThroughput = Math.min(
      safeArrival,
      systemMaxThroughput,
    );

    // 3. Release cadence & batch size (clamped >= 1 so continuous flow has
    // batch variability factor 1.0, never below single-item M/M/1).
    const releaseBatchSize = Math.max(
      1,
      actualDeliveredThroughput * Math.max(0.1, releaseCadence),
    );
    const batchVariabilityFactor = (1 + releaseBatchSize) / 2;

    // 4. Bottleneck identification.
    const isQaBottleneck = qaUtilization > teamUtilization;
    const bottleneck = bottleneckStage(
      teamUtilization,
      qaUtilization,
      pmUtilization,
    );

    // 5. Non-double-counted backlog buildup (unstable drift). Each stage's
    // excess is capped by what the upstream stage can actually pass forward.
    const pmServiceTime = Number.isFinite(safePmCapacity)
      ? 1 / safePmCapacity
      : 0;
    const buildup = backlogBuildup({
      effPmArrival,
      safePmCapacity,
      effTeamArrival,
      effTeamCapacity,
      rPM,
      effQaCapacity,
      pmServiceTime,
      effTeamServiceTime,
      qaServiceTime,
    });
    const additionalBacklogInHorizon =
      buildup.totalBacklogGrowthPerTime * safeHorizon;

    // 6. Average queue waiting time (steady-state M[X]/M/1 when rho < 1),
    // with a multi-visit penalty and effective service times. When a stage is
    // overloaded (rho >= 1), its queue never drains, so wait time is infinite.
    const waits = queueWaits({
      pmUtilization,
      pmServiceTime,
      pmLoopMult,
      teamUtilization,
      effTeamServiceTime,
      loopMultiplier,
      qaUtilization,
      qaServiceTime,
      qaLoopMult,
      batchVariabilityFactor,
    });

    // Waiting-time change relative to ideal 1-piece flow (no loops, batch=1).
    const idealRhoTeam = Math.min(0.98, safeArrival / effTeamCapacity);
    const idealWaitTime =
      effTeamServiceTime * (idealRhoTeam / (1 - idealRhoTeam));
    const waitTimeIncreasePerUnit = Math.max(
      0,
      waits.totalAvgWaitTime - idealWaitTime,
    );

    // End-to-end flow efficiency: single-pass processing time as a fraction of
    // total lead time (loop-amplified processing + queue wait). Uses the same
    // load-scaled service times as the waits, so numerator and denominator are
    // on a consistent basis, and loop visits are counted as real processing.
    const onePassTime = effTeamServiceTime + pmServiceTime + qaServiceTime;
    const touchTimePerUnit =
      pmLoopMult * pmServiceTime +
      loopMultiplier * effTeamServiceTime +
      qaLoopMult * qaServiceTime;
    const modeledLeadTimePerUnit = touchTimePerUnit + waits.totalAvgWaitTime;
    const deliveryTouchTime =
      loopMultiplier * effTeamServiceTime + qaLoopMult * qaServiceTime;

    // DORA starts at team work, so its measured denominator covers Team + QA,
    // not PM touch time. PM active work still counts in the numerator when the
    // primary metric starts at active PM work. Upstream intake is excluded.
    const { measuredLeadTime, leadTimePerUnit, flowEfficiencyBasis } =
      calibrateLeadTime({
        modeledLeadTimePerUnit,
        deliveryTouchTime,
        teamLeadTime,
      });
    // With no completed-item measurement and no finite steady-state queue, the
    // only honest completed-item estimate is active processing time. Infinite
    // steady-state wait remains a separate system property, not a completed
    // item's lead time. A measured completed-item lead time takes precedence.
    const completedItemLeadTime = Number.isFinite(leadTimePerUnit)
      ? leadTimePerUnit
      : touchTimePerUnit;
    const flowEfficiencyPct =
      completedItemLeadTime > 0
        ? Math.min(100, (onePassTime / completedItemLeadTime) * 100)
        : 0;

    return {
      // Named intermediates are returned for the worked-out article as well as
      // for tests. They are the actual values used above, not a second model.
      passThroughProb,
      returnRates: { qa: rQA, pm: rPM, release: rRel },
      memberAvailability: load,
      arrivalRate: safeArrival,
      horizonUnits: safeHorizon,
      releaseCadence: Math.max(0.1, releaseCadence),
      pmCapacity: safePmCapacity,
      qaCapacity: effQaCapacity,
      pmServiceTime,
      qaServiceTime,
      pmUtilization,
      teamUtilization,
      qaUtilization,
      idealRhoTeam,
      idealWaitTime,
      onePassTime,
      touchTimePerUnit,
      deliveryTouchTime,
      pmLoopMult,
      loopMultiplier,
      qaLoopMult,
      effPmArrival,
      effTeamArrival,
      effQaArrival,
      releaseBatchSize,
      batchVariabilityFactor,
      pmUtilizationPct: pmUtilization * 100,
      teamUtilizationPct: teamUtilization * 100,
      qaUtilizationPct: qaUtilization * 100,
      systemUnstable,
      pmNetCeiling,
      teamNetCeiling,
      qaNetCeiling,
      systemMaxThroughput,
      actualDeliveredThroughput,
      bottleneckStage: bottleneck,
      isQaBottleneck,
      pmExcessUnitsPerTime: buildup.pmExcessUnitsPerTime,
      teamExcessUnitsPerTime: buildup.teamExcessUnitsPerTime,
      qaExcessUnitsPerTime: buildup.qaExcessUnitsPerTime,
      totalBacklogGrowthPerTime: buildup.totalBacklogGrowthPerTime,
      extraWorkTimePerTimeUnit: buildup.extraWorkTimePerTimeUnit,
      additionalBacklogInHorizon,
      pmQueueWait: waits.pmQueueWait,
      teamQueueWait: waits.teamQueueWait,
      qaQueueWait: waits.qaQueueWait,
      teamServiceTime: effTeamServiceTime,
      teamTouchTime: loopMultiplier * effTeamServiceTime,
      totalAvgWaitTime: waits.totalAvgWaitTime,
      pmWaitSharePct: waits.pmWaitSharePct,
      teamWaitSharePct: waits.teamWaitSharePct,
      qaWaitSharePct: waits.qaWaitSharePct,
      waitTimeIncreasePerUnit,
      modeledLeadTimePerUnit,
      measuredLeadTime,
      leadTimePerUnit,
      completedItemLeadTime,
      flowEfficiencyPct,
      flowEfficiencyBasis,
    };
  }

  /**
   * Generate normalized LeSS CT/ST curves and flow-adjusted throughput across
   * 0%–98% utilization, for the utilization-vs-waiting-time graphs.
   *
   * @param {Object} params
   * @param {number} params.teamUnitTime      - Team service time for 1 work unit.
   * @param {number} params.arrivalRate       - New work units per time unit.
   * @param {number} params.qaDefectPct       - % returned from QA to Team.
   * @param {number} params.teamClarifyPct    - % returned from Team to PM.
   * @param {number} params.releaseReturnPct  - % returned from Release to PM.
   * @param {number} params.releaseCadence    - Release interval in time units.
   * @param {number} params.delayDecayWeight  - Sensitivity of throughput to queue delay.
   * @returns {Object} curve data.
   */
  function generateLeSSQueueingCurves({
    teamUnitTime,
    arrivalRate,
    qaDefectPct,
    teamClarifyPct,
    releaseReturnPct,
    releaseCadence,
    delayDecayWeight = 0.15,
  }) {
    const rQA = toProbability(qaDefectPct);
    const rPM = toProbability(teamClarifyPct);
    const rRel = toProbability(releaseReturnPct);

    // Loop amplification factor (baseline multiplier even at 0% congestion).
    const loopMultiplier = 1 / ((1 - rPM) * (1 - rQA) * (1 - rRel));

    // Batch variability factor from release cadence (M[X]/M/1).
    const batchSize = Math.max(1, arrivalRate * Math.max(0.1, releaseCadence));
    const batchFactor = (1 + batchSize) / 2;

    const points = [];
    let peakThroughput = 0;
    let optimalUtilizationPct = 0;

    for (let uPct = 0; uPct <= 98; uPct += 1) {
      const u = uPct / 100;

      // LeSS "myth" curve: stays ~1 until ~90%, then spikes abruptly.
      const mythRatio =
        u < 0.9
          ? 1.0 + 0.12 * Math.pow(u / 0.9, 3)
          : 1.12 + 18.88 * Math.pow((u - 0.9) / 0.06, 2.5);

      // Classic M/M/1 single-item flow.
      const mm1Ratio = 1.0 + u / (1.0 - u);

      // Normalized system CT/ST ratio.
      const normalizedRatio =
        loopMultiplier * (1.0 + batchFactor * (u / (1.0 - u)));

      const actualCycleTime = teamUnitTime * normalizedRatio;

      const rawThroughput = uPct;
      const netThroughput =
        uPct / (1.0 + delayDecayWeight * (normalizedRatio - 1.0));

      if (netThroughput > peakThroughput) {
        peakThroughput = netThroughput;
        optimalUtilizationPct = uPct;
      }

      points.push({
        utilizationPct: uPct,
        mythRatio,
        mm1Ratio,
        normalizedRatio,
        actualCycleTime,
        rawThroughput,
        netThroughput,
      });
    }

    points.forEach((pt) => {
      pt.netThroughputNorm =
        peakThroughput > 0 ? (pt.netThroughput / peakThroughput) * 100 : 0;
    });

    return {
      loopMultiplier,
      batchSize,
      batchFactor,
      optimalUtilizationPct,
      points,
    };
  }

  Object.assign(TC, {
    toFinite,
    calculateQueueingSystem,
    generateLeSSQueueingCurves,
  });
})();
