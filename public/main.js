// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

(() => {
  const {
    calcIdealAmdahl,
    calcTimeComponents,
    formatDuration,
    findOptimalTeam,
    flowEfficiency,
    effectiveLeadTime,
    validateLeadTimes,
    resourceEfficiency,
    calculateQueueingSystem,
    generateLeSSQueueingCurves,
    optimizeForDoraDevX,
    calculateAiBoostedPipeline,
    calculateTeamingPipeline,
    DEFAULTS,
    loadInputs,
    saveInputs,
    decodeSharedInputs,
    sharedConfigHash,
    computeChangedSliders,
    showGhostMarkers,
    clearGhostMarkers,
    mountWorksheet,
  } = globalThis.TeamCalculators;

  const articleMode =
    new URLSearchParams(location.search).get("article") === "1";
  const interactiveApp = document.getElementById("interactiveApp");
  const workedArticle = document.getElementById("workedArticle");
  const articleLink = document.getElementById("articleLink");

  if (articleMode) {
    document.body.classList.add("article-mode");
    interactiveApp.hidden = true;
    interactiveApp.inert = true;
    workedArticle.removeAttribute("aria-hidden");
    document.title = "Worked-out team scalability calculations";
  }

  // Show "before → after" value deltas next to each changed slider's label.
  // Cleared automatically by update() on the next render.
  function showGhostValueDeltas(before, after) {
    for (const { key, valId, format } of DORA_TRACKED_SLIDERS) {
      if (before[key] === after[key]) continue;
      const el = document.getElementById(valId);
      if (!el) continue;
      el.innerHTML = `<span class="ghost-delta">${format(before[key])} → </span>${format(after[key])}`;
    }
  }

  const soloTimeInput = document.getElementById("soloTimeInput");
  const soloTimeSlider = document.getElementById("soloTimeSlider");
  const unitSelect = document.getElementById("unitSelect");
  const parallelSlider = document.getElementById("parallelSlider");
  const teamInput = document.getElementById("teamInput");
  const teamSlider = document.getElementById("teamSlider");
  const prodSlider = document.getElementById("prodSlider");
  const syncSlider = document.getElementById("syncSlider");
  const pmLeadTimeInput = document.getElementById("pmLeadTimeInput");
  const pmLeadTimeSlider = document.getElementById("pmLeadTimeSlider");
  const teamLeadTimeInput = document.getElementById("teamLeadTimeInput");
  const teamLeadTimeSlider = document.getElementById("teamLeadTimeSlider");
  const pmLeadTimeUnknown = document.getElementById("pmLeadTimeUnknown");
  const teamLeadTimeUnknown = document.getElementById("teamLeadTimeUnknown");
  const unknownLeadTimesBtn = document.getElementById("unknownLeadTimesBtn");
  const leadTimeDetails = document.getElementById("leadTimeDetails");
  const leadTimeSummary = document.getElementById("leadTimeSummary");
  const leadTimeWarning = document.getElementById("leadTimeWarning");

  const soloTimeVal = document.getElementById("soloTimeVal");
  const parallelVal = document.getElementById("parallelVal");
  const seqVal = document.getElementById("seqVal");
  const teamVal = document.getElementById("teamVal");
  const prodVal = document.getElementById("prodVal");
  const syncVal = document.getElementById("syncVal");

  const teamTimeOut = document.getElementById("teamTimeOut");
  const timeSavedOut = document.getElementById("timeSavedOut");
  const speedupOut = document.getElementById("speedupOut");
  const idealCompare = document.getElementById("idealCompare");
  const optTeamOut = document.getElementById("optTeamOut");
  const optSpeedupOut = document.getElementById("optSpeedupOut");
  const effOut = document.getElementById("effOut");
  const flowEffOut = document.getElementById("flowEffOut");
  const flowEffLabel = document.getElementById("flowEffLabel");
  const flowEffSub = document.getElementById("flowEffSub");
  const flowEffIdeal = document.getElementById("flowEffIdeal");
  const measurementHint = document.getElementById("measurementHint");
  const openMeasurementsBtn = document.getElementById("openMeasurementsBtn");
  const wasteOut = document.getElementById("wasteOut");
  const pmLeadTimeVal = document.getElementById("pmLeadTimeVal");
  const teamLeadTimeVal = document.getElementById("teamLeadTimeVal");
  const pmLeadTimeUnit = document.getElementById("pmLeadTimeUnit");
  const teamLeadTimeUnit = document.getElementById("teamLeadTimeUnit");

  const totalPctOut = document.getElementById("totalPctOut");
  const segSeq = document.getElementById("segSeq");
  const segPar = document.getElementById("segPar");
  const segSync = document.getElementById("segSync");
  const seqTimeOut = document.getElementById("seqTimeOut");
  const parTimeOut = document.getElementById("parTimeOut");
  const syncTimeOut = document.getElementById("syncTimeOut");

  const canvas = document.getElementById("chart");
  const ctx = canvas.getContext("2d");

  const resetBtn = document.getElementById("resetBtn");
  const optimizeBtn = document.getElementById("optimizeBtn");
  const revertBtn = document.getElementById("revertBtn");
  const shareBtn = document.getElementById("shareBtn");
  const shareStatus = document.getElementById("shareStatus");
  const copyLinkBtn = document.getElementById("copyLinkBtn");

  // AI-boosted team inputs/outputs.
  const aiBoostSlider = document.getElementById("aiBoostSlider");
  const qaAiBoostSlider = document.getElementById("qaAiBoostSlider");
  const pmAiBoostSlider = document.getElementById("pmAiBoostSlider");
  const aiBoostVal = document.getElementById("aiBoostVal");
  const qaAiBoostVal = document.getElementById("qaAiBoostVal");
  const pmAiBoostVal = document.getElementById("pmAiBoostVal");
  const aiTeamTimeOut = document.getElementById("aiTeamTimeOut");
  const aiBottleneckOut = document.getElementById("aiBottleneckOut");
  const aiWastedOut = document.getElementById("aiWastedOut");
  const aiSpeedupOut = document.getElementById("aiSpeedupOut");
  const aiLoopMultOut = document.getElementById("aiLoopMultOut");
  const aiWaitOut = document.getElementById("aiWaitOut");
  const aiBusyOut = document.getElementById("aiBusyOut");
  const aiBusySub = document.getElementById("aiBusySub");
  const aiFlowEffOut = document.getElementById("aiFlowEffOut");
  const aiFlowEffLabel = document.getElementById("aiFlowEffLabel");
  const aiFlowEffSub = document.getElementById("aiFlowEffSub");

  // Teaming inputs/outputs.
  const teamingSlider = document.getElementById("teamingSlider");
  const wholeStreamToggle = document.getElementById("wholeStreamToggle");
  const teamingVal = document.getElementById("teamingVal");
  const wholeStreamVal = document.getElementById("wholeStreamVal");
  const teamingModeOut = document.getElementById("teamingModeOut");
  const teamingSyncOut = document.getElementById("teamingSyncOut");
  const teamingDefectOut = document.getElementById("teamingDefectOut");
  const teamingUnitTimeOut = document.getElementById("teamingUnitTimeOut");
  const teamingSpeedupOut = document.getElementById("teamingSpeedupOut");
  const teamingLoopMultOut = document.getElementById("teamingLoopMultOut");
  const teamingWaitOut = document.getElementById("teamingWaitOut");
  const teamingWaitSub = document.getElementById("teamingWaitSub");
  const teamingFlowEffOut = document.getElementById("teamingFlowEffOut");
  const teamingFlowEffLabel = document.getElementById("teamingFlowEffLabel");
  const teamingFlowEffSub = document.getElementById("teamingFlowEffSub");
  const teamingExplanation = document.getElementById("teamingExplanation");

  // Temporarily stores the user's inputs before applying DORA/DevEx
  // optimization, so "Back to your inputs" can restore them.
  let preOptimizationInputs = null;

  // Sliders that DORA optimization can change, mapped to their input keys.
  const DORA_TRACKED_SLIDERS = [
    {
      sliderId: "parallelSlider",
      key: "parallel",
      valId: "parallelVal",
      format: (v) => `${Math.round(v)}%`,
    },
    {
      sliderId: "prodSlider",
      key: "prod",
      valId: "prodVal",
      format: (v) => `${Math.round(v)}%`,
    },
    {
      sliderId: "syncSlider",
      key: "sync",
      valId: "syncVal",
      format: (v) => `${v.toFixed(1)}%`,
    },
    {
      sliderId: "qaDefectSlider",
      key: "qaDefectPct",
      valId: "qaDefectVal",
      format: (v) => `${v}%`,
    },
    {
      sliderId: "teamClarifySlider",
      key: "teamClarifyPct",
      valId: "teamClarifyVal",
      format: (v) => `${v}%`,
    },
    {
      sliderId: "releaseReturnSlider",
      key: "releaseReturnPct",
      valId: "releaseReturnVal",
      format: (v) => `${v}%`,
    },
    {
      sliderId: "pmCapacitySlider",
      key: "pmCapacity",
      valId: "pmCapacityVal",
      format: (v) => `${v}`,
    },
    {
      sliderId: "qaCapacitySlider",
      key: "qaCapacity",
      valId: "qaCapacityVal",
      format: (v) => `${v}`,
    },
    {
      sliderId: "releaseCadenceSlider",
      key: "releaseCadence",
      valId: "releaseCadenceVal",
      format: (v) => `${v}`,
    },
    {
      sliderId: "memberLoadSlider",
      key: "memberLoadPct",
      valId: "memberLoadVal",
      format: (v) => `${v}%`,
    },
  ];

  // Queueing-network inputs.
  const arrivalRateInput = document.getElementById("arrivalRateInput");
  const pmCapacityInput = document.getElementById("pmCapacityInput");
  const qaDefectSlider = document.getElementById("qaDefectSlider");
  const teamClarifySlider = document.getElementById("teamClarifySlider");
  const releaseReturnSlider = document.getElementById("releaseReturnSlider");
  const qaCapacityInput = document.getElementById("qaCapacityInput");
  const releaseCadenceInput = document.getElementById("releaseCadenceInput");
  const memberLoadSlider = document.getElementById("memberLoadSlider");
  const horizonInput = document.getElementById("horizonInput");

  const arrivalRateSlider = document.getElementById("arrivalRateSlider");
  const pmCapacitySlider = document.getElementById("pmCapacitySlider");
  const qaCapacitySlider = document.getElementById("qaCapacitySlider");
  const releaseCadenceSlider = document.getElementById("releaseCadenceSlider");

  const arrivalRateVal = document.getElementById("arrivalRateVal");
  const pmCapacityVal = document.getElementById("pmCapacityVal");
  const pmCapacityUnit = document.getElementById("pmCapacityUnit");
  const pmCapacityUnitDesc = document.getElementById("pmCapacityUnitDesc");
  const arrivalRateUnit2 = document.getElementById("arrivalRateUnit2");
  const arrivalRateUnitDesc = document.getElementById("arrivalRateUnitDesc");
  const qaCapacityUnit = document.getElementById("qaCapacityUnit");
  const qaCapacityUnitDesc = document.getElementById("qaCapacityUnitDesc");
  const releaseCadenceUnit = document.getElementById("releaseCadenceUnit");
  const releaseCadenceUnitDesc = document.getElementById(
    "releaseCadenceUnitDesc",
  );
  const horizonUnit = document.getElementById("horizonUnit");
  const horizonUnitDesc = document.getElementById("horizonUnitDesc");
  const backlogGrowthUnit = document.getElementById("backlogGrowthUnit");
  const backlogHorizonUnit = document.getElementById("backlogHorizonUnit");
  const qaDefectVal = document.getElementById("qaDefectVal");
  const teamClarifyVal = document.getElementById("teamClarifyVal");
  const releaseReturnVal = document.getElementById("releaseReturnVal");
  const qaCapacityVal = document.getElementById("qaCapacityVal");
  const releaseCadenceVal = document.getElementById("releaseCadenceVal");
  const memberLoadVal = document.getElementById("memberLoadVal");
  const horizonVal = document.getElementById("horizonVal");

  const loopMultOut = document.getElementById("loopMultOut");
  const backlogGrowthOut = document.getElementById("backlogGrowthOut");
  const backlogGrowthMood = document.getElementById("backlogGrowthMood");
  const extraWorkOut = document.getElementById("extraWorkOut");
  const backlogHorizonOut = document.getElementById("backlogHorizonOut");
  const avgWaitOut = document.getElementById("avgWaitOut");
  const waitIncreaseOut = document.getElementById("waitIncreaseOut");
  const stabilityOut = document.getElementById("stabilityOut");
  const segTeamUtil = document.getElementById("segTeamUtil");
  const segQaUtil = document.getElementById("segQaUtil");
  const segPmUtil = document.getElementById("segPmUtil");
  const teamUtilOut = document.getElementById("teamUtilOut");
  const qaUtilOut = document.getElementById("qaUtilOut");
  const pmUtilOut = document.getElementById("pmUtilOut");
  const bottleneckOut = document.getElementById("bottleneckOut");
  const teamEmergencyIcon = document.getElementById("teamEmergencyIcon");
  const qaEmergencyIcon = document.getElementById("qaEmergencyIcon");
  const pmEmergencyIcon = document.getElementById("pmEmergencyIcon");

  // LeSS utilization charts (created dynamically to avoid editing index.html).
  const lessCtCanvas = document.createElement("canvas");
  lessCtCanvas.id = "lessCtChart";
  const lessTpCanvas = document.createElement("canvas");
  lessTpCanvas.id = "lessThroughputChart";

  function readInputs() {
    return {
      soloTime: parseFloat(soloTimeInput.value),
      unit: unitSelect.value,
      parallel: parseFloat(parallelSlider.value),
      team: parseInt(teamInput.value, 10),
      prod: parseFloat(prodSlider.value),
      sync: parseFloat(syncSlider.value),
      pmLeadTime: parseFloat(pmLeadTimeInput.value),
      teamLeadTime: parseFloat(teamLeadTimeInput.value),
      pmLeadTimeKnown: !pmLeadTimeUnknown.checked,
      teamLeadTimeKnown: !teamLeadTimeUnknown.checked,
      arrivalRate: parseFloat(arrivalRateInput.value),
      pmCapacity: parseFloat(pmCapacityInput.value) || 1,
      qaDefectPct: parseFloat(qaDefectSlider.value),
      teamClarifyPct: parseFloat(teamClarifySlider.value),
      releaseReturnPct: parseFloat(releaseReturnSlider.value),
      qaCapacity: parseFloat(qaCapacityInput.value),
      releaseCadence: parseFloat(releaseCadenceInput.value),
      memberLoadPct: parseFloat(memberLoadSlider.value),
      horizonUnits: parseFloat(horizonInput.value),
      aiBoost: parseFloat(aiBoostSlider.value),
      qaAiBoost: parseFloat(qaAiBoostSlider.value),
      pmAiBoost: parseFloat(pmAiBoostSlider.value),
      teamingPct: parseFloat(teamingSlider.value),
      wholeStream: wholeStreamToggle.checked,
    };
  }

  function applyInputs(inputs) {
    soloTimeInput.value = inputs.soloTime;
    soloTimeSlider.value = inputs.soloTime;
    unitSelect.value = inputs.unit;
    parallelSlider.value = inputs.parallel;
    teamInput.value = inputs.team;
    teamSlider.value = inputs.team;
    prodSlider.value = inputs.prod;
    syncSlider.value = inputs.sync;
    pmLeadTimeInput.value = inputs.pmLeadTime;
    teamLeadTimeInput.value = inputs.teamLeadTime;
    pmLeadTimeUnknown.checked = !inputs.pmLeadTimeKnown;
    teamLeadTimeUnknown.checked = !inputs.teamLeadTimeKnown;
    arrivalRateInput.value = inputs.arrivalRate;
    pmCapacityInput.value = inputs.pmCapacity;
    qaDefectSlider.value = inputs.qaDefectPct;
    teamClarifySlider.value = inputs.teamClarifyPct;
    releaseReturnSlider.value = inputs.releaseReturnPct;
    qaCapacityInput.value = inputs.qaCapacity;
    releaseCadenceInput.value = inputs.releaseCadence;
    memberLoadSlider.value = inputs.memberLoadPct;
    horizonInput.value = inputs.horizonUnits;
    aiBoostSlider.value = inputs.aiBoost;
    qaAiBoostSlider.value = inputs.qaAiBoost;
    pmAiBoostSlider.value = inputs.pmAiBoost;
    teamingSlider.value = inputs.teamingPct;
    wholeStreamToggle.checked = inputs.wholeStream;
    syncNumberSliders();
  }

  function update() {
    const currentInputs = readInputs();
    saveInputs(currentInputs);
    const configHash = sharedConfigHash(currentInputs);
    if (location.hash !== configHash) {
      history.replaceState(null, "", configHash);
    }
    const articleUrl = new URL(location.href);
    articleUrl.searchParams.set("article", "1");
    articleLink.href = articleUrl.href;
    mountWorksheet(workedArticle, currentInputs);
    if (articleMode) return;

    const T1 = Math.max(0.1, parseFloat(soloTimeInput.value) || 1);
    const unit = unitSelect.value;
    const P = parseFloat(parallelSlider.value) / 100;
    const N = parseInt(teamInput.value, 10);
    const prod = parseFloat(prodSlider.value) / 100;
    const sync = parseFloat(syncSlider.value) / 100;
    const pmLeadTimeKnown = !pmLeadTimeUnknown.checked;
    const teamLeadTimeKnown = !teamLeadTimeUnknown.checked;
    const pmLeadTime = pmLeadTimeKnown
      ? parseFloat(pmLeadTimeInput.value)
      : null;
    const teamLeadTime = teamLeadTimeKnown
      ? parseFloat(teamLeadTimeInput.value)
      : null;
    const leadTimeValidation = validateLeadTimes(pmLeadTime, teamLeadTime);
    const leadTimesUsable = leadTimeValidation.valid;
    const equalKnownLeadTimes =
      pmLeadTime !== null &&
      teamLeadTime !== null &&
      Math.abs(pmLeadTime - teamLeadTime) < 1e-9;
    leadTimeWarning.hidden = !equalKnownLeadTimes;
    leadTimeSummary.textContent =
      pmLeadTimeKnown || teamLeadTimeKnown
        ? "Measurements enabled"
        : "Not measured";

    // Update control labels
    soloTimeVal.textContent = formatDuration(T1, unit);
    parallelVal.textContent = `${Math.round(P * 100)}%`;
    seqVal.textContent = `${Math.round((1 - P) * 100)}%`;
    teamVal.textContent = N;
    prodVal.textContent = `${Math.round(prod * 100)}%`;
    syncVal.textContent = `${(sync * 100).toFixed(1)}%`;
    pmLeadTimeVal.textContent = pmLeadTimeKnown
      ? formatDuration(pmLeadTime, unit)
      : "Unknown";
    teamLeadTimeVal.textContent = teamLeadTimeKnown
      ? formatDuration(teamLeadTime, unit)
      : "Unknown";
    pmLeadTimeUnit.textContent = unit;
    teamLeadTimeUnit.textContent = unit;
    syncLeadTimeControls();

    // Calculate metrics
    const { seqTime, parTime, syncTime, totalTime, speedup } =
      calcTimeComponents(T1, P, N, prod, sync);
    const idealSpeedup = calcIdealAmdahl(P, N);
    const netEfficiency = resourceEfficiency(speedup, N);
    const teamOnlyFlowEff = flowEfficiency(T1, totalTime);
    const idealAmdahlFlowEff = flowEfficiency(
      T1,
      calcTimeComponents(T1, P, N, 1, 0).totalTime,
    );
    const measuredLeadTime = leadTimesUsable
      ? (pmLeadTime ?? teamLeadTime)
      : null;
    const elapsedTime = effectiveLeadTime(measuredLeadTime, totalTime);
    const flowEff = flowEfficiency(T1, elapsedTime);
    let flowEffBoundary = "modeled";
    if (pmLeadTime !== null && leadTimesUsable) {
      flowEffBoundary = "pm";
    } else if (teamLeadTime !== null && leadTimesUsable) {
      flowEffBoundary = "team";
    }
    const saved = T1 - totalTime;
    const savedPct = (saved / T1) * 100;

    // Search the full supported manual-input range, including large teams.
    const { bestN, bestRes } = findOptimalTeam(T1, P, prod, sync);

    teamTimeOut.textContent = formatDuration(totalTime, unit);
    if (saved >= 0) {
      timeSavedOut.textContent = `Faster by ${humanizeWaitTime(saved, unit)} (${savedPct.toFixed(1)}%)`;
      timeSavedOut.style.color = "var(--good)";
    } else {
      timeSavedOut.textContent = `Slower by ${humanizeWaitTime(Math.abs(saved), unit)} (${Math.abs(savedPct).toFixed(1)}%)`;
      timeSavedOut.style.color = "var(--bad)";
    }

    speedupOut.textContent = `${speedup.toFixed(2)}x`;
    speedupOut.style.color = speedup >= 1 ? "var(--good)" : "var(--bad)";
    idealCompare.textContent = `ideal theoretical speedup: ${idealSpeedup.toFixed(2)}x`;

    optTeamOut.textContent =
      sync === 0
        ? "Unbounded (No Sync)"
        : `${bestN} ${bestN === 1 ? "person" : "people"}`;
    optSpeedupOut.textContent = `Fastest: ${formatDuration(bestRes.totalTime, unit)} (${bestRes.speedup.toFixed(2)}x)`;

    effOut.textContent = `${netEfficiency.toFixed(1)}%`;
    effOut.style.color =
      netEfficiency >= 50
        ? "var(--good)"
        : netEfficiency >= 25
          ? "var(--warn)"
          : "var(--bad)";

    flowEffOut.textContent = `${flowEff.toFixed(1)}%`;
    flowEffOut.style.color =
      flowEff >= 50
        ? "var(--good)"
        : flowEff >= 25
          ? "var(--warn)"
          : "var(--bad)";
    const flowEffLabels = {
      pm: "Flow efficiency · PM → deploy",
      team: "Flow efficiency · DORA team → deploy",
      modeled: "Flow efficiency · team-only estimate",
    };
    flowEffLabel.textContent = flowEffLabels[flowEffBoundary];
    flowEffSub.textContent =
      flowEffBoundary === "modeled"
        ? "lead time unknown · active team time ÷ modeled elapsed time"
        : `measured ${formatDuration(elapsedTime, unit)} · solo effort ÷ elapsed time`;
    flowEffIdeal.textContent = `current team-only maximum: ${teamOnlyFlowEff.toFixed(1)}% · ideal Amdahl maximum: ${idealAmdahlFlowEff.toFixed(1)}%`;
    measurementHint.hidden =
      flowEffBoundary !== "modeled" || teamOnlyFlowEff <= 90;

    // Extra Person-Days per Day Saved: how much extra labor (person-time) the
    // team spends for each calendar day saved vs. the solo baseline.
    // = (N * totalTime - T1) / (T1 - totalTime), dimensionless (persons).
    const extraLabor = N * totalTime - T1;
    const daysSaved = T1 - totalTime;
    if (daysSaved > 0) {
      const personDaysPerDaySaved = extraLabor / daysSaved;
      wasteOut.textContent = `${personDaysPerDaySaved.toFixed(1)}`;
      wasteOut.style.color =
        personDaysPerDaySaved <= 2
          ? "var(--good)"
          : personDaysPerDaySaved <= 5
            ? "var(--warn)"
            : "var(--bad)";
    } else {
      wasteOut.textContent = "no time saved";
      wasteOut.style.color = "var(--bad)";
    }

    // Breakdown bar
    const pctOfSolo = (totalTime / T1) * 100;
    totalPctOut.textContent = `${pctOfSolo.toFixed(1)}% of solo baseline`;

    const scaleBase = Math.max(T1, totalTime);
    segSeq.style.width = `${(seqTime / scaleBase) * 100}%`;
    segPar.style.width = `${(parTime / scaleBase) * 100}%`;
    segSync.style.width = `${(syncTime / scaleBase) * 100}%`;

    seqTimeOut.textContent = formatDuration(seqTime, unit);
    parTimeOut.textContent = formatDuration(parTime, unit);
    syncTimeOut.textContent = formatDuration(syncTime, unit);

    drawChart(T1, P, N, bestN, prod, sync);
    updateQueueing(totalTime, unit);
    updateAiBoost(T1, P, N, prod, sync);
    updateTeaming(T1, P, N, prod, sync);
  }

  function humanizeWaitTime(value, unit) {
    // Overloaded stages have infinite queue wait time.
    if (!Number.isFinite(value)) return "∞";
    // Convert the value (in the selected unit) to milliseconds for
    // humanize-duration, then render a compact human-readable duration.
    const msPerUnit = {
      hours: 60 * 60 * 1000,
      days: 24 * 60 * 60 * 1000,
      weeks: 7 * 24 * 60 * 60 * 1000,
    };
    const ms = value * (msPerUnit[unit] ?? msPerUnit.hours);
    if (typeof humanizeDuration !== "function") {
      return formatDuration(value, unit);
    }
    return humanizeDuration(ms, { largest: 2, round: true });
  }

  // Build the shared queueing-input object from the current control state.
  function queueingParams(inputs) {
    const validation = validateLeadTimes(
      inputs.pmLeadTimeKnown ? inputs.pmLeadTime : null,
      inputs.teamLeadTimeKnown ? inputs.teamLeadTime : null,
    );
    return {
      pmLeadTime:
        validation.valid && inputs.pmLeadTimeKnown ? inputs.pmLeadTime : null,
      teamLeadTime:
        validation.valid && inputs.teamLeadTimeKnown
          ? inputs.teamLeadTime
          : null,
      arrivalRate: inputs.arrivalRate,
      pmCapacity: inputs.pmCapacity,
      qaDefectPct: inputs.qaDefectPct,
      teamClarifyPct: inputs.teamClarifyPct,
      releaseReturnPct: inputs.releaseReturnPct,
      qaCapacity: inputs.qaCapacity,
      releaseCadence: inputs.releaseCadence,
      memberLoadPct: inputs.memberLoadPct,
      horizonUnits: inputs.horizonUnits,
    };
  }

  function updateQueueing(teamUnitTime, unit) {
    // The work unit is the team's work unit; the time unit is the selected
    // unit (singular) from the Amdahl card.
    const unitSingular = unit.slice(0, -1);
    arrivalRateUnit2.textContent = unitSingular;
    arrivalRateUnitDesc.textContent = unitSingular;
    pmCapacityUnit.textContent = unitSingular;
    pmCapacityUnitDesc.textContent = unitSingular;
    qaCapacityUnit.textContent = unitSingular;
    qaCapacityUnitDesc.textContent = unitSingular;
    releaseCadenceUnit.textContent = unit;
    releaseCadenceUnitDesc.textContent = unitSingular;
    horizonUnit.textContent = unit;
    horizonUnitDesc.textContent = unit;
    backlogGrowthUnit.textContent = unitSingular;
    backlogHorizonUnit.textContent = unit;

    const inputs = readInputs();
    const res = calculateQueueingSystem({
      teamUnitTime,
      ...queueingParams(inputs),
    });

    // Update input labels.
    arrivalRateVal.textContent = inputs.arrivalRate;
    pmCapacityVal.textContent = inputs.pmCapacity;
    qaDefectVal.textContent = `${inputs.qaDefectPct}%`;
    teamClarifyVal.textContent = `${inputs.teamClarifyPct}%`;
    releaseReturnVal.textContent = `${inputs.releaseReturnPct}%`;
    qaCapacityVal.textContent = inputs.qaCapacity;
    releaseCadenceVal.textContent = inputs.releaseCadence;
    memberLoadVal.textContent = `${inputs.memberLoadPct}%`;
    horizonVal.textContent = inputs.horizonUnits;

    // Outputs.
    loopMultOut.textContent = `${res.loopMultiplier.toFixed(2)}x`;

    // Signed backlog change in work units per time unit: positive = the
    // queue is growing (bad), negative = it is draining (good). Matches the
    // "Backlog after N" box below, which is this rate times the horizon.
    const growth = res.totalBacklogGrowthPerTime;
    const fmtSigned = (v) =>
      Math.abs(v) < 1e-9
        ? "0"
        : `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(1)}`;
    backlogGrowthOut.textContent = fmtSigned(growth);
    backlogGrowthMood.setAttribute(
      "icon",
      growth < -1e-9
        ? "uix-sharp:emoji-smile"
        : growth > 1e-9
          ? "uix-sharp:emoji-sad"
          : "uix-sharp:emoji-neutral",
    );
    extraWorkOut.textContent =
      growth < -1e-9
        ? `work units drain each ${unitSingular} — backlog shrinking`
        : growth > 1e-9
          ? `work units pile up each ${unitSingular}`
          : "backlog is steady";

    backlogHorizonOut.textContent = fmtSigned(res.additionalBacklogInHorizon);

    avgWaitOut.textContent = humanizeWaitTime(res.totalAvgWaitTime, unit);
    waitIncreaseOut.textContent = `+${humanizeWaitTime(res.waitTimeIncreasePerUnit, unit)} vs ideal flow`;

    stabilityOut.textContent = res.systemUnstable
      ? "Overloaded — backlog grows forever"
      : "Keeping up";
    stabilityOut.style.color = res.systemUnstable
      ? "var(--bad)"
      : "var(--good)";

    // Utilization bar (scale to 100%).
    const teamUtilPct = Math.min(100, res.teamUtilizationPct);
    const qaUtilPct = Math.min(100, res.qaUtilizationPct);
    const pmUtilPct = Math.min(100, res.pmUtilizationPct);
    segPmUtil.style.width = `${pmUtilPct}%`;
    segTeamUtil.style.width = `${teamUtilPct}%`;
    segQaUtil.style.width = `${qaUtilPct}%`;
    pmUtilOut.textContent = `${res.pmUtilizationPct.toFixed(0)}%`;
    teamUtilOut.textContent = `${res.teamUtilizationPct.toFixed(0)}%`;
    qaUtilOut.textContent = `${res.qaUtilizationPct.toFixed(0)}%`;
    bottleneckOut.textContent = res.bottleneckStage;
    pmEmergencyIcon.style.display = res.pmUtilizationPct > 100 ? "" : "none";
    teamEmergencyIcon.style.display =
      res.teamUtilizationPct > 100 ? "" : "none";
    qaEmergencyIcon.style.display = res.qaUtilizationPct > 100 ? "" : "none";

    // Draw the LeSS utilization charts.
    const curves = generateLeSSQueueingCurves({
      teamUnitTime,
      arrivalRate: inputs.arrivalRate,
      qaDefectPct: inputs.qaDefectPct,
      teamClarifyPct: inputs.teamClarifyPct,
      releaseReturnPct: inputs.releaseReturnPct,
      qaCapacity: inputs.qaCapacity,
      releaseCadence: inputs.releaseCadence,
    });
    drawLeSSUtilizationChart(lessCtCanvas, curves, inputs.memberLoadPct);
    drawThroughputChart(lessTpCanvas, curves, inputs.memberLoadPct);
  }

  function updateAiBoost(T1, P, N, prod, sync) {
    const inputs = readInputs();
    const aiBoost = parseFloat(aiBoostSlider.value);
    const qaAiBoost = parseFloat(qaAiBoostSlider.value);
    const pmAiBoost = parseFloat(pmAiBoostSlider.value);

    aiBoostVal.textContent = `${aiBoost.toFixed(2)}x`;
    qaAiBoostVal.textContent = `${qaAiBoost.toFixed(2)}x`;
    pmAiBoostVal.textContent = `${pmAiBoost.toFixed(0)}x`;

    const res = calculateAiBoostedPipeline({
      T1,
      P,
      N,
      prod,
      sync,
      aiBoost,
      qaAiBoost,
      pmAiBoost,
      ...queueingParams(inputs),
    });

    aiTeamTimeOut.textContent = formatDuration(res.aiTeamUnitTime, inputs.unit);
    // Delivered speedup reflects end-to-end throughput (capped by QA), not just
    // the team's raw service time — so QA AI boost visibly improves it.
    const deliveredSpeedup =
      res.actualDeliveredThroughput > 0
        ? res.actualDeliveredThroughput / inputs.arrivalRate
        : 0;
    aiSpeedupOut.textContent = `${deliveredSpeedup.toFixed(2)}x`;
    aiSpeedupOut.style.color =
      deliveredSpeedup >= 1 ? "var(--good)" : "var(--bad)";
    aiBottleneckOut.textContent = res.bottleneckStage;
    aiBottleneckOut.style.color = res.systemUnstable
      ? "var(--bad)"
      : "var(--good)";
    aiWastedOut.textContent = `${res.wastedAiSpeedupPct.toFixed(0)}% wasted AI speedup`;
    aiWastedOut.style.color =
      res.wastedAiSpeedupPct > 20 ? "var(--bad)" : "var(--muted)";
    aiLoopMultOut.textContent = `${res.loopMultiplier.toFixed(2)}x`;
    aiWaitOut.textContent = humanizeWaitTime(res.totalAvgWaitTime, inputs.unit);
    aiBusyOut.textContent = `${res.pmUtilizationPct.toFixed(0)}% / ${res.teamUtilizationPct.toFixed(0)}% / ${res.qaUtilizationPct.toFixed(0)}%`;
    aiBusyOut.style.color =
      res.pmUtilizationPct > 100 ||
      res.teamUtilizationPct > 100 ||
      res.qaUtilizationPct > 100
        ? "var(--bad)"
        : "var(--good)";
    aiBusySub.textContent = "PM / Team / QA busy";
    aiFlowEffOut.textContent = `${res.flowEfficiencyPct.toFixed(1)}%`;
    aiFlowEffOut.style.color =
      res.flowEfficiencyPct >= 50
        ? "var(--good)"
        : res.flowEfficiencyPct >= 25
          ? "var(--warn)"
          : "var(--bad)";
    updateFlowEfficiencyBasis(
      aiFlowEffLabel,
      aiFlowEffSub,
      res.flowEfficiencyBasis,
      res,
      inputs,
    );
  }

  function updateFlowEfficiencyBasis(labelEl, subEl, basis, res, inputs) {
    const labels = {
      "team-measured": "Completed-item flow efficiency · active work → deploy",
      modeled: "Completed-item flow efficiency · active work → deploy",
    };
    labelEl.textContent = labels[basis];
    const subtitles = {
      "team-measured":
        "completed items only · DORA-calibrated active time ÷ elapsed time",
      modeled: "completed items only · modeled active time ÷ elapsed time",
    };
    const teamLeadTime =
      inputs.teamLeadTimeKnown && Number.isFinite(inputs.teamLeadTime)
        ? inputs.teamLeadTime
        : null;
    const teamCycleTime = effectiveLeadTime(
      teamLeadTime,
      res.teamTouchTime +
        (Number.isFinite(res.teamQueueWait) ? res.teamQueueWait : 0),
    );
    const teamStartFlowEff = flowEfficiency(res.teamServiceTime, teamCycleTime);
    const teamStartBasis =
      teamLeadTime === null ? "modeled team cycle" : "DORA lead time";
    subEl.textContent = `${subtitles[basis]} · team start: ${teamStartFlowEff.toFixed(1)}% (${teamStartBasis})`;
  }

  function updateTeaming(T1, P, N, prod, sync) {
    const inputs = readInputs();
    const teamingPct = parseFloat(teamingSlider.value);
    const wholeStream = wholeStreamToggle.checked;

    teamingVal.textContent = `${teamingPct}%`;
    wholeStreamVal.textContent = wholeStream ? "On" : "Off";

    const res = calculateTeamingPipeline({
      T1,
      P,
      N,
      prod,
      sync,
      teamingPct,
      wholeStreamTeaming: wholeStream,
      aiBoost: parseFloat(aiBoostSlider.value),
      qaAiBoost: parseFloat(qaAiBoostSlider.value),
      baseQaDefectPct: inputs.qaDefectPct,
      baseTeamClarifyPct: inputs.teamClarifyPct,
      baseReleaseReturnPct: inputs.releaseReturnPct,
      ...queueingParams(inputs),
    });

    // Compare this independent what-if with the original no-AI, no-teaming
    // baseline. In particular, do not inherit the AI scenario's PM boost.
    const baselineRes = calculateQueueingSystem({
      teamUnitTime: calcTimeComponents(T1, P, N, prod, sync).totalTime,
      ...queueingParams(inputs),
    });
    const baselineLeadTime = baselineRes.completedItemLeadTime;
    const teamingLeadTime = res.completedItemLeadTime;
    const leadTimeImprovement =
      baselineLeadTime > 0 && teamingLeadTime > 0
        ? baselineLeadTime / teamingLeadTime
        : null;
    teamingSpeedupOut.textContent =
      leadTimeImprovement === null
        ? "Not comparable"
        : `${leadTimeImprovement.toFixed(2)}x`;
    teamingSpeedupOut.style.color =
      leadTimeImprovement !== null && leadTimeImprovement >= 1
        ? "var(--good)"
        : "var(--bad)";
    teamingModeOut.textContent = `${res.mode} · same completed item, including queue wait`;
    teamingSyncOut.textContent = `${res.effectiveSyncPct.toFixed(1)}%`;
    teamingDefectOut.textContent = `${res.effectiveQaDefectPct.toFixed(1)}%`;
    teamingDefectOut.style.color =
      res.effectiveQaDefectPct > 10 ? "var(--bad)" : "var(--good)";
    teamingUnitTimeOut.textContent = formatDuration(res.unitTime, inputs.unit);
    teamingLoopMultOut.textContent = `${res.loopMultiplier.toFixed(2)}x`;
    teamingWaitOut.textContent = humanizeWaitTime(
      res.totalAvgWaitTime,
      inputs.unit,
    );
    teamingFlowEffOut.textContent = `${res.flowEfficiencyPct.toFixed(1)}%`;
    teamingFlowEffOut.style.color =
      res.flowEfficiencyPct >= 50
        ? "var(--good)"
        : res.flowEfficiencyPct >= 25
          ? "var(--warn)"
          : "var(--bad)";
    updateFlowEfficiencyBasis(
      teamingFlowEffLabel,
      teamingFlowEffSub,
      res.flowEfficiencyBasis,
      res,
      inputs,
    );

    // Explain active work, queue stability, and total completed-item lead time
    // separately so an unstable queue never implies zero completed throughput.
    const stabilityExplanation = res.systemUnstable
      ? `Queue unstable at ${res.bottleneckStage}; items still complete at ${formatDuration(teamingLeadTime, inputs.unit)} estimated lead time.`
      : `Queue stable; bottleneck: ${res.bottleneckStage}.`;
    teamingExplanation.textContent = `Active work ${formatDuration(res.unitTime, inputs.unit)} + queue wait ${humanizeWaitTime(res.totalAvgWaitTime, inputs.unit)}. Completed-item lead time ${formatDuration(teamingLeadTime, inputs.unit)} vs ${formatDuration(baselineLeadTime, inputs.unit)} without teaming. ${stabilityExplanation}`;
    if (
      !Number.isFinite(baselineRes.totalAvgWaitTime) &&
      Number.isFinite(res.totalAvgWaitTime)
    ) {
      teamingWaitSub.innerHTML = `
      <span class="badge badge-success">
        <img src="./img/success-green-check-mark-icon.png" alt="" />
        out of the crisis
      </span>
    `;
    } else {
      teamingWaitSub.textContent = "in queue";
    }
  }

  // Shared setup for the two utilization charts: sizes the canvas for DPR,
  // clears it, and returns the drawing context plus geometry helpers.
  function setupUtilizationChart(canvas, maxY) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const pad = { top: 24, right: 24, bottom: 38, left: 48 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    c.clearRect(0, 0, w, h);

    const getX = (uPct) => pad.left + (uPct / 100) * plotW;
    const getY = (val) =>
      pad.top + plotH - (Math.min(maxY, Math.max(0, val)) / maxY) * plotH;

    return { c, w, h, pad, plotW, plotH, getX, getY };
  }

  // Draws the optimal-slack shading, grid lines, and axis labels shared by
  // both utilization charts.
  function drawUtilizationAxes(chart, curveData, yTicks, yLabel) {
    const { c, w, h, pad, plotW, plotH, getX, getY } = chart;

    const optStart = Math.max(0, curveData.optimalUtilizationPct - 7);
    const optEnd = Math.min(100, curveData.optimalUtilizationPct + 7);
    c.fillStyle = "rgba(52, 211, 153, 0.13)";
    c.fillRect(getX(optStart), pad.top, getX(optEnd) - getX(optStart), plotH);

    c.font = "13px sans-serif";
    c.textAlign = "right";
    yTicks.forEach((tick) => {
      const y = getY(tick);
      c.beginPath();
      c.strokeStyle = tick === 1 ? "#475569" : "#334155";
      c.setLineDash(tick === 1 ? [3, 3] : []);
      c.lineWidth = 1;
      c.moveTo(pad.left, y);
      c.lineTo(w - pad.right, y);
      c.stroke();
      c.fillStyle = tick === 1 ? "#e2e8f0" : "#94a3b8";
      c.fillText(tick.toString(), pad.left - 8, y + 4);
    });
    c.setLineDash([]);

    c.textAlign = "center";
    [0, 25, 50, 75, 100].forEach((uTick) => {
      const x = getX(uTick);
      c.beginPath();
      c.strokeStyle = "#334155";
      c.moveTo(x, pad.top);
      c.lineTo(x, pad.top + plotH);
      c.stroke();
      c.fillStyle = "#94a3b8";
      c.fillText(`${uTick}%`, x, h - 16);
    });

    c.fillStyle = "#cbd5e1";
    c.font = "bold 13px sans-serif";
    c.fillText(
      "Percent of Capacity Utilization (%)",
      pad.left + plotW / 2,
      h - 2,
    );
    c.save();
    c.translate(14, pad.top + plotH / 2);
    c.rotate(-Math.PI / 2);
    c.fillText(yLabel, 0, 0);
    c.restore();
  }

  // Draws a highlighted dot marker with a label, used for the current-load
  // point on both utilization charts.
  function drawMarker(c, x, y, color, radius, label, alignRight) {
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = "#0f172a";
    c.lineWidth = 2;
    c.stroke();

    // Label with a dark background so it stays readable over the curve.
    c.font = "bold 13px sans-serif";
    const textW = c.measureText(label).width;
    const offsetX = alignRight ? -10 : 10;
    const labelX = alignRight ? x + offsetX - textW : x + offsetX;
    const labelY = y - 8;
    c.fillStyle = "rgba(15, 23, 42, 0.9)";
    c.fillRect(labelX - 4, labelY - 13, textW + 8, 18);
    c.fillStyle = "#f8fafc";
    c.textAlign = "left";
    c.fillText(label, labelX, labelY);
  }

  function drawLeSSUtilizationChart(canvas, curveData, currentLoadPct) {
    const clampedLoad = Math.min(98, Math.max(0, Math.round(currentLoadPct)));
    // Fixed scale matching the LeSS article (0-20×), so the "knee" stays
    // visible. Points beyond 20× are pinned at the top with an ellipsis.
    const maxY = 20;
    const yTicks = [0, 1, 5, 10, 15, 20];

    const chart = setupUtilizationChart(canvas, maxY);
    const { c, pad, getX, getY } = chart;

    drawUtilizationAxes(
      chart,
      curveData,
      yTicks,
      "× longer than value-added work",
    );

    function plotSeries(key, color, width, dash = []) {
      c.beginPath();
      c.strokeStyle = color;
      c.lineWidth = width;
      c.setLineDash(dash);
      let started = false;
      for (const pt of curveData.points) {
        const val = pt[key];
        const x = getX(pt.utilizationPct);
        const y = getY(val);
        if (!started) {
          c.moveTo(x, y);
          started = true;
        } else {
          c.lineTo(x, y);
        }
        if (val >= maxY) break;
      }
      c.stroke();
      c.setLineDash([]);
    }

    plotSeries("mythRatio", "#64748b", 1.8, [5, 5]);
    plotSeries("mm1Ratio", "#38bdf8", 2.0);
    plotSeries("normalizedRatio", "#fb7185", 2.8);

    const activePt = curveData.points[clampedLoad];
    if (activePt) {
      const cx = getX(activePt.utilizationPct);
      const offScale = activePt.normalizedRatio > maxY;
      const cy = offScale ? pad.top : getY(activePt.normalizedRatio);
      const label = offScale
        ? `Current: ${activePt.normalizedRatio.toFixed(0)}× ↑`
        : `Current: ${activePt.normalizedRatio.toFixed(1)}×`;
      drawMarker(c, cx, cy, "#34d399", 6, label, clampedLoad > 70);
    }
  }

  function drawThroughputChart(canvas, curveData, currentLoadPct) {
    const maxY = 105;
    const chart = setupUtilizationChart(canvas, maxY);
    const { c, w, pad, plotH, getX, getY } = chart;

    drawUtilizationAxes(
      chart,
      curveData,
      [0, 25, 50, 75, 100],
      "Normalized Value Throughput (%)",
    );

    function plotSeries(key, color, width, dash = []) {
      c.beginPath();
      c.strokeStyle = color;
      c.lineWidth = width;
      c.setLineDash(dash);
      curveData.points.forEach((pt, idx) => {
        const x = getX(pt.utilizationPct);
        const y = getY(pt[key]);
        if (idx === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      });
      c.stroke();
      c.setLineDash([]);
    }

    plotSeries("rawThroughput", "#64748b", 1.8, [5, 5]);
    plotSeries("netThroughputNorm", "#34d399", 2.8);

    const peakPt = curveData.points[curveData.optimalUtilizationPct];
    if (peakPt) {
      const px = getX(peakPt.utilizationPct);
      const py = getY(peakPt.netThroughputNorm);
      c.beginPath();
      c.arc(px, py, 5.5, 0, Math.PI * 2);
      c.fillStyle = "#fbbf24";
      c.fill();
      c.strokeStyle = "#0f172a";
      c.lineWidth = 1.5;
      c.stroke();

      // Label with a dark background so it stays readable over the curve.
      const label = `Peak (${peakPt.utilizationPct}% utilization)`;
      c.font = "bold 10.5px sans-serif";
      const textW = c.measureText(label).width;
      const labelX = Math.min(
        Math.max(px - textW / 2, pad.left),
        w - pad.right - textW,
      );
      const labelY = Math.max(pad.top + 12, py - 10);
      c.fillStyle = "rgba(15, 23, 42, 0.9)";
      c.fillRect(labelX - 4, labelY - 11, textW + 8, 15);
      c.fillStyle = "#fbbf24";
      c.textAlign = "left";
      c.fillText(label, labelX, labelY);
    }

    const clampedLoad = Math.min(98, Math.max(0, Math.round(currentLoadPct)));
    const activePt = curveData.points[clampedLoad];
    if (activePt) {
      const cx = getX(activePt.utilizationPct);
      const cy = getY(activePt.netThroughputNorm);
      drawMarker(
        c,
        cx,
        cy,
        "#38bdf8",
        6.5,
        `Current: ${activePt.netThroughputNorm.toFixed(0)}% throughput`,
        clampedLoad > 70,
      );
    }
  }

  function drawLine(points, getX, getY, color, width, dash) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    points.forEach((pt, idx) => {
      const x = getX(pt.n);
      const y = getY(pt.val);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawChart(T1, P, currentN, bestN, prod, sync) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const pad = { top: 20, right: 20, bottom: 28, left: 42 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    ctx.clearRect(0, 0, w, h);

    const maxN = Math.max(30, currentN, bestN);
    const idealPoints = [];
    const effPoints = [];
    let rawMaxY = 1;

    for (let i = 1; i <= maxN; i++) {
      const ideal = calcIdealAmdahl(P, i);
      const eff = calcTimeComponents(T1, P, i, prod, sync).speedup;
      idealPoints.push({ n: i, val: ideal });
      effPoints.push({ n: i, val: eff });
      if (ideal > rawMaxY) rawMaxY = ideal;
      if (eff > rawMaxY) rawMaxY = eff;
    }

    // Round up maxY to next 0.5 multiple
    const maxY = Math.max(1.5, Math.ceil((rawMaxY + 0.1) * 2) / 2);

    const getX = (n) => pad.left + ((n - 1) / (maxN - 1)) * plotW;
    const getY = (val) => pad.top + plotH - (val / maxY) * plotH;

    // Grid lines at 0.5 intervals
    ctx.font = "13px sans-serif";
    ctx.textAlign = "right";

    for (let val = 0; val <= maxY + 0.001; val += 0.5) {
      const y = getY(val);
      const isWhole = Math.abs(val - Math.round(val)) < 0.01;
      ctx.beginPath();
      ctx.strokeStyle = isWhole ? "#475569" : "#263244";
      ctx.lineWidth = isWhole ? 1.2 : 1;
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();

      ctx.fillStyle = isWhole ? "#cbd5e1" : "#64748b";
      ctx.fillText(`${val.toFixed(1)}x`, pad.left - 6, y + 4);
    }

    // X-axis labels
    ctx.textAlign = "center";
    ctx.fillStyle = "#94a3b8";
    const xTicks =
      maxN === 30
        ? [1, 5, 10, 15, 20, 25, 30]
        : Array.from({ length: 6 }, (_, index) =>
            Math.max(1, Math.round(1 + (index * (maxN - 1)) / 5)),
          );
    [...new Set(xTicks)].forEach((n) => {
      const x = getX(n);
      ctx.fillText(n, x, h - 8);
    });

    // Ideal Amdahl line
    drawLine(idealPoints, getX, getY, "#64748b", 2, [4, 4]);

    // Effective Speedup line
    drawLine(effPoints, getX, getY, "#38bdf8", 2.5);

    // Optimal peak dot
    if (sync > 0) {
      const optVal = calcTimeComponents(T1, P, bestN, prod, sync).speedup;
      ctx.beginPath();
      ctx.arc(getX(bestN), getY(optVal), 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#fbbf24";
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Current N highlight dot
    const curVal = calcTimeComponents(T1, P, currentN, prod, sync).speedup;
    ctx.beginPath();
    ctx.arc(getX(currentN), getY(curVal), 6.5, 0, Math.PI * 2);
    ctx.fillStyle = "#34d399";
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  soloTimeSlider.addEventListener("input", () => {
    soloTimeInput.value = soloTimeSlider.value;
    saveInputs(readInputs());
    update();
  });

  soloTimeInput.addEventListener("input", () => {
    const v = parseFloat(soloTimeInput.value);
    if (!isNaN(v) && v >= 1 && v <= 100) {
      soloTimeSlider.value = v;
    }
    saveInputs(readInputs());
    update();
  });

  [unitSelect, parallelSlider, prodSlider, syncSlider].forEach((el) => {
    el.addEventListener("input", () => {
      clearGhostMarkers();
      saveInputs(readInputs());
      update();
    });
  });

  teamSlider.addEventListener("input", () => {
    clearGhostMarkers();
    teamInput.value = teamSlider.value;
    saveInputs(readInputs());
    update();
  });

  teamInput.addEventListener("input", () => {
    clearGhostMarkers();
    teamSlider.value = teamInput.value;
    saveInputs(readInputs());
    update();
  });

  [
    qaDefectSlider,
    teamClarifySlider,
    releaseReturnSlider,
    memberLoadSlider,
    horizonInput,
  ].forEach((el) => {
    el.addEventListener("input", () => {
      clearGhostMarkers();
      saveInputs(readInputs());
      update();
    });
  });

  // Two-way sync between number inputs and their companion sliders. The slider
  // is a convenience for the common range; the number input still accepts any
  // value within its own (wider) min/max.
  function syncNumberSliders() {
    arrivalRateSlider.value = arrivalRateInput.value;
    pmCapacitySlider.value = pmCapacityInput.value;
    qaCapacitySlider.value = qaCapacityInput.value;
    releaseCadenceSlider.value = releaseCadenceInput.value;
    syncLeadTimeControls();
  }

  function syncLeadTimeControls() {
    for (const [input, slider, unknown] of [
      [pmLeadTimeInput, pmLeadTimeSlider, pmLeadTimeUnknown],
      [teamLeadTimeInput, teamLeadTimeSlider, teamLeadTimeUnknown],
    ]) {
      input.disabled = unknown.checked;
      slider.disabled = unknown.checked;
      const value = parseFloat(input.value);
      if (Number.isFinite(value)) {
        slider.value = Math.min(
          parseFloat(slider.max),
          Math.max(parseFloat(slider.min), value),
        );
      }
    }
  }

  function synchronizeLeadTimes(changedInput) {
    if (
      changedInput !== teamLeadTimeInput ||
      pmLeadTimeUnknown.checked ||
      teamLeadTimeUnknown.checked
    ) {
      return;
    }
    const pmLeadTime = parseFloat(pmLeadTimeInput.value);
    const teamLeadTime = parseFloat(teamLeadTimeInput.value);
    if (
      Number.isFinite(pmLeadTime) &&
      Number.isFinite(teamLeadTime) &&
      teamLeadTime > pmLeadTime
    ) {
      // PM intake-to-deploy includes the DORA team interval. Raise the outer
      // clock instead of allowing an impossible measurement pair.
      pmLeadTimeInput.value = teamLeadTimeInput.value;
    }
  }

  function handleLeadTimeInput(changedInput) {
    clearGhostMarkers();
    synchronizeLeadTimes(changedInput);
    saveInputs(readInputs());
    update();
  }

  for (const [input, slider, unknown] of [
    [pmLeadTimeInput, pmLeadTimeSlider, pmLeadTimeUnknown],
    [teamLeadTimeInput, teamLeadTimeSlider, teamLeadTimeUnknown],
  ]) {
    input.addEventListener("input", () => handleLeadTimeInput(input));
    slider.addEventListener("input", () => {
      input.value = slider.value;
      handleLeadTimeInput(input);
    });
    unknown.addEventListener("change", () => {
      clearGhostMarkers();
      if (!unknown.checked) {
        leadTimeDetails.open = true;
        synchronizeLeadTimes(input);
      }
      saveInputs(readInputs());
      update();
    });
  }

  unknownLeadTimesBtn.addEventListener("click", () => {
    pmLeadTimeUnknown.checked = true;
    teamLeadTimeUnknown.checked = true;
    clearGhostMarkers();
    saveInputs(readInputs());
    update();
  });

  openMeasurementsBtn.addEventListener("click", () => {
    leadTimeDetails.open = true;
    leadTimeDetails.scrollIntoView({ behavior: "smooth", block: "nearest" });
    pmLeadTimeUnknown.focus();
  });

  [
    [arrivalRateSlider, arrivalRateInput],
    [pmCapacitySlider, pmCapacityInput],
    [qaCapacitySlider, qaCapacityInput],
    [releaseCadenceSlider, releaseCadenceInput],
  ].forEach(([slider, input]) => {
    slider.addEventListener("input", () => {
      clearGhostMarkers();
      input.value = slider.value;
      saveInputs(readInputs());
      update();
    });
    input.addEventListener("input", () => {
      clearGhostMarkers();
      slider.value = input.value;
      saveInputs(readInputs());
      update();
    });
  });

  [aiBoostSlider, qaAiBoostSlider, pmAiBoostSlider, teamingSlider].forEach(
    (el) => {
      el.addEventListener("input", () => {
        saveInputs(readInputs());
        update();
      });
    },
  );

  wholeStreamToggle.addEventListener("change", () => {
    saveInputs(readInputs());
    update();
  });

  resetBtn.addEventListener("click", () => {
    clearGhostMarkers();
    applyInputs(DEFAULTS);
    // Reset restores Unknown for both measurements. The benchmark values stay
    // in the disabled inputs, ready for users who explicitly mark them known.
    // Clear any pending DORA optimization so "Back to your inputs" can't
    // restore stale pre-optimization values after a reset.
    preOptimizationInputs = null;
    revertBtn.style.display = "none";
    saveInputs(readInputs());
    update();
  });

  optimizeBtn.addEventListener("click", () => {
    // Store the user's current inputs before applying optimization.
    preOptimizationInputs = readInputs();

    const current = readInputs();
    const { recommendedParams } = optimizeForDoraDevX({
      T1: current.soloTime,
      P: current.parallel / 100,
      N: current.team,
      prod: current.prod / 100,
      sync: current.sync / 100,
      arrivalRate: current.arrivalRate,
      pmCapacity: current.pmCapacity,
      qaDefectPct: current.qaDefectPct,
      teamClarifyPct: current.teamClarifyPct,
      releaseReturnPct: current.releaseReturnPct,
      qaCapacity: current.qaCapacity,
      releaseCadence: current.releaseCadence,
      memberLoadPct: current.memberLoadPct,
      horizonUnits: current.horizonUnits,
    });

    // Apply optimized values (T1, N, arrivalRate, horizonUnits untouched).
    parallelSlider.value = recommendedParams.parallelPct;
    prodSlider.value = recommendedParams.prodPct;
    syncSlider.value = recommendedParams.syncPct;
    qaDefectSlider.value = recommendedParams.qaDefectPct;
    teamClarifySlider.value = recommendedParams.teamClarifyPct;
    releaseReturnSlider.value = recommendedParams.releaseReturnPct;
    pmCapacityInput.value = recommendedParams.pmCapacity;
    qaCapacityInput.value = recommendedParams.qaCapacity;
    releaseCadenceInput.value = recommendedParams.releaseCadence;
    memberLoadSlider.value = recommendedParams.memberLoadPct;

    saveInputs(readInputs());
    update();

    // Show ghost markers on sliders that changed
    const afterInputs = readInputs();
    const changed = computeChangedSliders(
      preOptimizationInputs,
      afterInputs,
      DORA_TRACKED_SLIDERS,
    );
    showGhostMarkers(changed);
    showGhostValueDeltas(preOptimizationInputs, afterInputs);

    revertBtn.style.display = "";
  });

  revertBtn.addEventListener("click", () => {
    if (preOptimizationInputs) {
      clearGhostMarkers();
      applyInputs(preOptimizationInputs);
      saveInputs(readInputs());
      update();
      preOptimizationInputs = null;
      revertBtn.style.display = "none";
    }
  });

  shareBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      shareStatus.textContent = "Link copied";
    } catch {
      shareStatus.textContent =
        "Copy failed — copy the URL from the address bar";
    }
  });

  copyLinkBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copyLinkBtn.title = "Link copied";
      copyLinkBtn.classList.remove("copied");
      // Force a reflow so the animation restarts on rapid repeated clicks.
      void copyLinkBtn.offsetWidth;
      copyLinkBtn.classList.add("copied");
    } catch {
      copyLinkBtn.title = "Copy failed — copy the URL from the address bar";
    }
  });

  if (!articleMode) window.addEventListener("resize", update);

  // The reader-view close button returns to the interactive calculator by
  // dropping the `article=1` query parameter while keeping the shared config.
  // Delegated because the button is (re)created by mountWorksheet on update.
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#articleCloseBtn")) return;
    const url = new URL(location.href);
    url.searchParams.delete("article");
    location.href = url.href;
  });

  // A valid shared configuration is the initial source of truth; otherwise use
  // local storage. Invalid payloads safely fall back without breaking the page.
  const sharedInputs = decodeSharedInputs(location.hash);
  applyInputs(sharedInputs ?? loadInputs());

  window.addEventListener("hashchange", () => {
    const inputs = decodeSharedInputs(location.hash);
    if (!inputs) return;
    applyInputs(inputs);
    saveInputs(inputs);
    update();
  });

  // Insert the LeSS chart canvases into the queueing output card (created
  // dynamically since index.html cannot be edited).
  const queueingOutputCard = articleMode
    ? null
    : document.querySelector(".queueing .card:last-child");
  if (queueingOutputCard) {
    const ctWrapper = document.createElement("div");
    ctWrapper.className = "chart-wrapper";
    ctWrapper.appendChild(lessCtCanvas);

    const ctLegend = document.createElement("div");
    ctLegend.className = "legend legend-stacked";
    ctLegend.innerHTML = `
    <div class="legend-item"><span class="dot" style="background:#64748b"></span> "Myth" — no queue, stays flat</div>
    <div class="legend-item"><span class="dot" style="background:#38bdf8"></span> Ideal M/M/1 — single-item flow</div>
    <div class="legend-item"><span class="dot" style="background:#fb7185"></span> Your system — with rework &amp; batching</div>
    <div class="legend-item"><span class="dot" style="background:#34d399"></span> Current load</div>
  `;

    const tpWrapper = document.createElement("div");
    tpWrapper.className = "chart-wrapper";
    tpWrapper.appendChild(lessTpCanvas);

    const tpLegend = document.createElement("div");
    tpLegend.className = "legend legend-stacked";
    tpLegend.innerHTML = `
    <div class="legend-item"><span class="dot" style="background:#64748b"></span> Naive busyness — linear, ignores queues</div>
    <div class="legend-item"><span class="dot" style="background:#34d399"></span> Real throughput — what actually ships</div>
    <div class="legend-item"><span class="dot" style="background:#fbbf24"></span> Peak — best utilization</div>
    <div class="legend-item"><span class="dot" style="background:#38bdf8"></span> Current load</div>
  `;

    queueingOutputCard.appendChild(ctWrapper);
    queueingOutputCard.appendChild(ctLegend);
    queueingOutputCard.appendChild(tpWrapper);
    queueingOutputCard.appendChild(tpLegend);
  }

  // Attach Tippy tooltips to every metric box that carries a title attribute.
  // Tippy reads the title as content and removes it, preventing the slow,
  // unreliable native tooltip from also appearing.
  if (!articleMode && typeof tippy === "function") {
    tippy(".metric-box[title]", {
      content: (ref) => ref.getAttribute("title"),
      placement: "top",
      arrow: true,
      theme: "light",
      maxWidth: 320,
      delay: [200, 0],
    });
  }

  update();
})();
