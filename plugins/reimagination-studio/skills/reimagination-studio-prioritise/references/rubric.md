# The triage rubric

The Skill Harvest framework's triage, for any long list: the use cases people add to a skill register with Launchpad, or the issues
the business units bring to a workshop. The model judges each score with one line of evidence; `scripts/triage.py` does the arithmetic,
so the same scores always give the same decisions and the same top few.

## Qualify the job before scoring

What does one role need to get done repeatedly? What triggers it? A Cowork job compares evidence or follows dependent
steps, applies identifiable rules, flags real exceptions and gives a person a result they can check against the evidence
before they decide. A weekly exception report and one draft reply can qualify. A one-off summary of many files does not.
If the decision itself is the work, leave it with its owner. Only score preparation separately if people actually do it.

For each alternative, put the reason from the source and one next action in `why`. Use the script's existing route
names below, not new codes. A high weighted score is not permission to build a Cowork skill.

## The four scores (1 to 5)

| Score | Weight | 5 | 3 | 1 |
|---|---|---|---|---|
| `value` | 35% | Moves a number an owner reports (cost, revenue, risk, quality, time to serve), for many people, often | A real gain for one team, about monthly | Nice to have, or rare |
| `applicability` | 25% | Many teams or business units could use it as it is | One team, or several with changes | One person's way of working |
| `feasibility` | 25% | Rules written down; data in Microsoft 365 or a ready plugin; no new system | A few gaps, or one connector to a system | Judgement nobody can write down, or systems nobody can reach: 1 parks it |
| `cost` (cost match) | 15% | Cheap to run for what it returns: a skill on files and mail | A connector or a build, in proportion to its value | Costs more to run or build than it returns |

- **Evidence, not impressions.** Each `why` names where it comes from: the item's own words, the organisation's material, a relevant
  example or the submitter's own ratings. A scenario match does not establish access, rules or ownership. Label gaps plainly.
- **A register row starts from the submitter's ratings:** Feasibility rating for `feasibility`; Quality rating, Worth pursuing and
  Times per month for `value`. Adjust them with the evidence and say why.
- **The same work in several business units** is one item: keep the clearest, give the others `merge_into` its id, and let the kept
  item's `applicability` reflect every unit that asked.

## The route: what it becomes

| `route` | When |
|---|---|
| `personal_skill` | A qualifying personal job; say whether there is already a Launchpad skill or the reusable procedure belongs inside an open Office document |
| `team_skill` | A role's repeatable, reviewed job. Say if it is a supervised Cowork task, a separate Office app skill or a scheduled Autopilot routine with approvals |
| `certified_plugin` | Qualified Cowork or Autopilot work worth owning, testing and sharing, with connectors only when needed |
| `agent` | A governed conversational service across a channel, with identity, actions, routing or escalation: assess Copilot Studio. Volume alone is not enough |
| `automation` | A fixed flow without judgement: consider Power Automate. Distinguish shared forms, records and roles needing a managed app (CMR) in `why` rather than proposing a plugin |
| `not_ai` | No new AI build: an ordinary Chat or in-app request, human judgement, or policy, ownership, data or process work first. Give the prompt or responsible role's next action in `why` |

Missing evidence is not a permanent rejection. Name what is unknown and ask one question that would change the route.
When a job cannot yet be demonstrated or checked, score feasibility 1 and explain why it is parked. For a plain Copilot
request clarify that the workbook's “Not for AI” means **no custom build**, not that the person cannot use Chat.

## The decisions (the script makes them)

| Condition | Decision |
|---|---|
| `merge_into` set | Merge |
| `route` is `not_ai` | Not for AI |
| `feasibility` is 1 | Park |
| Weighted score 4.0 or more | Build and roll out |
| 3.0 to 3.99 | Pilot in one team |
| Below 3.0 | Keep personal (Later, for a business issue) |

**The top few** are the highest to build or pilot, six by default (`--top`), with no more than half of them from one business unit
unless nothing else is left. People decide: the scores are a proposal, with the evidence for each.

## items.json

```json
{"source": "Business unit leads' workshop, November 2026",
 "items": [
  {"id": "i1", "title": "Supplier onboarding packs take three weeks", "department": "Procurement", "owner": "Head of procurement",
   "kind": "issue",
   "scores": {"value": {"score": 4, "why": "Three weeks per supplier, about 40 a month (the workshop notes)"},
              "applicability": {"score": 4, "why": "Procurement and two business units raised it"},
              "feasibility": {"score": 4, "why": "Analysts compare expiry dates to policy and flag missing certificates for the lead to verify (workshop card 14)"},
              "cost": {"score": 5, "why": "Runs on files and mail; no new system"}},
   "route": "certified_plugin", "why": "Procurement repeats the checks for each supplier. Test the exception list with the lead on one expired certificate.",
   "source": "Workshop wall, card 14", "scenario": "supplier-onboarding-due-diligence"},
  {"id": "i2", "title": "Supplier onboarding is slow", "department": "Manufacturing", "kind": "issue", "merge_into": "i1",
   "scores": {"value": {"score": 4, "why": "Same work as i1"}, "applicability": {"score": 4, "why": "Same work as i1"},
              "feasibility": {"score": 4, "why": "Same work as i1"}, "cost": {"score": 5, "why": "Same work as i1"}},
   "route": "certified_plugin"}
 ]}
```

`kind` is `use_case` (someone's work, often with a draft skill) or `issue` (a business problem). `register_id` is the register row's
ID, when the item came from the register. `owner` is a role, never a name.
