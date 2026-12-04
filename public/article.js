// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Reader-mode worked sheet. All numbers come from the same pure functions as
// the interactive calculators; this module only names and explains the steps.

(() => {
  const TC = (globalThis.TeamCalculators ??= {});
  const {
    calcIdealAmdahl,
    calcTimeComponents,
    effectiveLeadTime,
    findOptimalTeam,
    flowEfficiency,
    resourceEfficiency,
    validateLeadTimes,
    calculateQueueingSystem,
    calculateAiBoostedPipeline,
    calculateTeamingPipeline,
  } = TC;

  const esc = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );

  function formatNumber(value, digits = 4) {
    if (value === Infinity) return "∞";
    if (value === -Infinity) return "−∞";
    if (!Number.isFinite(value)) return "undefined";
    if (Math.abs(value) < 1e-12) return "0";
    return Number(value.toFixed(digits)).toString();
  }

  const n = (value) => formatNumber(value);
  const tex = (value) => (value === Infinity ? "\\infty" : n(value));
  const texPercent = (value) => `${tex(value / 100)}\\%`;
  const pct = (value) => `${n(value)}%`;
  const time = (value, unit) => `${n(value)} ${unit}`;
  const perTime = (value, unit) => `${n(value)} work units/${unit}`;

  const texUnit = (unit) => `\\,\\text{${unit}}`;
  const humanTime = (value, unit) => {
    if (!Number.isFinite(value)) return null;
    if (typeof globalThis.humanizeDuration !== "function") return null;
    const msPerUnit = {
      hours: 60 * 60 * 1000,
      days: 24 * 60 * 60 * 1000,
      weeks: 7 * 24 * 60 * 60 * 1000,
    };
    return globalThis.humanizeDuration(value * (msPerUnit[unit] ?? 1), {
      largest: 2,
      round: true,
      units: ["mo", "w", "d", "h", "m"],
      conjunction: " and ",
    });
  };
  const texTime = (value, unit) => {
    const precise = `${tex(value)}${texUnit(unit)}`;
    const human = humanTime(value, unit);
    return human ? `${precise} = \\text{${human}}` : precise;
  };
  const texPerTime = (value, unit) =>
    `${tex(value)}${texUnit(`work units/${unit}`)}`;
  const texTimes = (value) => `${tex(value)}\\times`;
  const texPercentResult = (value) => `${tex(value)}\\%`;
  const texWorkUnits = (value) => `${tex(value)}${texUnit("work units")}`;
  const texPersonTime = (value, unit) =>
    `${tex(value)}${texUnit(`person-${unit}`)}`;
  const texPersonTimePerTime = (value, unit) =>
    `${tex(value)}${texUnit(`person-${unit}/${unit.slice(0, -1)}`)}`;
  const texTimePerTime = (value, unit) =>
    `${tex(value)}${texUnit(`${unit} of work/${unit.slice(0, -1)}`)}`;
  const texItems = (value) => `${tex(value)}${texUnit("items")}`;
  const texMultiplier = (value) => `${tex(value)}${texUnit("multiplier")}`;
  const texProbability = (value) => `${tex(value)}${texUnit("probability")}`;
  const texUtilization = (value) => `${tex(value)}${texUnit("utilization")}`;
  const texEffectivePeople = (value) =>
    `${tex(value)}${texUnit("effective people")}`;
  const speedupIcon = (speedup) =>
    speedup > 1
      ? inlineIcon("emoji-smile", "Faster than solo work")
      : speedup < 1
        ? inlineIcon("emoji-sad", "Slower than solo work")
        : inlineIcon("emoji-neutral", "Same speed as solo work");

  const moodIcon = (level, label) =>
    level === "good"
      ? inlineIcon("emoji-smile", label)
      : level === "bad"
        ? inlineIcon("emoji-sad", label)
        : inlineIcon("emoji-neutral", label);

  const flowEfficiencyMood = (pct) =>
    pct > 60
      ? ["good", "High flow efficiency"]
      : pct > 15
        ? ["neutral", "Moderate flow efficiency"]
        : ["bad", "Low flow efficiency"];

  const waitMood = (wait, active) =>
    wait <= active
      ? ["good", "Waiting is shorter than active work"]
      : wait <= 3 * active
        ? ["neutral", "Waiting is longer than active work"]
        : ["bad", "Waiting dominates active work"];

  const backlogMood = (growth) =>
    growth < -1e-9
      ? ["good", "Backlog is draining"]
      : growth > 1e-9
        ? ["bad", "Backlog is growing"]
        : ["neutral", "Backlog is steady"];

  // Keep generated TeX readable in the fallback and unambiguous to Temml.
  // Multi-letter variables must be one identifier, not a product of letters.
  function mathTex(source) {
    return source
      .replace(/\\operatorname\{([^}]+)\}/g, "\\mathrm{$1}")
      .replace(
        /([A-Za-z]+)_\{([^}]+)\}/g,
        (_, base, sub) =>
          `${base.length > 1 ? `\\mathrm{${base}}` : base}_{${/^[A-Za-z]+$/.test(sub) && sub.length > 1 ? `\\mathrm{${sub}}` : sub}}`,
      )
      .replace(
        /([A-Za-z]+)_([A-Za-z]+)/g,
        (_, base, sub) =>
          `${base.length > 1 ? `\\mathrm{${base}}` : base}_{${sub.length > 1 ? `\\mathrm{${sub}}` : sub}}`,
      )
      .replace(
        /\barrivals\\ allowed\\ by\\ upstream-capacity\b/g,
        "\\text{upstream-limited arrivals}\\!-\\!\\text{capacity}",
      );
  }

  const icon = (name) =>
    `<iconify-icon class="worked-icon" icon="uix-sharp:${name}" noobserver aria-hidden="true"></iconify-icon>`;

  const inlineIcon = (name, label = "") =>
    `<iconify-icon class="step-inline-icon" icon="uix-sharp:${name}" noobserver aria-hidden="true"${label ? ` title="${esc(label)}"` : ""}></iconify-icon>`;

  const canonicalSymbol = (symbol) =>
    symbol
      .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (digit) => "₀₁₂₃₄₅₆₇₈₉".indexOf(digit))
      .replace(/[_{},\s]/g, "");

  // One registry spans all sections. A symbol may only resolve to a step that
  // has already been rendered; later what-if scenarios never redefine it.
  function createStepRenderer() {
    let nextNumber = 1;
    const definitions = new Map();
    const resolve = (symbol) => definitions.get(canonicalSymbol(symbol));
    const dependencies = (symbolic, explicit) => {
      const tokens = [
        ...symbolic.matchAll(
          /\\?\p{L}+(?:_\{[^}]+\}|_[A-Za-z0-9]+(?:,[A-Za-z0-9]+)?|[₀-₉])?/gu,
        ),
      ].map((match) => match[0]);
      return [
        ...new Set([...tokens, ...explicit].map(resolve).filter(Boolean)),
      ].sort((a, b) => a - b);
    };
    const define = (symbol, number) => {
      const key = canonicalSymbol(symbol);
      if (definitions.has(key)) {
        throw new Error(`Duplicate worksheet symbol: ${symbol}`);
      }
      definitions.set(key, number);
    };

    function box({
      kind,
      name,
      symbol = "",
      value,
      note = "",
      symbolic = null,
      substituted = null,
      resultTex = null,
      headingIcon = "",
      aliases = [],
      uses = [],
    }) {
      const number = nextNumber++;
      const refs =
        symbolic === null
          ? dependencies("", uses)
          : dependencies(symbolic, uses);
      for (const key of [symbol, ...aliases].filter(Boolean)) {
        define(key, number);
      }
      const label =
        kind === "input"
          ? "Input"
          : kind === "output"
            ? "Output"
            : "Intermediate result";
      const iconName =
        kind === "input"
          ? "keyboard"
          : kind === "output"
            ? "check-circle"
            : "calculator";
      const heading = `<strong class="step-kind">${label}:</strong> <span class="step-name">${esc(name)}</span>${headingIcon}${kind === "input" ? ` <span class="step-symbol">(${esc(symbol)})</span>` : ""}${kind === "input" || symbolic === null ? ` <span class="step-equals">=</span> <strong class="step-value">${esc(value)}</strong>` : ""}`;
      const formula =
        symbolic === null
          ? ""
          : mathTex(
              `${symbol} = ${symbolic} = ${substituted} = ${resultTex ?? tex(value)}`,
            );
      const refHtml = refs.length
        ? `<span class="step-uses"><span>Uses:</span> ${refs.map((ref) => `<a class="step-ref" href="#step-${ref}" aria-label="Go to step ${ref}">${ref}</a>`).join("")}</span>`
        : "";
      return `<div class="worked-step worked-${kind}" id="step-${number}" tabindex="-1"><div class="step-heading"><span class="step-badge">${icon(iconName)}<span class="step-number">${number}</span></span><span class="step-title">${heading}</span>${refHtml}</div>${formula ? `<div class="formula" data-tex="${esc(formula)}"><code>${esc(formula)}</code></div>` : ""}${note ? `<p>${esc(note)}</p>` : ""}</div>`;
    }

    return {
      group: (name, calculations, note = "", options = {}) => {
        const number = nextNumber++;
        const refs = [
          ...new Set(
            calculations.flatMap((calculation) =>
              dependencies(calculation.symbolic, calculation.uses ?? []),
            ),
          ),
        ].sort((a, b) => a - b);
        for (const calculation of calculations) {
          for (const key of [
            calculation.symbol,
            ...(calculation.aliases ?? []),
          ]) {
            define(key, number);
          }
        }
        const formulas = calculations
          .map((calculation) => {
            const formula = mathTex(
              `${calculation.symbol} = ${calculation.symbolic} = ${calculation.substituted} = ${calculation.resultTex ?? tex(calculation.value)}`,
            );
            return `<div class="formula" data-tex="${esc(formula)}"><code>${esc(formula)}</code></div>`;
          })
          .join("");
        const refHtml = refs.length
          ? `<span class="step-uses"><span>Uses:</span> ${refs.map((ref) => `<a class="step-ref" href="#step-${ref}" aria-label="Go to step ${ref}">${ref}</a>`).join("")}</span>`
          : "";
        return `<div class="worked-step worked-intermediate worked-group" id="step-${number}" tabindex="-1"><div class="step-heading"><span class="step-badge">${icon("calculator")}<span class="step-number">${number}</span></span><span class="step-title"><strong class="step-kind">Intermediate results:</strong> <span class="step-name">${esc(name)}</span></span>${refHtml}</div>${formulas}${note ? `<p>${esc(note)}</p>` : ""}</div>`;
      },
      input: (name, symbol, value, note = "", options = {}) =>
        box({ kind: "input", name, symbol, value, note, ...options }),
      intermediate: (
        name,
        symbol,
        symbolic,
        substituted,
        value,
        note = "",
        options = {},
      ) =>
        box({
          kind: "intermediate",
          name,
          symbol,
          symbolic,
          substituted,
          value,
          note,
          ...options,
        }),
      output: (
        name,
        symbol,
        symbolic,
        substituted,
        value,
        note = "",
        options = {},
      ) =>
        box({
          kind: "output",
          name,
          symbol,
          symbolic,
          substituted,
          value,
          note,
          ...options,
        }),
      statement: (kind, name, value, note = "", options = {}) =>
        box({
          kind: kind === "Output" ? "output" : "intermediate",
          name,
          value,
          note,
          ...options,
        }),
    };
  }

  const section = (title, intro, steps) =>
    `<section><h2>${esc(title)}</h2><p>${esc(intro)}</p>${steps.join("")}</section>`;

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

  function queueingSteps(
    res,
    unit,
    sheet,
    {
      includeInputs = false,
      inputs = null,
      completedItemAliases = [],
      variant = "",
      adjustedInputs = null,
    } = {},
  ) {
    const { input, intermediate, output, statement, group } = sheet;
    const u = unit.slice(0, -1);
    const r = res.returnRates;
    const suffix = variant ? `,${variant}` : "";
    const symbol = (name) => `${name}${suffix}`;
    const steps = [];
    if (includeInputs) {
      steps.push(
        input(
          "new-work arrival rate",
          "λ₀",
          perTime(inputs.arrivalRate, u),
          "New work entering the backlog.",
        ),
        input(
          "PM capacity",
          "μ_PM",
          perTime(inputs.pmCapacity, u),
          "Work PM can process before returns.",
        ),
        input(
          "QA capacity",
          "μ_QA",
          perTime(inputs.qaCapacity, u),
          "Work QA can process before AI adjustment.",
        ),
        input(
          "QA return rate",
          "r_QA",
          pct(inputs.qaDefectPct),
          "QA work returned to the team.",
        ),
        input(
          "clarification return rate",
          "r_PM",
          pct(inputs.teamClarifyPct),
          "Team work returned to PM.",
        ),
        input(
          "release return rate",
          "r_rel",
          pct(inputs.releaseReturnPct),
          "Released work returned to PM.",
        ),
        input(
          "release cadence",
          "C_rel",
          time(inputs.releaseCadence, unit),
          "Elapsed time between releases.",
        ),
        input(
          "member availability",
          "a_team",
          pct(inputs.memberLoadPct),
          "Time actually available for delivery work.",
        ),
        input(
          "backlog projection horizon",
          "H",
          time(inputs.horizonUnits, unit),
        ),
      );
    }
    if (adjustedInputs) {
      steps.push(
        statement(
          "Intermediate result",
          `${variant} queueing inputs`,
          `team service ${time(adjustedInputs.teamUnitTime, unit)} · PM capacity ${perTime(adjustedInputs.pmCapacity, u)} · QA capacity ${perTime(adjustedInputs.qaCapacity, u)}`,
          `Return rates: QA ${pct(adjustedInputs.qaDefectPct)}, clarification ${pct(adjustedInputs.teamClarifyPct)}, release ${pct(adjustedInputs.releaseReturnPct)}. Other inputs are inherited from the baseline above.`,
          { uses: ["λ_0", "C_rel", "a_team", "H"] },
        ),
      );
    }
    steps.push(
      intermediate(
        "probability of passing every gate",
        symbol("p_pass"),
        `(1-r_{PM${suffix}})(1-r_{QA${suffix}})(1-r_{rel${suffix}})`,
        `(${tex(1 - r.pm)})(${tex(1 - r.qa)})(${tex(1 - r.release)})`,
        res.passThroughProb,
        "",
        { resultTex: texProbability(res.passThroughProb) },
      ),
      intermediate(
        "team rework multiplier",
        symbol("M_loop"),
        `1/p_{pass${suffix}}`,
        `1/${tex(res.passThroughProb)}`,
        res.loopMultiplier,
        "Each new item causes this many team visits on average.",
        { resultTex: texMultiplier(res.loopMultiplier) },
      ),
      intermediate(
        "QA rework multiplier",
        symbol("M_QA"),
        `1/((1-r_{QA${suffix}})(1-r_{rel${suffix}}))`,
        `1/((${tex(1 - r.qa)})(${tex(1 - r.release)}))`,
        res.qaLoopMult,
        "",
        { resultTex: texMultiplier(res.qaLoopMult) },
      ),
      intermediate(
        "PM visit multiplier",
        symbol("M_PM"),
        `1+r_{PM${suffix}}M_{loop${suffix}}+r_{rel${suffix}}/(1-r_{rel${suffix}})`,
        `1+${tex(r.pm)}\\times${tex(res.loopMultiplier)}+${tex(r.release)}/${tex(1 - r.release)}`,
        res.pmLoopMult,
        "",
        { resultTex: texMultiplier(res.pmLoopMult) },
      ),
      group("loop-amplified arrival rates", [
        {
          symbol: symbol("λ_PM"),
          symbolic: `λ_0M_{PM${suffix}}`,
          substituted: `${tex(res.arrivalRate)}\\times${tex(res.pmLoopMult)}`,
          value: res.effPmArrival,
          resultTex: texPerTime(res.effPmArrival, u),
        },
        {
          symbol: symbol("λ_team"),
          symbolic: `λ_0M_{loop${suffix}}`,
          substituted: `${tex(res.arrivalRate)}\\times${tex(res.loopMultiplier)}`,
          value: res.effTeamArrival,
          resultTex: texPerTime(res.effTeamArrival, u),
        },
        {
          symbol: symbol("λ_QA"),
          symbolic: `λ_0M_{QA${suffix}}`,
          substituted: `${tex(res.arrivalRate)}\\times${tex(res.qaLoopMult)}`,
          value: res.effQaArrival,
          resultTex: texPerTime(res.effQaArrival, u),
        },
      ]),
      intermediate(
        "load-adjusted team service time",
        symbol("T_eff"),
        `T_{team${suffix}}/a_{team}`,
        `${tex(res.teamServiceTime * res.memberAvailability)}/${tex(res.memberAvailability)}`,
        res.teamServiceTime,
        "",
        { resultTex: texTime(res.teamServiceTime, unit) },
      ),
      group(
        "stage capacity and service time",
        [
          {
            symbol: symbol("μ_team"),
            symbolic: `1/T_{eff${suffix}}`,
            substituted: `1/${tex(res.teamServiceTime)}`,
            value: 1 / res.teamServiceTime,
            resultTex: texPerTime(1 / res.teamServiceTime, u),
          },
          {
            symbol: symbol("T_PM"),
            symbolic: `1/μ_{PM${suffix}}`,
            substituted: `1/${tex(res.pmCapacity)}`,
            value: res.pmServiceTime,
            resultTex: texTime(res.pmServiceTime, unit),
          },
          {
            symbol: symbol("T_QA"),
            symbolic: `1/μ_{QA${suffix}}`,
            substituted: `1/${tex(res.qaCapacity)}`,
            value: res.qaServiceTime,
            resultTex: texTime(res.qaServiceTime, unit),
          },
        ],
        "Zero PM service time means unlimited capacity.",
      ),
      group("stage utilization", [
        {
          symbol: symbol("ρ_PM"),
          symbolic: `λ_{PM${suffix}}/μ_{PM${suffix}}`,
          substituted: `${tex(res.effPmArrival)}/${tex(res.pmCapacity)}`,
          value: res.pmUtilization,
          resultTex: texUtilization(res.pmUtilization),
        },
        {
          symbol: symbol("ρ_team"),
          symbolic: `λ_{team${suffix}}/μ_{team${suffix}}`,
          substituted: `${tex(res.effTeamArrival)}/${tex(1 / res.teamServiceTime)}`,
          value: res.teamUtilization,
          resultTex: texUtilization(res.teamUtilization),
        },
        {
          symbol: symbol("ρ_QA"),
          symbolic: `λ_{QA${suffix}}/μ_{QA${suffix}}`,
          substituted: `${tex(res.effQaArrival)}/${tex(res.qaCapacity)}`,
          value: res.qaUtilization,
          resultTex: texUtilization(res.qaUtilization),
        },
      ]),
      group("net stage delivery ceilings", [
        {
          symbol: symbol("Cap_PM"),
          symbolic: `μ_{PM${suffix}}/M_{PM${suffix}}`,
          substituted: `${tex(res.pmCapacity)}/${tex(res.pmLoopMult)}`,
          value: res.pmNetCeiling,
          resultTex: texPerTime(res.pmNetCeiling, u),
        },
        {
          symbol: symbol("Cap_team"),
          symbolic: `μ_{team${suffix}}/M_{loop${suffix}}`,
          substituted: `${tex(1 / res.teamServiceTime)}/${tex(res.loopMultiplier)}`,
          value: res.teamNetCeiling,
          resultTex: texPerTime(res.teamNetCeiling, u),
        },
        {
          symbol: symbol("Cap_QA"),
          symbolic: `μ_{QA${suffix}}/M_{QA${suffix}}`,
          substituted: `${tex(1 / res.qaServiceTime)}/${tex(res.qaLoopMult)}`,
          value: res.qaNetCeiling,
          resultTex: texPerTime(res.qaNetCeiling, u),
        },
      ]),
      output(
        "maximum sustainable throughput",
        symbol("Throughput_max"),
        `\\min(Cap_{PM${suffix}},Cap_{team${suffix}},Cap_{QA${suffix}})`,
        `\\min(${tex(res.pmNetCeiling)},${tex(res.teamNetCeiling)},${tex(res.qaNetCeiling)})`,
        res.systemMaxThroughput,
        "",
        { resultTex: texPerTime(res.systemMaxThroughput, u) },
      ),
      output(
        "actual delivered throughput",
        symbol("Throughput_actual"),
        `\\min(λ_0,Throughput_{max${suffix}})`,
        `\\min(${tex(res.arrivalRate)},${tex(res.systemMaxThroughput)})`,
        res.actualDeliveredThroughput,
        "",
        { resultTex: texPerTime(res.actualDeliveredThroughput, u) },
      ),
      statement(
        "Output",
        "bottleneck",
        res.bottleneckStage,
        "The stage with the highest utilization; it caps the whole system's throughput.",
      ),
      statement(
        "Output",
        "queue stability",
        res.systemUnstable
          ? "Overloaded — backlog grows without bound"
          : "Stable — every stage is below 100% utilization",
      ),
      intermediate(
        "release batch size",
        symbol("B"),
        `\\max(1,Throughput_{actual${suffix}}C_{rel})`,
        `\\max(1,${tex(res.actualDeliveredThroughput)}\\times${tex(res.releaseCadence)})`,
        res.releaseBatchSize,
        "Items grouped per release; at least one.",
        { resultTex: texItems(res.releaseBatchSize) },
      ),
      intermediate(
        "batch variability factor",
        symbol("Φ_B"),
        `(1+B${suffix})/2`,
        `(1+${tex(res.releaseBatchSize)})/2`,
        res.batchVariabilityFactor,
        "An M^[X]/M/1 approximation, not an exact result.",
        { resultTex: texMultiplier(res.batchVariabilityFactor) },
      ),
    );

    const effTeamCapacity = 1 / res.teamServiceTime;
    const actualPmOutflow = Math.min(res.effPmArrival, res.pmCapacity);
    const actualTeamOutflow = Math.min(res.effTeamArrival, effTeamCapacity);
    const stages = [
      [
        "PM",
        "pm",
        res.pmLoopMult,
        res.pmServiceTime,
        res.pmUtilization,
        res.pmQueueWait,
        res.pmExcessUnitsPerTime,
        res.effPmArrival,
        res.pmCapacity,
      ],
      [
        "team",
        "team",
        res.loopMultiplier,
        res.teamServiceTime,
        res.teamUtilization,
        res.teamQueueWait,
        res.teamExcessUnitsPerTime,
        actualPmOutflow,
        effTeamCapacity,
      ],
      [
        "QA",
        "QA",
        res.qaLoopMult,
        res.qaServiceTime,
        res.qaUtilization,
        res.qaQueueWait,
        res.qaExcessUnitsPerTime,
        actualTeamOutflow * (1 - res.returnRates.pm),
        res.qaCapacity,
      ],
    ];
    steps.push(
      group(
        "steady-state queue waits by stage",
        stages.map(([name, key, loops, service, rho, wait]) => {
          const stable = rho < 1;
          return {
            symbol: symbol(`W_{q,${key}}`),
            symbolic: stable
              ? `M_{${key}${suffix}}T_{${key === "team" ? `eff${suffix}` : `${key}${suffix}`}}Φ_{B${suffix}}ρ_{${key}${suffix}}/(1-ρ_{${key}${suffix}})`
              : `\\infty\\text{ because }ρ_{${key}${suffix}}\\ge1`,
            substituted: stable
              ? `${tex(loops)}\\times${tex(service)}\\times${tex(res.batchVariabilityFactor)}\\times${tex(rho)}/${tex(1 - rho)}`
              : `ρ_{${key}${suffix}}=${tex(rho)}\\ge1`,
            value: wait,
            resultTex: texTime(wait, unit),
          };
        }),
        "No finite steady-state wait exists when utilization is at least 100%.",
      ),
      group(
        "backlog change by stage",
        stages.map(([, key, , , , , excess, inflow, capacity]) => {
          const inflowTex =
            key === "pm"
              ? `λ_{PM${suffix}}`
              : key === "team"
                ? `\\min(λ_{team${suffix}},μ_{PM${suffix}})`
                : `\\min(λ_{team${suffix}},μ_{team${suffix}})(1-r_{PM${suffix}})`;
          const capacityTex =
            key === "pm"
              ? `μ_{PM${suffix}}`
              : key === "team"
                ? `μ_{team${suffix}}`
                : `μ_{QA${suffix}}`;
          return {
            symbol: symbol(`ΔQ_${key}`),
            symbolic: `${inflowTex}-${capacityTex}`,
            substituted: `${tex(inflow)}-${tex(capacity)}`,
            value: excess,
            resultTex: texPerTime(excess, u),
          };
        }),
        "Signed net change: positive when the stage's queue grows, negative when it drains. Upstream throttling prevents double counting.",
      ),
    );
    steps.push(
      output(
        "total average queue wait",
        symbol("W_q"),
        `W_{q,PM${suffix}}+W_{q,team${suffix}}+W_{q,QA${suffix}}`,
        `${tex(res.pmQueueWait)}+${tex(res.teamQueueWait)}+${tex(res.qaQueueWait)}`,
        res.totalAvgWaitTime,
        "",
        {
          resultTex: texTime(res.totalAvgWaitTime, unit),
          headingIcon: moodIcon(
            ...waitMood(res.totalAvgWaitTime, res.onePassTime),
          ),
        },
      ),
      output(
        "total backlog change rate",
        symbol("ΔQ"),
        `ΔQ_{PM${suffix}}+ΔQ_{team${suffix}}+ΔQ_{QA${suffix}}`,
        `${tex(res.pmExcessUnitsPerTime)}+${tex(res.teamExcessUnitsPerTime)}+${tex(res.qaExcessUnitsPerTime)}`,
        res.totalBacklogGrowthPerTime,
        "",
        {
          resultTex: texPerTime(res.totalBacklogGrowthPerTime, u),
          headingIcon: moodIcon(...backlogMood(res.totalBacklogGrowthPerTime)),
        },
      ),
      output(
        "net extra work-time per time unit",
        symbol("ΔW"),
        `ΔQ_{PM${suffix}}T_{PM${suffix}}+ΔQ_{team${suffix}}T_{eff${suffix}}+ΔQ_{QA${suffix}}T_{QA${suffix}}`,
        `${tex(res.pmExcessUnitsPerTime)}\\times${tex(res.pmServiceTime)}+${tex(res.teamExcessUnitsPerTime)}\\times${tex(res.teamServiceTime)}+${tex(res.qaExcessUnitsPerTime)}\\times${tex(res.qaServiceTime)}`,
        res.extraWorkTimePerTimeUnit,
        "Signed: positive when work piles up, negative when the backlog drains.",
        { resultTex: texTimePerTime(res.extraWorkTimePerTimeUnit, unit) },
      ),
      output(
        "net backlog change over the horizon",
        symbol("Q_H"),
        `HΔQ${suffix}`,
        `${tex(res.horizonUnits)}\\times${tex(res.totalBacklogGrowthPerTime)}`,
        res.additionalBacklogInHorizon,
        "Signed: positive means the backlog grows, negative means it drains.",
        { resultTex: texWorkUnits(res.additionalBacklogInHorizon) },
      ),
      group("ideal one-piece-flow comparison", [
        {
          symbol: symbol("ρ_ideal"),
          symbolic: `\\min(0.98,λ_0/μ_{team${suffix}})`,
          substituted: `\\min(0.98,${tex(res.arrivalRate)}/${tex(1 / res.teamServiceTime)})`,
          value: res.idealRhoTeam,
          resultTex: texUtilization(res.idealRhoTeam),
        },
        {
          symbol: symbol("W_ideal"),
          symbolic: `T_{eff${suffix}}ρ_{ideal${suffix}}/(1-ρ_{ideal${suffix}})`,
          substituted: `${tex(res.teamServiceTime)}\\times${tex(res.idealRhoTeam)}/${tex(1 - res.idealRhoTeam)}`,
          value: res.idealWaitTime,
          resultTex: texTime(res.idealWaitTime, unit),
        },
      ]),
      output(
        "additional wait versus ideal flow",
        "W_extra" + suffix,
        `\\max(0,W_{q${suffix}}-W_{ideal${suffix}})`,
        `\\max(0,${tex(res.totalAvgWaitTime)}-${tex(res.idealWaitTime)})`,
        res.waitTimeIncreasePerUnit,
        "",
        { resultTex: texTime(res.waitTimeIncreasePerUnit, unit) },
      ),
      group(
        "active processing and modeled lead time",
        [
          {
            symbol: symbol("T_onePass"),
            symbolic: `T_{PM${suffix}}+T_{eff${suffix}}+T_{QA${suffix}}`,
            substituted: `${tex(res.pmServiceTime)}+${tex(res.teamServiceTime)}+${tex(res.qaServiceTime)}`,
            value: res.onePassTime,
            resultTex: texTime(res.onePassTime, unit),
          },
          {
            symbol: symbol("T_touch"),
            symbolic: `M_{PM${suffix}}T_{PM${suffix}}+M_{loop${suffix}}T_{eff${suffix}}+M_{QA${suffix}}T_{QA${suffix}}`,
            substituted: `${tex(res.pmLoopMult)}\\times${tex(res.pmServiceTime)}+${tex(res.loopMultiplier)}\\times${tex(res.teamServiceTime)}+${tex(res.qaLoopMult)}\\times${tex(res.qaServiceTime)}`,
            value: res.touchTimePerUnit,
            resultTex: texTime(res.touchTimePerUnit, unit),
          },
          {
            symbol: symbol("L_model"),
            symbolic: `T_{touch${suffix}}+W_{q${suffix}}`,
            substituted: `${tex(res.touchTimePerUnit)}+${tex(res.totalAvgWaitTime)}`,
            value: res.modeledLeadTimePerUnit,
            resultTex: texTime(res.modeledLeadTimePerUnit, unit),
          },
          {
            symbol: symbol("T_delivery"),
            symbolic: `M_{loop${suffix}}T_{eff${suffix}}+M_{QA${suffix}}T_{QA${suffix}}`,
            substituted: `${tex(res.loopMultiplier)}\\times${tex(res.teamServiceTime)}+${tex(res.qaLoopMult)}\\times${tex(res.qaServiceTime)}`,
            value: res.deliveryTouchTime,
            resultTex: texTime(res.deliveryTouchTime, unit),
          },
        ],
        "One-pass processing, loop-amplified processing, and elapsed-time denominators.",
      ),
      statement(
        "Intermediate result",
        "lead-time calibration basis",
        res.flowEfficiencyBasis === "team-measured"
          ? `measured DORA lead time ${time(res.measuredLeadTime, unit)}`
          : "modeled lead time; no DORA measurement",
        "Measured time calibrates the denominator; it is not added again to service time.",
      ),
      output(
        "completed-item lead time",
        symbol("L_item"),
        `L_{measured}\\ if\\ known,\\ otherwise\\ L_{model${suffix}};\\ if\\ infinite,\\ T_{touch${suffix}}`,
        `${tex(res.leadTimePerUnit)}`,
        res.completedItemLeadTime,
        "An unstable steady-state queue does not mean completed items waited forever.",
        {
          aliases: completedItemAliases,
          resultTex: texTime(res.completedItemLeadTime, unit),
        },
      ),
      output(
        "completed-item flow efficiency",
        symbol("FlowEff_item"),
        `\\min(100\\%,T_{onePass${suffix}}/L_{item${suffix}}\\times100\\%)`,
        `\\min(100\\%,${tex(res.onePassTime)}/${tex(res.completedItemLeadTime)}\\times100\\%)`,
        res.flowEfficiencyPct,
        "",
        {
          resultTex: texPercentResult(res.flowEfficiencyPct),
          headingIcon: moodIcon(...flowEfficiencyMood(res.flowEfficiencyPct)),
        },
      ),
    );
    return steps;
  }

  function amdahlSteps(inputs, derived, sheet) {
    const { input, intermediate, output, statement } = sheet;
    const { T1, P, N, prod, sync, unit, components, idealSpeedup, best } =
      derived;
    const { seqTime, parTime, syncTime, totalTime, speedup } = components;
    const steps = [
      input(
        "solo baseline effort",
        "T₁",
        time(T1, unit),
        "One person at 100% productivity with zero meetings.",
      ),
      input(
        "parallelizable proportion",
        "P",
        pct(P * 100),
        `${pct((1 - P) * 100)} remains sequential and cannot be accelerated by headcount.`,
      ),
      input("team size", "N", `${N} people`),
      input(
        "individual productivity",
        "prod",
        pct(prod * 100),
        "Relative to the 100% solo baseline.",
      ),
      input(
        "sync overhead per added person",
        "sync",
        pct(sync * 100),
        "Fraction of solo effort added per extra teammate.",
      ),
      input(
        "PM intake-to-deploy lead time",
        "L_PM",
        inputs.pmLeadTimeKnown ? time(inputs.pmLeadTime, unit) : "Unknown",
        "Optional elapsed calendar measurement, including waiting.",
      ),
      input(
        "DORA team-start-to-deploy lead time",
        "L_team",
        inputs.teamLeadTimeKnown ? time(inputs.teamLeadTime, unit) : "Unknown",
        "Optional measurement beginning when delivery work starts.",
      ),
      intermediate(
        "sequential time",
        "T_seq",
        "T_1(1-P)",
        `${tex(T1)}(1-${tex(P)})`,
        seqTime,
        "",
        { resultTex: texTime(seqTime, unit) },
      ),
      intermediate(
        "parallel time",
        "T_par",
        "T_1P/(N\\cdot prod)",
        `${tex(T1)}\\times${tex(P)}/(${N}\\times${tex(prod)})`,
        parTime,
        "",
        { resultTex: texTime(parTime, unit) },
      ),
      intermediate(
        "sync time",
        "T_sync",
        "T_1\\cdot sync(N-1)",
        `${tex(T1)}\\times${tex(sync)}(${N}-1)`,
        syncTime,
        "",
        { resultTex: texTime(syncTime, unit) },
      ),
      output(
        "projected team time",
        "T_total",
        "T_{seq}+T_{par}+T_{sync}",
        `${tex(seqTime)}+${tex(parTime)}+${tex(syncTime)}`,
        totalTime,
        "Active team service time, not measured end-to-end lead time.",
        { aliases: ["T_team"], resultTex: texTime(totalTime, unit) },
      ),
      output(
        "effective speedup",
        "S",
        "T_1/T_{total}",
        `${tex(T1)}/${tex(totalTime)}`,
        speedup,
        "",
        { resultTex: texTimes(speedup), headingIcon: speedupIcon(speedup) },
      ),
      output(
        "ideal Amdahl speedup",
        "S_ideal",
        "1/(1-P+P/N)",
        `1/(1-${tex(P)}+${tex(P)}/${N})`,
        idealSpeedup,
        "No meetings and full individual productivity.",
        { resultTex: texTimes(idealSpeedup) },
      ),
      output(
        "resource efficiency",
        "η",
        "S/N\\times100\\%",
        `${tex(speedup)}/${N}\\times100\\%`,
        derived.netEfficiency,
        "Output per person relative to the solo baseline.",
        { resultTex: texPercentResult(derived.netEfficiency) },
      ),
      intermediate(
        "elapsed-time denominator",
        "L_elapsed",
        "\\max(L_{measured},T_{total})",
        `\\max(${tex(derived.measuredLeadTime ?? totalTime)},${tex(totalTime)})`,
        derived.elapsedTime,
        derived.measuredLeadTime === null
          ? "No measurement, so this is a team-only modeled estimate."
          : "Measured lead time calibrates rather than adds waiting.",
        { resultTex: texTime(derived.elapsedTime, unit) },
      ),
      output(
        "flow efficiency",
        "FlowEff",
        "\\min(100\\%,T_1/L_{elapsed}\\times100\\%)",
        `\\min(100\\%,${tex(T1)}/${tex(derived.elapsedTime)}\\times100\\%)`,
        derived.flowEff,
        "",
        {
          resultTex: texPercentResult(derived.flowEff),
          headingIcon: moodIcon(...flowEfficiencyMood(derived.flowEff)),
        },
      ),
      intermediate(
        "extra person-effort",
        "E_extra",
        "N T_{total}-T_1",
        `${N}\\times${tex(totalTime)}-${tex(T1)}`,
        derived.extraLabor,
        "",
        { resultTex: texPersonTime(derived.extraLabor, unit) },
      ),
      intermediate(
        "calendar time saved",
        "D_saved",
        "T_1-T_{total}",
        `${tex(T1)}-${tex(totalTime)}`,
        derived.daysSaved,
        "",
        { resultTex: texTime(derived.daysSaved, unit) },
      ),
    ];
    if (derived.daysSaved > 0) {
      steps.push(
        output(
          "extra person-days per day saved",
          "Cost_day",
          "E_{extra}/D_{saved}",
          `${tex(derived.extraLabor)}/${tex(derived.daysSaved)}`,
          derived.extraLabor / derived.daysSaved,
          "Labor cost per calendar day saved.",
          {
            resultTex: texPersonTimePerTime(
              derived.extraLabor / derived.daysSaved,
              unit,
            ),
          },
        ),
      );
    } else {
      steps.push(
        statement(
          "Output",
          "extra person-days per day saved",
          "no time saved",
          "The ratio is only reported when calendar time saved is positive.",
        ),
      );
    }
    steps.push(
      statement(
        "Output",
        "optimal team size",
        sync === 0
          ? "Unbounded (No Sync)"
          : `${best.bestN} ${best.bestN === 1 ? "person" : "people"}`,
        `Exhaustive search of N = 1…1000 minimizes T_total. Fastest result: ${time(best.bestRes.totalTime, unit)} at ${n(best.bestRes.speedup)}× speedup.`,
      ),
      statement(
        "Output",
        "Amdahl ceiling as N approaches infinity",
        `${n(1 / (1 - P))}×`,
        `1/(1−P) = 1/${n(1 - P)}; the sequential fraction caps speedup.`,
      ),
    );
    return steps;
  }

  function aiSteps(inputs, res, sheet) {
    const { input, intermediate, output, statement, group } = sheet;
    const unit = inputs.unit;
    const c = res.aiTimeComponents;
    const deliveredSpeedup = res.actualDeliveredThroughput / inputs.arrivalRate;
    return [
      input(
        "team AI boost",
        "A_team",
        `${n(inputs.aiBoost)}×`,
        "Acceleration of coding work.",
      ),
      input(
        "QA AI boost",
        "A_QA",
        `${n(inputs.qaAiBoost)}×`,
        "Acceleration of test generation and triage.",
      ),
      input(
        "PM AI boost",
        "A_PM",
        `${n(inputs.pmAiBoost)}×`,
        "Acceleration of specification and story splitting.",
      ),
      input(
        "defect drift per unmatched AI multiplier",
        "drift",
        "3 percentage points",
        "Modeling assumption: unreviewed AI output increases defects.",
      ),
      group("AI team-time components", [
        {
          symbol: "T_seq,AI",
          symbolic: "T_1(1-P)/(1+0.15(A_{team}-1))",
          substituted: `${tex(inputs.soloTime)}(1-${tex(inputs.parallel / 100)})/(1+0.15(${tex(inputs.aiBoost)}-1))`,
          value: c.seqTime,
          resultTex: texTime(c.seqTime, unit),
        },
        {
          symbol: "T_par,AI",
          symbolic: "T_1P/(N\\cdot prod\\cdot A_{team})",
          substituted: `${tex(inputs.soloTime)}\\times${tex(inputs.parallel / 100)}/(${inputs.team}\\times${tex(inputs.prod / 100)}\\times${tex(inputs.aiBoost)})`,
          value: c.parTime,
          resultTex: texTime(c.parTime, unit),
        },
        {
          symbol: "T_sync,AI",
          symbolic: "T_1\\cdot sync(N-1)",
          substituted: `${tex(inputs.soloTime)}\\times${tex(inputs.sync / 100)}(${inputs.team}-1)`,
          value: c.syncTime,
          resultTex: texTime(c.syncTime, unit),
        },
      ]),
      output(
        "AI-boosted team time",
        "T_team,AI",
        "T_{seq,AI}+T_{par,AI}+T_{sync,AI}",
        `${tex(c.seqTime)}+${tex(c.parTime)}+${tex(c.syncTime)}`,
        res.aiTeamUnitTime,
        "",
        { resultTex: texTime(res.aiTeamUnitTime, unit) },
      ),
      intermediate(
        "effective QA capacity",
        "μ_QA,AI",
        "μ_{QA}A_{QA}",
        `${tex(inputs.qaCapacity)}\\times${tex(inputs.qaAiBoost)}`,
        res.effectiveQaCapacity,
        "",
        { resultTex: texPerTime(res.effectiveQaCapacity, unit.slice(0, -1)) },
      ),
      intermediate(
        "effective PM capacity",
        "μ_PM,AI",
        "μ_{PM}A_{PM}",
        `${tex(inputs.pmCapacity)}\\times${tex(inputs.pmAiBoost)}`,
        res.effectivePmCapacity,
        "",
        { resultTex: texPerTime(res.effectivePmCapacity, unit.slice(0, -1)) },
      ),
      intermediate(
        "unmatched team-AI gap",
        "Gap_AI",
        "\\max(0,A_{team}-A_{QA})",
        `\\max(0,${tex(inputs.aiBoost)}-${tex(inputs.qaAiBoost)})`,
        res.netAiGap,
        "",
        { resultTex: texTimes(res.netAiGap) },
      ),
      intermediate(
        "AI-drifted QA defect rate",
        "r_QA,AI",
        "\\min(95\\%,r_{QA}+drift\\cdot Gap_{AI})",
        `\\min(95\\%,${texPercent(inputs.qaDefectPct)}+3\\times${tex(res.netAiGap)})`,
        res.effectiveQaDefectPct,
        "",
        { resultTex: texPercentResult(res.effectiveQaDefectPct) },
      ),
      ...queueingSteps(res, unit, sheet, {
        variant: "AI",
        adjustedInputs: {
          teamUnitTime: res.aiTeamUnitTime,
          pmCapacity: res.effectivePmCapacity,
          qaCapacity: res.effectiveQaCapacity,
          qaDefectPct: res.effectiveQaDefectPct,
          teamClarifyPct: inputs.teamClarifyPct,
          releaseReturnPct: inputs.releaseReturnPct,
        },
      }),
      output(
        "wasted AI speedup",
        "Wasted_AI",
        "\\max(0,1-Cap_{QA,AI}/Cap_{team,AI})\\times100\\%",
        `\\max(0,1-${tex(res.qaNetCeiling)}/${tex(res.teamNetCeiling)})\\times100\\%`,
        res.wastedAiSpeedupPct,
        res.wastedAiSpeedupPct > 0
          ? "Share of the team's AI speedup that is trapped because QA cannot keep up."
          : "No speedup is trapped; QA keeps up with the team.",
        { resultTex: texPercentResult(res.wastedAiSpeedupPct) },
      ),
      output(
        "delivered speedup",
        "S_delivered",
        "Throughput_{actual,AI}/λ_0",
        `${tex(res.actualDeliveredThroughput)}/${tex(inputs.arrivalRate)}`,
        deliveredSpeedup,
        "End-to-end delivery relative to requested arrivals.",
        { resultTex: texTimes(deliveredSpeedup) },
      ),
    ];
  }

  function teamingSteps(inputs, res, baselineLeadTime, sheet) {
    const { input, intermediate, output, group } = sheet;
    const unit = inputs.unit;
    const m = res.participation;
    const c = res.timeComponents;
    const improvement = baselineLeadTime / res.completedItemLeadTime;
    return [
      input(
        "teaming participation",
        "m",
        pct(inputs.teamingPct),
        "Fraction of work done as one ensemble.",
      ),
      input(
        "whole-stream teaming",
        "wholeStream",
        inputs.wholeStream ? "On" : "Off",
        inputs.wholeStream
          ? "PM, team, and QA work together; separate QA service and handoff loops disappear."
          : "Dev-only teaming; QA remains a downstream stage.",
      ),
      intermediate(
        "mob-effective workers",
        "N_mob",
        "N^{0.72}",
        `${inputs.team}^{0.72}`,
        res.mobEffectiveWorkers,
        "Sub-linear ensemble scaling assumption.",
        { resultTex: texEffectivePeople(res.mobEffectiveWorkers) },
      ),
      intermediate(
        "blended effective workers",
        "N_blend",
        "(1-m)N\\cdot prod+mN_{mob}\\cdot prod",
        `(1-${tex(m)})\\times${inputs.team}\\times${tex(inputs.prod / 100)}+${tex(m)}\\times${tex(res.mobEffectiveWorkers)}\\times${tex(inputs.prod / 100)}`,
        res.blendedWorkers,
        "",
        { resultTex: texEffectivePeople(res.blendedWorkers) },
      ),
      intermediate(
        "effective sync overhead",
        "sync_eff",
        inputs.wholeStream ? "0" : "sync(1-m)^2",
        inputs.wholeStream ? "0" : `${tex(inputs.sync / 100)}(1-${tex(m)})^2`,
        res.effectiveSyncPct / 100,
        "Fraction of solo effort added per extra teammate.",
        { resultTex: texPercentResult(res.effectiveSyncPct) },
      ),
      group("teaming time components", [
        {
          symbol: "T_seq,mob",
          symbolic: "T_1(1-P)/(1+0.15(A_{team}-1))",
          substituted: `${tex(inputs.soloTime)}(1-${tex(inputs.parallel / 100)})/(1+0.15(${tex(inputs.aiBoost)}-1))`,
          value: c.seqTime,
          resultTex: texTime(c.seqTime, unit),
        },
        {
          symbol: "T_par,mob",
          symbolic: "T_1P/(N_{blend}A_{team})",
          substituted: `${tex(inputs.soloTime)}\\times${tex(inputs.parallel / 100)}/(${tex(res.blendedWorkers)}\\times${tex(inputs.aiBoost)})`,
          value: c.parTime,
          resultTex: texTime(c.parTime, unit),
        },
        {
          symbol: "T_sync,mob",
          symbolic: "T_1\\cdot sync_{eff}(N-1)",
          substituted: `${tex(inputs.soloTime)}\\times${tex(res.effectiveSyncPct / 100)}(${inputs.team}-1)`,
          value: c.syncTime,
          resultTex: texTime(c.syncTime, unit),
        },
      ]),
      output(
        "teaming active work per item",
        "T_mob",
        "T_{seq,mob}+T_{par,mob}+T_{sync,mob}",
        `${tex(c.seqTime)}+${tex(c.parTime)}+${tex(c.syncTime)}`,
        res.unitTime,
        "",
        { resultTex: texTime(res.unitTime, unit) },
      ),
      intermediate(
        "AI-drifted base defect rate",
        "r_QA,drift",
        "\\min(95\\%,r_{QA}+3\\max(0,A_{team}-A_{QA}))",
        `\\min(95\\%,${texPercent(inputs.qaDefectPct)}+3\\max(0,${tex(inputs.aiBoost)}-${tex(inputs.qaAiBoost)}))`,
        res.driftedQaDefectPct,
        "",
        { resultTex: texPercentResult(res.driftedQaDefectPct) },
      ),
      intermediate(
        "effective QA defect rate",
        "r_QA,mob",
        inputs.wholeStream ? "0" : "r_{QA,drift}(1-0.65m)",
        inputs.wholeStream
          ? "0"
          : `${texPercent(res.driftedQaDefectPct)}(1-0.65\\times${tex(m)})`,
        res.effectiveQaDefectPct,
        "Live review reduces the defect rate.",
        { resultTex: texPercentResult(res.effectiveQaDefectPct) },
      ),
      intermediate(
        "effective clarification rate",
        "r_PM,mob",
        inputs.wholeStream ? "0" : "r_{PM}(1-0.5m)",
        inputs.wholeStream
          ? "0"
          : `${texPercent(inputs.teamClarifyPct)}(1-0.5\\times${tex(m)})`,
        res.effectiveClarifyPct,
        "",
        { resultTex: texPercentResult(res.effectiveClarifyPct) },
      ),
      intermediate(
        "effective release-return rate",
        "r_rel,mob",
        inputs.wholeStream ? "0" : "r_{rel}(1-0.5m)",
        inputs.wholeStream
          ? "0"
          : `${texPercent(inputs.releaseReturnPct)}(1-0.5\\times${tex(m)})`,
        res.effectiveReleaseReturnPct,
        "",
        { resultTex: texPercentResult(res.effectiveReleaseReturnPct) },
      ),
      ...queueingSteps(res, unit, sheet, {
        variant: "mob",
        adjustedInputs: {
          teamUnitTime: res.unitTime,
          pmCapacity: res.pmCapacity,
          qaCapacity: res.effectiveQaCapacity,
          qaDefectPct: res.effectiveQaDefectPct,
          teamClarifyPct: res.effectiveClarifyPct,
          releaseReturnPct: res.effectiveReleaseReturnPct,
        },
      }),
      output(
        "lead-time improvement versus no teaming",
        "Improvement",
        "L_{item}/L_{item,mob}",
        `${tex(baselineLeadTime)}/${tex(res.completedItemLeadTime)}`,
        improvement,
        "Original baseline without AI or teaming, divided by this scenario. Same representative completed item, including queue waiting.",
        { resultTex: texTimes(improvement) },
      ),
    ];
  }

  function buildWorksheet(inputs) {
    const T1 = Math.max(0.1, inputs.soloTime || 1);
    const P = inputs.parallel / 100;
    const N = inputs.team;
    const prod = inputs.prod / 100;
    const sync = inputs.sync / 100;
    const components = calcTimeComponents(T1, P, N, prod, sync);
    const validLeadTimes = validateLeadTimes(
      inputs.pmLeadTimeKnown ? inputs.pmLeadTime : null,
      inputs.teamLeadTimeKnown ? inputs.teamLeadTime : null,
    );
    const measuredLeadTime = validLeadTimes.valid
      ? inputs.pmLeadTimeKnown
        ? inputs.pmLeadTime
        : inputs.teamLeadTimeKnown
          ? inputs.teamLeadTime
          : null
      : null;
    const elapsedTime = effectiveLeadTime(
      measuredLeadTime,
      components.totalTime,
    );
    const derived = {
      T1,
      P,
      N,
      prod,
      sync,
      unit: inputs.unit,
      components,
      idealSpeedup: calcIdealAmdahl(P, N),
      netEfficiency: resourceEfficiency(components.speedup, N),
      measuredLeadTime,
      elapsedTime,
      flowEff: flowEfficiency(T1, elapsedTime),
      extraLabor: N * components.totalTime - T1,
      daysSaved: T1 - components.totalTime,
      best: findOptimalTeam(T1, P, prod, sync),
    };
    const shared = queueingParams(inputs);
    const queue = calculateQueueingSystem({
      teamUnitTime: components.totalTime,
      ...shared,
    });
    const ai = calculateAiBoostedPipeline({
      T1,
      P,
      N,
      prod,
      sync,
      aiBoost: inputs.aiBoost,
      qaAiBoost: inputs.qaAiBoost,
      pmAiBoost: inputs.pmAiBoost,
      ...shared,
    });
    const teaming = calculateTeamingPipeline({
      T1,
      P,
      N,
      prod,
      sync,
      teamingPct: inputs.teamingPct,
      wholeStreamTeaming: inputs.wholeStream,
      aiBoost: inputs.aiBoost,
      qaAiBoost: inputs.qaAiBoost,
      baseQaDefectPct: inputs.qaDefectPct,
      baseTeamClarifyPct: inputs.teamClarifyPct,
      baseReleaseReturnPct: inputs.releaseReturnPct,
      ...shared,
    });
    return { derived, queue, ai, teaming };
  }

  function renderWorksheet(inputs) {
    const { derived, queue, ai, teaming } = buildWorksheet(inputs);
    const sheet = createStepRenderer();
    return `<header><h1>Team scalability: worked-out calculation sheet<button type="button" class="article-close" id="articleCloseBtn" aria-label="Back to calculator" title="Back to calculator"><iconify-icon icon="tabler:x" noobserver aria-hidden="true"></iconify-icon></button></h1><p>Every input, intermediate result, and output for the current configuration. Time values use ${esc(inputs.unit)}; rates use work units per ${esc(inputs.unit.slice(0, -1))}. Numbered “Uses” links trace every formula back to its inputs.</p><p>Formulas are models, not forecasts. Queue waits use steady-state approximations; completed-item metrics remain separate when a queue is unstable.</p></header>${section("1. Amdahl team scalability", "Solo work splits into sequential, parallel, and coordination time. Adding people helps only until coordination dominates.", amdahlSteps(inputs, derived, sheet))}${section("2. Value-stream queueing", "Rework multiplies visits. Release batches amplify waiting. Utilization at or above 100% makes a queue unstable.", queueingSteps(queue, inputs.unit, sheet, { includeInputs: true, inputs }))}${section("3. AI-boosted delivery", "What-if scenario: AI compresses active work, but downstream capacity and review quality can trap the speedup. Its adjusted inputs feed the derivation below in order.", aiSteps(inputs, ai, sheet))}${section("4. Teaming and mob programming", "Independent what-if scenario: teaming adjusts the original baseline, with the selected AI boosts retained. Its improvement compares with the original no-AI, no-teaming baseline, not the preceding AI scenario.", teamingSteps(inputs, teaming, queue.completedItemLeadTime, sheet))}<footer><p>Model notes: the batch factor is an approximation; the 0.72 mob exponent, AI defect drift, and AI sequential compression are modeling assumptions. Measured lead times calibrate elapsed-time denominators and are never added again to active service time.</p></footer>`;
  }

  function mountWorksheet(article, inputs) {
    article.innerHTML = renderWorksheet(inputs);
    if (globalThis.temml?.render) {
      for (const element of article.querySelectorAll("[data-tex]")) {
        try {
          globalThis.temml.render(element.dataset.tex, element, {
            displayMode: true,
            throwOnError: true,
            trust: false,
          });
        } catch {
          // The visible TeX fallback remains available if the CDN is blocked or
          // a browser cannot render a particular expression.
        }
      }
    }
  }

  Object.assign(TC, {
    formatNumber,
    buildWorksheet,
    renderWorksheet,
    mountWorksheet,
  });
})();
