# Checking the case and the diagnosis

`review_case` returns the case in figures; `get_workshop` with `include: ["case", "diagnosis"]` returns the same case and the diagnosis behind it. Read both, then report the case as the Studio states it and add a challenge only where a check below finds one. Never restate a figure differently.

## What the case holds

- `outcomes`: each KPI with `baseline`, `target` and `movement` ("60% → 85.5%"); `why` it moves; `share_percent` (how much of today's shortfall the problem the redesign removes is responsible for) and `effect_percent` (how much of that problem the redesign removes); `sizing`, the working ("40% short of 100% × 75% × 85% = 25.5% better"); `target_basis` (`input` when the person typed it, `evidence`, `research` or `assumption`); `money_per_year` and `money_working`; `source`.
- `benefit_per_year`: the money a year once adopted, after the risk adjustment (`risk_adjustment_percent`, usually 15).
- `cost`: the first year (`first_year`, low and high), a month once running, any one-off cost, and `working`. Builders and early adopters count only for their build and test months; the team that runs it counts every month; an app built from a skill counts its Copilot Managed Runtime and Work IQ credits.
- `return`: the first-year net benefit, the ROI and the payback in months, with `working`.
- `open`: KPIs with no money, money missing figures, figures resting on an assumption, movements with no mechanism, and time freed with no stated use.

## The checks

1. **The chain holds for every KPI:** a process problem, what the agent changes, how the work then behaves, the KPI, the business outcome. A KPI whose `why` does not name the problem and the change has no mechanism; say so.
2. **Not timid:** when the redesign removes the main cause of a problem, most of the shortfall that problem causes goes. A movement of a few percent on a KPI the agent works on directly needs a reason; "Size it" on the case (the Studio's With agent tab) derives the target from share and effect.
3. **Not inflated:** a share or an effect of 90% or more needs evidence (observed in the customer's data, or the customer's own statement), not an assumption. A target better than the best published benchmark for the process needs a reason.
4. **The full year:** the yearly scale comes from the customer's own volumes (orders, cases, claims, invoices, filings a year), not from a pilot team.
5. **Money once, and the right money:** the money for each item is margin kept, a fee or penalty avoided, an expected loss or an external spend that stops, never revenue or headcount; no pound is counted under two KPIs; hours saved are never priced.
6. **The cost is honest:** build and test months only for builders and early adopters; the running team every month; an app's runtime credits when the output is an app; the one-off cost only where the evidence names it.
7. **The return:** quote the first-year net benefit and the payback as stated. If the return is negative or the payback beyond a year, say so plainly with the reason (a small team, a low value per item, a high cost) rather than looking for a better number.
8. **What is still open:** each item in `open` is a figure to confirm with the customer or a question for the workshop.

## The diagnosis

Each problem in `diagnosis.problems` has a `kind` (waiting, hand-offs, searching, re-keying, duplicate work, over-processing, information nobody uses, work piling up, rework, a bottleneck, work done too early or too late, inconsistent work, defects found late, incomplete inputs, unnecessary steps), the `steps` it concerns, `evidence` with how firmly it stands, a `cause` (a hypothesis unless the evidence shows it), the `redesign`, the `change` and the `outcomes` it moves.

- **How firm:** `observed` (seen in the evidence) and `statement` (the customer said it) can be presented as findings; `calculated` shows its working; a `hypothesis` or an `assumption` is presented as something to confirm, and its `question` is a question for the workshop.
- **Redesign before automation:** prefer problems the redesign removes or prevents (a step that need not exist, a check moved upstream so the defect never happens) over work that is merely done faster.
- **What stays human:** `human` lists the judgements and approvals people keep; the agent prepares the evidence for them.
- **How it is proven and kept:** `controls` lists the owner, the measure and its threshold, the evaluation cases, the monitoring and what happens on an exception. A case whose KPIs nobody owns or measures is not ready to be presented.

## Reporting it

For the one-minute story, give the outcome to test, an estimate only where supported, and the most important
assumption to check. The operating expense is for work people accept, not the number of prompts or files.
In a pilot, compare similar completed items, including retries and rework: total credits divided by accepted items,
the KPI change and who verified it. Zero accepted items means no unit figure; do not drop failed runs.
Separate one-off setup and build usage from repeat use. No budget commitment, price quote or causal claim from a demo.

Only when the seller asks for the detail, give:

1. The hero KPI: from, to, and why ("85.5% accepted at first review, from 60%: the agent checks every pack against the template before review, which removes most of the send-backs").
2. The money a year, the first-year cost, the net return and the payback.
3. The two or three findings that matter most, each with how firmly the evidence shows it.
4. Your challenge, if a check found one, with what to change in the case (the Studio's With agent tab).
5. What the customer must confirm.
