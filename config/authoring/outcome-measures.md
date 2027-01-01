# Outcomes first: routing, the outcome case, run record and proof-of-concept measures

The studio's discipline: judge an agent by the outcome it moves for a team that answers for it, and by what the
credits for that outcome cost — not by the hours it saves.

## 1. Which work becomes a skill, and where it runs

**Qualify the work before choosing a product.** Start with one role, the job that comes back, what starts it and
what the person needs next. A Cowork job combines evidence **or** works through several dependent steps. Name the
rules it applies, the exceptions it flags (missing, stale or conflicting evidence, for example), the result the
person can check against its sources, and who decides what to do with it. The person owns judgement and approval.
Count neither inputs nor outputs: checking exceptions across a weekly extract against policy and drafting a
reasoned reply can qualify. Summarising ten files once need not. A sourced answer in chat can be the right output.

**No skill can be the right answer.** During analysis, when none of the build routes fits, call `save_skills` with `skills: []`
and `qualification: {route, reason, next}`. In `reason`, name the evidence and what it shows or fails to show.
In `next`, give one concrete action in the team's words. Choose exactly one route:

- `chat`: a lookup, summary, rewrite or other ordinary Copilot request. Give a usable prompt in the app or Chat.
- `clarify`: the job, repeat trigger, accessible evidence, rule, exception, reviewer or result is unclear. Ask the
  most useful question, for example for one recent case, including the exception and the accepted output.
- `person`: the work is the decision itself, or needs ownership, cleaner data or a process change first. Name the
  role and action. Only plan preparation if it is a real, separate, checkable job.
- `copilot-studio`: the need is a managed service across a channel, with a governed conversation, system actions,
  routing or escalation for many users. State the channel, controls and hand-off to design with the process owner.
  Volume alone is not a reason. Do not dress up a deterministic flow as an agent: consider ordinary automation first.

This is a recommendation, not a skill, build target or claim that a service exists. Never invent a skill, extra
steps, tools, savings or a demo to fill a quota. For mixed work, plan only the parts that qualify, omit `qualification`
and explain the rest in the findings. Keep the person's own plans; they are not evidence.

**Which part of the work.** Choose the part with the most value for the least build: the work that moves the headline
outcome, that people repeat most, and that the agent can do from sources it can reach today. Do not choose the hardest
part (a live decision, a system nobody can reach, a judgement only an expert makes) when an easier part moves the
outcome as much. Say why this work and route fit in one evidence-based sentence (`why`). List up to three other parts of the work it could take on
instead (`alternatives`), best first, each with its job and why, so the user can choose.

**The conversion test (R5) is about pilot readiness, not whether an illustrative demo can be built.** Check:
- who owns the queue, backlog, spend or deadline (a named person or role);
- what measure moves (cycle time, queue age, send-back rate, external spend, first-time-right rate…);
- by when (a review date or a quarter).

Before the workshop (`pre_workshop`), the user's brief or a selected reference can establish a credible job to
demonstrate on synthetic inputs. It cannot establish how the organisation actually works. If the job qualifies,
plan it even if all three answers are open. Mark proposed roles, measures and periods "to confirm", and turn
the gaps into discovery questions. Do not return `clarify` or `person` just because there is no
confirmation from the organisation, real file, budget owner, measured baseline or review date. Still reject a generic prompt,
an invented workflow or an uncheckable decision. The person who checks a draft is not necessarily the pilot owner.

For work after discovery, require the owner, measure and period as before. With no owner, record the missing
conversion mechanism and ask for the facts. Never turn the user's agreement to a demo into a commitment of the organisation,
or present a proposed test, synthetic example or estimated gain as a measured result.

**Where it runs.** Ask these questions in order, and stop at the first "yes":
1. Is it a repeatable, specialised procedure on the document open in Word, Excel or PowerPoint, without other connections?
   An **Office app skill** (routing `app`).
2. Do many people work on the same records every day, through screens: a form to fill in, a shared list or board, a
   dashboard? Does the work need its own data and roles, not a chat? An **App** (routing `cmr`).
3. Does the same work come back on a schedule, or when something arrives (an email, a Teams message, a file, a
   record), with nobody asking for it each time? An **Autopilot routine** (routing `autopilot`).
4. Does a person delegate the recurring, checkable job above on request? A **Cowork skill** (routing `cowork`).
   Otherwise record the no-skill route.

| Where it runs | Plan it when | What the Studio makes |
|---|---|---|
| Cowork skill (`cowork`, R2) | A person asks for the work. Cowork reconciles evidence or follows linked steps, applies the rules and explains exceptions. A person checks the result and decides. | A skill in the Cowork plugin. |
| Autopilot routine (`autopilot`) | The work runs on its own, on a schedule or when something arrives. An Autopilot is an always-on agent with its own Microsoft Entra agent identity; some operations run on its owner's delegated access. Plan it only when every step that sends, posts, shares or changes something can wait for a named person's approval. | The same plugin skill, written for runs nobody watches: no questions mid-run, approval points, a short summary at the end. It carries a profile: trigger or schedule, what it remembers, approval points, identity and permissions. |
| App (`cmr`) | Many people use the result together, often, through screens. The work needs its own data and roles. | An app package: a brief, a prompt for Cowork's app builder or Copilot Code, and sample data. The app is published to Copilot Managed Runtime, which hosts it with Microsoft Entra sign-in and the tenant's connector policies. |
| Office app skill (`app`) | The whole job is the one document open in Word, Excel or PowerPoint, and the person stays in the app: reviewing a contract against the playbook, applying the house style to a deck. | A skill for Copilot in that app. It has no connections and ships apart from the plugin. |

When a plan could go two ways, choose the simpler one for the people who use it. An app must be built and published;
an Autopilot needs an owner, an identity and approval points; a Cowork skill runs with its requester.

Judgement on data (forecasting, valuation, diagnosis, employment decisions) and a decision a named person must own
(R4) stay with that person. Say what stays with people in the diagnosis.

Route a mixed process step by step (a person's decisions stay with the person), but keep the agent's part of one job
in one skill: a skill runs many steps and tools, so split it only where a part is asked for on its own and reused
elsewhere. If a reviewer could not check the output against its sources, it is not a Cowork task, whatever its
complexity.

## 2. The outcome case

A leader invests to move a KPI the team already answers for, and behind nearly every such KPI there is a revenue, cost
or risk reason. The case says which KPIs, how far the work can move them, the money behind each one and what the agent
will cost — with every number traceable to the evidence, a named source or a stated assumption. Make the money as strong
and as simple as the evidence and the research allow: a KPI with no money is the last resort, not the default.

- **The challenge and the solution.** A sentence or two each, in the team's words: the pain today and what it
  causes (pain points, inefficiencies, risks, gaps), and what the solution does and how the work changes. No KPIs,
  architecture or steps.
- **The team and its constraint.** Name the team that does the work, the leader who holds its budget, and what holds
  it back: **capacity** (it is at capacity, work waits, deadlines slip), **budget** (it buys in help it would rather
  not pay for: agencies, contractors, outsourced work) or neither.
- **Outcomes for the role, 3–6.** KPIs the team answers for and this work moves: on time, right first time, cycle time to
  a deadline, backlog, service levels met, work sent back, external spend, penalties, write-offs, cancellations,
  throughput, retention. Look beyond the evidence to the whole role and industry, with research and the web: the
  evidence usually describes the process and stops short of the outcomes. The link from the work to each KPI must be
  clear and immediate. A KPI that other factors also move is not dropped for that reason: the money it carries is the
  share this work credibly accounts for (see its cash route).
- **One headline outcome**, the KPI movement the team would commit to, with its baseline and target.
- **Why it moves, and how far: the mechanism.** For every KPI, the chain a sceptic can follow from the process problem
  behind today's figure (where the work waits, comes back, is done differently or fails late), through what the
  redesigned work does about it, to the change in the KPI. Size the change from that chain, not as a token improvement:
  - *Share*: the percent of today's shortfall the problem causes. For a rate that should rise (on time 61%) the shortfall is
    the gap to 100 (39 points late; the share is the percent of those late because of the problem). For a rate, time,
    count or spend that should fall (send-back rate 25%, cycle time 10 days), it is the part of today's figure the problem
    causes (the send-backs that are for missing information; the days spent waiting).
  - *Effect*: the percent of that the redesign removes. Where the agent removes a cause outright (information missing at
    the first review, a wait for a lookup, re-keying, a check made late) it is usually high, 60–90%; where the agent
    prepares evidence for a person's judgement it is lower.
  - The target follows: for a rate that should rise, today + shortfall × share × effect; for anything that should fall,
    today × (1 − share × effect). A count that should rise (more orders recovered) depends on demand as well, so its target
    is set, with the reasoning in *why*.
  - Take the share from the evidence where it shows it (the reasons work is returned, where the days go), else from process
    benchmarks; take the effect from what the redesign does to the cause and from what comparable redesigns achieved. A
    movement of a few percent needs a reason as much as a large one does; never manufacture precision the evidence cannot
    carry, and mark each figure's basis.
- **How it is proven and kept.** Name the owner, the measure and the threshold that would trigger action, the evaluation
  cases the skill is checked against (an agent's evaluations are its quality control: they catch a regression before the
  KPI does), what is monitored, and what happens on an exception.
- **A value map for each outcome**, read from the goal down to the KPI:
  - **Goal**: where the money lands (or would land) — Increase Revenue (sales, retention, throughput), Reduce Costs
    (spend and effort that stops) or Manage Risks (errors, breaches, penalties, late or missed commitments).
  - **Strategy**: a few words on the approach, such as "Improve customer retention".
  - **Tactic by enabler**: one sentence of at most 200 characters, "<tactic> by <enabler>", where the enabler is the
    skill, plugin or system that does the work. Name the skill that moves the KPI as well.
  - **KPI**: *lagging* (the business result, slow to show) or *leading* (an early signal that moves first). Include at
    least one leading KPI; the headline is usually lagging.
- **Every KPI has a cash route.** Find the goal where its money lands, then the shortest chain from the KPI to money that
  a sceptical finance director would accept, written as *change in the KPI × how many a year × money for each*. The usual
  routes, strongest first:
  - **Cash**: external spend that stops (agency, contractor or outsourced fees, bought-in overtime). Name the budget line
    that falls, who owns it and when it can change, and keep the saving a planning estimate until it does.
  - **Value, Manage Risks**: penalties, fines, refunds, write-offs and losses avoided: fewer incidents × the cost of each,
    or the chance of the loss × the amount at risk.
  - **Value, Increase Revenue**: margin on extra work done, orders recovered or customers kept: extra items × the margin
    on each (never the revenue), using the win or retention rate the organisation's own figures give.
  - **Value, Reduce Costs**: costs other than people's time that stop: rework shipments, couriers, duplicate licences,
    failure demand that costs real money.
  Take the money for each unit from the organisation's own figures first (its evidence, then its published results: annual
  report, results, regulator filings), then a published benchmark with its source and year (search for it: the organisation's
  results, the regulator, recognised studies), and last a reasoned assumption marked as one. Count the full yearly scale
  the KPI applies to, from the organisation's own volumes, not a sample.
  Prefer margin to revenue and a cautious figure to a bold one. Count each pound once: two outcomes must not claim the same
  money. Only when no believable route exists (the chain needs several leaps, or other factors decide the result) keep the
  outcome as **KPI only** and say why in one sentence; it can still justify the investment. Where the money is a different
  measure from the KPI, add it as its own outcome in money, beside the KPI it comes from.
- **What is at stake.** What a KPI protects but the team does not control alone, as money a year: fees in one mandate,
  revenue behind accounts it helps keep, a penalty exposure. Context only, never added to the benefit: the outcome's own
  money is the part this work credibly protects (the chance of the loss it removes × the exposure). It is money or it
  is words, never a count: the papers, orders or cases a year are the scale of the work, not what is at stake. Some
  exposures cannot be priced honestly, such as the cost to a board of a decision taken late because a paper is missing,
  or taken badly on incomplete information or too little time to review. Say that in words, leave the figure out, and
  the case shows it as not quantified. Never invent a number for it. Money is always in the case currency: convert a
  figure the evidence gives in another currency at a rate you state, or leave the figure out and say it in words, with
  its own currency written in them. A total that the use case protects only in part (a whole product's revenue, say) is
  not what is at stake here; use the part it protects, or say it in words.
- **A risk adjustment on the gains.** Take 15% off every money gain as an allowance for uncertainty, stated as an
  assumption, unless the evidence gives the organisation's own. A loss (a target worse than today) is counted in full.
  Cash and value figures that people see are the figures after it.
- **Time is the means; what it frees is put to work.** Any time the work saves is capacity, and it goes to more of the same
  work or to work the team does not do today. Say which, and name the specific, immediate outcome it drives — more at-risk
  orders recovered, every deadline met, the backlog cleared, a check made that was never made — and let that outcome carry
  money by its own cash route. The hours themselves are never priced, and removing labour is the organisation's decision, never
  claimed: only external spend that stops is cash.
- **Mark every figure honestly.** Evidence: the organisation's own, with the document and an exact quote. Research: a named
  source and year, and the address of the page you actually found it on. Assumption: your reasoning. A believable
  assumption with its reasoning is better than an empty case, but never present one as the organisation's fact.
- **What it will cost.** Copilot Credits follow the work, not the headcount:
  - builders run the heaviest version many times while they build (about 60 runs a month, for about 2 months); early
    adopters test it on their own work (about 20, for about 3 months, after which their runs are part of the team's); the
    team runs the finished, cheaper skill on every item;
  - credits a run, as a low–high range: plan a finished run at about 80–200 credits. One run of a Cowork
    scenario-library skill on the Auto model (one skill, up to 10 sample documents, 2–3 outputs) measured about 100
    credits; a skill that reads much more, writes more outputs or reasons harder sits at the top of the range or above
    it, with the reason in what moves the cost. Plan building and testing at about twice that (about 160–400), as the
    whole job is run many times. Model, context, reasoning depth, tool calls and re-runs move them. Measure it in the
    pilot (what /cost reports) and replace the plan with it;
  - a run is one Cowork task: one session, which is what /cost reports, however many items it works. A skill that
    works a queue or a batch in one session (the morning list, the week's exceptions) reads its instructions, references
    and the queue once, so its run for an item is that item's share of the session (for a long queue, a small part of a
    single run). An item the queue works again in a later session (a chaser, a re-check, a clearance) takes a share of
    that session too, so runs per item counts every session that works the item, plus the separate runs some items need
    (a decision on one item, a re-run). A skill run on one item at a time is priced a run per item;
  - price per credit: USD 0.01 list unless a negotiated price is known.
  Monthly credits = builders × runs × credits a build run + early adopters × runs × credits a build run + items a
  month × runs per item × credits a run. The first year counts building and testing only for their months. Each person's
  monthly credits give a size and spending-policy cap: S up to
  6,000, M up to 20,000, L up to 60,000, XL set by name. A **one-off cost** (enablement, building the workflows) is
  added only where the evidence names one.
- **An app, when the output is one.** When a skill builds an app that is then deployed to people (Cowork's app builder,
  hosted on Copilot Managed Runtime), the app's runtime is billed in Copilot Credits per API call (0.1 a call in Microsoft's
  Copilot Credits licensing guidance), and the Work IQ Tools API calls the app makes are billed per call too (0.1 a call).
  Count users × (runtime calls a month × credits a call + Work IQ calls a month × credits a call). Running a skill in Cowork
  itself, the app builder included, carries no separate Work IQ charge: add no app cost then.
- **The return.** Net benefit in the first year = the benefit after the risk adjustment, less the first year's running cost
  (building and testing for their months, the team and any app for twelve) and any one-off cost; ROI = net benefit ÷ cost;
  payback = the month the running total turns positive, with the
  benefit building evenly over about 3 months of adoption (the ramp) before it reaches its full rate. Quote the
  range between the low and the high cost, and the cautious end first.
- **Complexity.** Low, medium or high for delivering it — integration, change, data, governance and timeline — with
  one sentence on what makes it so. It is delivery effort, never value.
- **The budget.** The centre funds the pilot (builders and early adopters); the business pays for production from
  the owner's budget. Commit to the floor of the range, pay as you go above it, alert at 80% of each group's limit,
  and replace the assumptions with real use after four weeks.
- Present everything as **planning estimates** to be measured; never claim savings as fact.

## 3. The run record every forged skill writes

At the end of every run the skill writes a run record (a sheet in its workbook when it makes one; otherwise a final
section of its document, or the Run record on its "What Cowork did" page):

- run date and time; requester (or schedule owner); skill name and version
- scope and item counts (items processed, outputs drafted, flags raised, items routed to whom)
- sources consulted: each file or record with its location and extraction or as-at date; "not found" sources
- flags by class and severity; checks "not assessed" and why
- reviewer (blank) and reviewer decisions (blank)
- reviewer minutes (blank): time, never priced as money
- credits consumed: blank, "to be entered from the organisation's usage reporting" — never estimated in a run
- credits per item, `credits ÷ items finished`, beside the case's planning range: in a workbook a **live Excel
  formula**, wrapped so it shows blank until its inputs are entered, e.g. `=IF(COUNT(B20,B21)<2,"",B20/B21)`;
  elsewhere the formula in words, left blank to fill in
- the outcome fields that feed the case's KPIs, one per outcome (for example: submitted by the deadline, decided at
  the first forum, sent back, recovered before the slot, cancelled), to track afterwards

## 4. Measures for a proof of concept

A `references/proof-of-concept-measures.md` companion lists 3–6 measures, each with: the measure, its type (lagging or
leading, as the case records it), how the baseline is taken (method and period), the target with the agent, the
decision rule (what result would justify scaling), the data owner and the review date. Always include the headline
outcome and the other KPIs in the case, and credits per item against the planning range; add reviewer minutes per item
as the time that lets the team move the KPI, and the money per unit behind each KPI that carries money, so the cash route
is checked as well as the KPI. Compare the same scope over at least
two cycles before drawing a conclusion. Leading KPIs are read in the first weeks; lagging KPIs prove the outcome.
