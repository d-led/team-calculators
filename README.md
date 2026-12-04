<!--
SPDX-FileCopyrightText: 2026 Team Calculators contributors

SPDX-License-Identifier: Unlicense
-->

# Amdahl's Law & Team Scalability Calculator

A single-page calculator that estimates how long a project takes as you add people, using [Amdahl's Law](https://en.wikipedia.org/wiki/Amdahl%27s_law) plus a coordination-overhead penalty.

## The model

The calculator splits a solo baseline effort $T_1$ into three components and sums them.

### Sequential time

A fraction of the work is strictly sequential and cannot be parallelized:

$$T_{seq} = T_1 \cdot (1 - P)$$

where $P$ is the parallelizable proportion of the work.

### Parallel time

The parallelizable portion is divided across $N$ people, each working at an individual productivity rate $prod$:

$$T_{par} = T_1 \cdot \frac{P}{N \cdot prod}$$

### Sync overhead

Coordination drag scales linearly with each additional teammate, as a fraction $sync$ of the baseline (the UI input is a percentage, divided by 100 before use):

$$T_{sync} = T_1 \cdot sync \cdot (N - 1)$$

### Total time and speedup

$$T_{total} = T_{seq} + T_{par} + T_{sync}$$

$$S = \frac{T_1}{T_{total}}$$

### Net team efficiency

The effective output per person:

$$\eta = \frac{S}{N} \times 100\%$$

Two distinct efficiency measures are shown:

- **Flow efficiency** — value-added solo effort ÷ elapsed calendar time. When PM intake-to-deploy lead time $L_{pm}$ is known, the primary metric is $T_1 / \max(L_{pm}, T_{total})$. If only DORA team-start-to-deploy lead time $L_{team}$ is known, that measurement is used instead. If both are unknown, the UI explicitly labels the fallback $T_1 / T_{total}$ as a **team-only modeled estimate**, not an end-to-end measurement.
- **Resource efficiency** — output per person ($S / N$), i.e. how much each person contributes.

The two measured clocks have different commitment points: PM intake or backlog commitment versus the start of delivery-team work. The UI enforces $L_{team} \le L_{pm}$ by automatically raising PM lead time when DORA team lead time exceeds it. Equal values trigger a warning that no upstream PM time remains and should be checked against calculated PM throughput. Both are **Unknown by default and after Reset to defaults**, inside a collapsed optional disclosure. Their preserved benchmark values are $L_{pm}=12$ weeks and $L_{team}=4$ weeks. These are illustrative values, not universal industry constants. **Mark both lead times unknown** also disables their influence while preserving the entered values.

A measured lead time calibrates the elapsed-time denominator; it is **not** added to Amdahl service time or queue wait, which would double-count waiting. The $\max$ guard prevents a measurement shorter than modeled active work from producing physically impossible efficiency above 100%.

The AI-boosted and teaming calculators additionally report **flow efficiency of a representative completed work item** — that item's single-pass active processing time ÷ its own elapsed time after entering active delivery. This is not an average of item or stage percentages. Upstream idea intake and backlog age are excluded. DORA team-start flow efficiency is shown separately as active team service time ÷ measured DORA lead time, or ÷ modeled completed team cycle time when DORA is unknown:

$$\text{FlowEff}_{e2e} = \frac{T_{onePass}}{L_{unit}} \times 100\%$$

where $T_{onePass}$ is the sum of the three stages' service times for one pass. For a stable pipeline without a measurement, $L_{unit} = T_{touch} + W_q$: loop-amplified active processing plus steady-state queue wait. A known DORA measurement calibrates the completed-item denominator without adding upstream intake age. If the queue is unstable, $W_q=\infty$ describes the **steady-state queue only**, not items that completed. In that case, unmeasured completed-item lead time falls back to $T_{touch}$ and is explicitly labeled as an active-processing estimate; measured completed-item lead time takes precedence. Delivered throughput and queue stability remain separate outputs. It is computed inside `calculateQueueingSystem(...)` in [`public/queueing.js`](public/queueing.js).

## Amdahl's Law ceiling

The ideal (no-overhead) speedup is:

$$S_{ideal}(N) = \frac{1}{(1 - P) + \frac{P}{N}}$$

As $N \to \infty$, speedup is capped by the sequential bottleneck:

$$\lim_{N \to \infty} S_{ideal}(N) = \frac{1}{1 - P}$$

For example, with $P = 0.70$, the ceiling is $\frac{1}{0.30} \approx 3.33\times$.

## Code reference

The formulas above are implemented in [`public/calculator.js`](public/calculator.js) and are the source of truth:

| Formula                                            | Function                                           |
| -------------------------------------------------- | -------------------------------------------------- |
| $S_{ideal}(N)$                                     | `calcIdealAmdahl(P, N)`                            |
| $T_{seq}$, $T_{par}$, $T_{sync}$, $T_{total}$, $S$ | `calcTimeComponents(T1, P, N, prod, sync)`         |
| $\eta$                                             | `resourceEfficiency(speedup, N)`                   |
| Measured elapsed-time calibration                  | `effectiveLeadTime(measuredLeadTime, modeledTime)` |
| $L_{team} \le L_{pm}$ validation                   | `validateLeadTimes(pmLeadTime, teamLeadTime)`      |
| Optimal team size                                  | `findOptimalTeam(T1, P, prod, sync)`               |

## Queueing theory: PM → Team → QA → Release

A second calculator models the delivery pipeline as a sequential network with
feedback loops, combining [Jackson network](https://en.wikipedia.org/wiki/Jackson_network)
traffic equations with [LeSS queueing theory](https://less.works/less/principles/queueing_theory)
$M^{[X]}/M/1$ batch-variability approximations.

### Inputs

- $T_{team}$ — team time for one work unit at 100% load (from the Amdahl card's `totalTime`).
- $\lambda_0$ — new work units arriving at the backlog per time unit.
- $\mu_{pm}$ — work units PM can process per time unit (∞ = no PM bottleneck).
- $r_{qa}$ — fraction of QA work returned to the team as defects ($0 \le r_{qa} < 1$).
- $r_{pm}$ — fraction of team work returned to PM for clarification ($0 \le r_{pm} < 1$).
- $r_{rel}$ — fraction of released work returned to PM ($0 \le r_{rel} < 1$).
- $\mu_{qa}$ — maximum work units QA can process per time unit.
- $C_{rel}$ — release cadence (time units per release), in the same time unit as $\lambda_0$.
- $a_{team}$ — team-member availability ($0 < a_{team} \le 1$), the fraction of each member's time actually available for work (the "How busy each person is" input).

### Loop amplification (Jackson flow balance)

The probability of a work unit passing all three gates without looping back is:

$$p_{pass} = (1 - r_{pm})(1 - r_{qa})(1 - r_{rel})$$

Rework loops multiply the effective arrival rates hitting the team ($M_{loop}$) and QA ($M_{qa}$) non-linearly:

$$M_{loop} = \frac{1}{p_{pass}}, \qquad M_{qa} = \frac{1}{(1 - r_{qa})(1 - r_{rel})}$$

PM is revisited for each clarification return and each release rejection, so it sees more than $\lambda_0$:

$$M_{pm} = 1 + r_{pm} M_{loop} + \frac{r_{rel}}{1 - r_{rel}}$$

$$\lambda_{pm} = \lambda_0 \cdot M_{pm}, \qquad \lambda_{team} = \lambda_0 \cdot M_{loop}, \qquad \lambda_{qa} = \lambda_0 \cdot M_{qa}$$

### Coupled capacity, utilization & bottleneck

The queueing model is anchored to the Amdahl card's physical capacity ceiling ($\mu_{max} = \frac{1}{T_{team}}$ at 100% availability). After reserving slack via $a_{team}$, the team's effective service time and capacity are:

$$T_{eff} = \frac{T_{team}}{a_{team}}, \qquad \mu_{team} = \frac{1}{T_{eff}} = \frac{a_{team}}{T_{team}}$$

Stage utilizations compare loop-amplified demand against stage capacity:

$$\rho_{pm} = \frac{\lambda_{pm}}{\mu_{pm}}, \qquad \rho_{team} = \frac{\lambda_{team}}{\mu_{team}}, \qquad \rho_{qa} = \frac{\lambda_{qa}}{\mu_{qa}}$$

Each stage has a net sustainable delivery ceiling (maximum new arrivals $\lambda_0$ it can clear):

$$\text{Cap}_{pm,net} = \frac{\mu_{pm}}{M_{pm}}, \qquad \text{Cap}_{team,net} = \frac{\mu_{team}}{M_{loop}}, \qquad \text{Cap}_{qa,net} = \frac{\mu_{qa}}{M_{qa}}$$

The **system bottleneck** is whichever stage has the highest utilization (lowest net ceiling), capping end-to-end delivered throughput at:

$$\text{Throughput}_{max} = \min(\text{Cap}_{pm,net},\ \text{Cap}_{team,net},\ \text{Cap}_{qa,net}), \qquad \text{Throughput}_{actual} = \min(\lambda_0,\ \text{Throughput}_{max})$$

### Release batch size and variability

Infrequent releases group completed items into batches of size $B \ge 1$, amplifying queue waiting time via the batch-variability factor $\Phi_B$ (a standard $M^{[X]}/M/1$ approximation, not an exact result):

$$B = \max(1,\ \text{Throughput}_{actual} \cdot C_{rel}), \qquad \Phi_B = \frac{1 + B}{2}$$

### Backlog change and waiting time

Each stage's net backlog change per time unit is **signed**: positive when its queue grows (demand exceeds capacity), negative when it drains (capacity exceeds demand). Upstream throttling (the $\min$ terms) caps each stage's inflow by what the stage above can actually pass forward, so overloads are not double-counted. A stage with infinite capacity has no queue to grow or drain, so its change is $0$:

$$\Delta Q_{pm} = \lambda_{pm} - \mu_{pm}, \qquad \Delta Q_{team} = \min(\lambda_{team}, \mu_{pm}) - \mu_{team}, \qquad \Delta Q_{qa} = \min(\lambda_{team}, \mu_{team})(1 - r_{pm}) - \mu_{qa}$$

$$\Delta Q = \Delta Q_{pm} + \Delta Q_{team} + \Delta Q_{qa}$$

The UI shows $\Delta Q$ with a sign and a mood icon (a draining backlog is good), and reports the net change over the projection horizon as $H \cdot \Delta Q$ (negative = the backlog shrinks).

In steady state ($\rho < 1$), each item waits in a queue once per loop visit, giving total average queue waiting times:

$$W_{q,pm} = M_{pm} \cdot \frac{1}{\mu_{pm}} \cdot \Phi_B \cdot \frac{\rho_{pm}}{1 - \rho_{pm}}, \qquad W_{q,team} = M_{loop} \cdot T_{eff} \cdot \Phi_B \cdot \frac{\rho_{team}}{1 - \rho_{team}}, \qquad W_{q,qa} = M_{qa} \cdot \frac{1}{\mu_{qa}} \cdot \Phi_B \cdot \frac{\rho_{qa}}{1 - \rho_{qa}}$$

The queueing logic is implemented in [`public/queueing.js`](public/queueing.js) as `calculateQueueingSystem(...)`.

### Utilization vs. waiting time (LeSS curves)

Two charts show how cycle time and throughput respond across capacity utilization $\rho \in [0, 0.98]$, normalized by the pipeline's rework loops and release batching:

$$\frac{CT}{ST_0}(\rho) = M_{loop} \left(1 + \Phi_B \cdot \frac{\rho}{1 - \rho}\right)$$

Flow-adjusted value throughput penalizes raw utilization as queue delay grows (plotted normalized to $0\text{–}100\%$ of its peak):

$$T_{net}(\rho) = \frac{\rho}{1 + w \cdot \left(\frac{CT}{ST_0}(\rho) - 1\right)}$$

where $w$ is a delay-penalty weight (default `0.15`) controlling how strongly queue delay suppresses throughput; its value is a modeling assumption, not a cited empirical constant.

These curves are computed by `generateLeSSQueueingCurves(...)` in [`public/queueing.js`](public/queueing.js) and rendered on two canvases (CT/ST vs. utilization, and throughput vs. utilization) in `main.js`.

## AI-boosted team (Calculator A)

An AI acceleration factor $A_{team} \ge 1$ (default `1.35x`) compresses the
team's parallelizable work, while QA and PM can each be independently boosted by
$A_{qa} \ge 1$ and $A_{pm} \ge 1$ (both default `1.0x`):

$$T_{team,AI} = T_1 \left[ \frac{1-P}{1 + 0.15(A_{team}-1)} + \frac{P}{N \cdot prod \cdot A_{team}} + sync \cdot (N-1) \right]$$

$$\mu_{qa,AI} = \mu_{qa} \cdot A_{qa}, \qquad \mu_{pm,AI} = \mu_{pm} \cdot A_{pm}$$

(The $0.15$ sequential-compression coefficient is a modeling assumption, not a cited empirical constant.)

When team AI outpaces QA AI, unreviewed code drifts the defect rate upward, capped at 95% so the pass-through probability stays positive:

$$r_{qa,eff} = \min\left(0.95,\ r_{qa} + drift \cdot \max(0, A_{team} - A_{qa})\right)$$

The **wasted AI speedup** measures how much team acceleration is trapped
behind the QA bottleneck:

$$\text{wasted} = \max\left(0,\ 1 - \frac{\text{Cap}_{qa,net}}{\text{Cap}_{team,net}}\right) \times 100\%$$

Implemented in [`public/ai-boost.js`](public/ai-boost.js) as
`calculateAiBoostedPipeline(...)`.

## Teaming / mob programming (Calculator B)

Teaming rewires both Amdahl and the queueing network. The participation
fraction $m \in [0,1]$ (default `80%`) blends siloed and mobbed work:

- **Sync overhead drops quadratically:** $sync_{eff} = sync \cdot (1-m)^2$ (and is $0$ in whole-stream mode, where everyone sits in the same room).
- **Sub-linear ensemble scaling:** $N$ people mobbing achieve $\approx N^{0.72}$ effective throughput, blended with the siloed fraction: $N_{blend} = (1-m)\,N\cdot prod + m\,N^{0.72}\cdot prod$.
- **Live review slashes loops** (dev-only mode): the AI-drifted defect rate is reduced by a factor $(1 - 0.65m)$, and the clarification and release-return rates each by $(1 - 0.5m)$:

$$r_{qa,eff} = r_{qa,drift}(1 - 0.65m), \qquad r_{pm,eff} = r_{pm}(1 - 0.5m), \qquad r_{rel,eff} = r_{rel}(1 - 0.5m)$$

  where $r_{qa,drift} = \min(0.95,\ r_{qa} + drift \cdot \max(0, A_{team} - A_{qa}))$ is the AI-drifted base defect rate (see Calculator A). In whole-stream mode all three return rates are set to $0$ (live review eliminates the loops entirely).

Two modes:

- **Dev-only teaming** — QA remains a separate downstream stage.
- **Whole-stream teaming** — PM + Team + QA mob together, eliminating the
  QA handoff queue ($W_{q,qa} \to 0$) and the QA stage's service time
  entirely (QA happens live and concurrently with development, so there is
  no separate QA phase to add on top).

Implemented in [`public/teaming.js`](public/teaming.js) as
`calculateTeamingPipeline(...)`.

## DORA / DevEx optimization

A one-click "Optimize for DORA / DevEx" action computes an elite-practice
alternative while keeping the team size ($N$), solo effort ($T_1$), and
external PM arrival rate ($\lambda_0$) immutable.

Optimized levers (each is a floor or cap applied to the current value, never worsening it):

- **Deployment frequency** → continuous delivery ($C_{rel} \to 1$).
- **Change failure rate** → QA defects capped at 3%, release rollbacks capped at 1.5%.
- **DevEx flow** → parallelizable work raised to a 90% floor, productivity raised to a 125% floor, PM clarification capped at 3%, and sync overhead set to the Amdahl-peak value $P / (N^2 \cdot prod)$ (snapped to 0.5% increments, never above current).
- **PM throughput** → capacity raised to at least 1.4× new demand plus clarification/release-return traffic (never below current), preventing an overloaded upstream queue.
- **Automated QA** → capacity raised to at least 1.4× loop-amplified demand (never below current).
- **Sustainable slack** → member load set to a 78% floor (capped at 85%), which can _lower_ the availability input and thereby increase waits when the current load is below 78%.

Implemented in [`public/dora-optimize.js`](public/dora-optimize.js) as
`optimizeForDoraDevX(...)`, which returns the recommended parameters plus
before/after queueing metrics and deltas (wait-time reduction, lead time,
backlog saved).

## Shareable configuration URLs

Every input change updates the URL fragment as `#config=<base64url JSON>` using `history.replaceState`, so the current configuration can be copied or bookmarked without adding a browser-history entry per slider movement. **Copy share link** copies the current URL with accessible success/failure feedback.

The payload contains only the existing calculator inputs. URL fragments are not sent to the server. On startup or hash navigation, the payload is UTF-8 decoded, JSON parsed, size-limited, and sanitized through the same `sanitizeInputs(...)` boundary as local storage. A valid shared configuration takes precedence over local storage; malformed payloads safely fall back to stored/default inputs. The pure codec lives in [`public/share-url.js`](public/share-url.js).

## Worked-out reader article

The external-link icon opens the current configuration as a worked-out sheet in a new window. Its URL has the form `?article=1#config=<base64url JSON>`: the query selects article mode and the existing hash preserves every input. This is entirely client-side and works on static Pages hosting or by opening [`public/index.html`](public/index.html) directly from disk—there is no server route, rendering step, or configuration endpoint.

The semantic `<article>` labels every input, named intermediate result, and output. Formulas show their symbolic form, substituted values, and result, rendered as MathML with Temml. The article uses a light reader theme and larger Iconify pictograms. In the interactive view, the article is visually clipped and hidden from assistive technology to avoid duplicate content; in article mode, the interactive application is hidden and inert. Browser reader-mode extraction varies by browser, so the dedicated article view is the reliable readable presentation.

The renderer in [`public/article.js`](public/article.js) calls the same pure calculation functions as the interactive UI. It does not scrape metric text or maintain a separate mathematical model. Steps form a linear derivation: every “Uses” link points to an earlier step, and each what-if scenario names its own adjusted inputs and intermediate symbols. Teaming compares with the original no-AI, no-teaming baseline rather than inheriting the AI scenario's PM boost.

## Development

There is no build, bundler, or generated browser asset. The [`public/`](public/) directory is deployed as-is to GitLab Pages and can also be opened through `file://`. Its classic scripts share the `TeamCalculators` namespace and are loaded in dependency order in [`public/index.html`](public/index.html); keep that order when adding a dependency. Unit tests import these same source files for their namespace side effects.

```sh
npm install
npm run dev         # optional HTTP server on port 5173
npm test            # run the Vitest suite
npm run test:coverage  # run tests with istanbul coverage
npm run duplicates  # detect duplicated code with jscpd
npm run crap        # coverage + poly-crap JSON report (fails if any function > 10)
npm run prettier    # format all files
```

The CRAP check requires [poly-crap](https://github.com/drew-simmons/poly-crap),
a standalone binary with no npm runtime dependencies. Install the pinned release
on macOS or Linux:

```sh
curl --proto '=https' --tlsv1.2 -LsSf \
  https://github.com/drew-simmons/poly-crap/releases/download/v0.8.2/poly-crap-installer.sh | sh
```

Tests live in [`test/`](test/) and cover the pure calculation logic in
`public/calculator.js`, `public/queueing.js`, and `public/storage.js`.

## Licensing

This project is released under the [Unlicense](LICENSES/Unlicense.txt) and
follows the [REUSE specification](https://reuse.software/spec/). SPDX headers
cover text files; [`REUSE.toml`](REUSE.toml) covers JSON, lockfiles, and binary
assets. Existing and third-party notices take precedence over the fallback.

Run the setup after adding files to annotate new text files, download a missing
license, and validate the result. It preserves existing SPDX metadata and is
safe to run repeatedly:

```sh
npm run reuse       # set up missing metadata and lint
npm run reuse:lint  # validate without changing files
```

The script uses an installed `reuse` command, `uvx`, or `pipx`. If none is
available, install the tool with `pipx install "reuse[charset-normalizer]"`.
Set `REUSE_COPYRIGHT`, `REUSE_YEAR`, or `REUSE_LICENSE` when running the setup
to override its defaults for newly annotated files. Review the copyright holder
and the provenance of third-party assets before publishing.

## Verification

The formulas in this document were cross-checked symbolically with
[Maxima](https://maxima.sourceforge.io/) (a computer algebra system), including
the Amdahl ceiling $\lim_{N \to \infty} \frac{1}{(1-P) + P/N} = \frac{1}{1-P}$,
the DORA sync-peak derivation $sync = P / (N^2 \cdot prod)$, the teaming
effective-sync reduction $sync(1-m)^2$, the Jackson loop multipliers, the
$M/M/1$ wait-time formula, and the AI-boost team-time expression. All match the
implementation.
