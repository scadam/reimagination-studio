# Questions to the user

Use `AskUserQuestion`. One call can carry several questions; ask related questions together to save round trips. Each question has a `header` of at most 12 characters, the full `question`, and `options`: two to five real alternatives, each leading to a different outcome, labelled in one to five words with a one-line `description`. Never author an "Other" option; the user can always type an answer. Use an empty options list for an open question. Set `multiSelect` only where several answers make sense.

## Rules

- Use only permitted sources. Ask only what changes the output and cannot be found.
- Before discovery, ask for a representative example only if the job itself is unclear. Keep missing customer
  details (including the sponsor, baseline and review date) for Workshop 1. Never ask the seller to sign off on them.
- Put the recommended option first and end its description with "(recommended)".
- Ground every option in evidence: real roles, inputs, outputs and systems. Label hypotheses.
- At most four rounds: Frame, Target, Design and After. Skip a round, or a question, when the answer is already known.
- If the user says "go ahead" or "use your judgement", take the recommended options, recording them as assumptions.
  This does not establish fit: stop with the evidence and next action if no job qualifies.
- An empty answer means stop. Summarise what has been done and what is needed to continue.
- Record every answer in brief.json `decisions` (question, answer, note). They appear in Appendix B.

## Round 1. Frame (before research; only what is missing)

| Header | Question | Options |
|---|---|---|
| Customer | Which customer and business unit is this for? | Open question (empty options) |
| Audience | Who will the brief and the demonstration be for? | **Functional leader**: owns the work and the budget; industry demonstration (recommended). **Executive offsite**: several leaders; summary first, then one demonstration. **IT or AI team**: generic route; IT brokers the meeting with the leader. **Account team only**: internal planning before any customer session |
| Start point | Where is the customer starting from? | **No process chosen**: research and shortlist candidates. **Process chosen**: test it, reshape if needed, then design. **Pilots stalled**: find the one worth saving. **Second opinion**: test a partner's or the customer's design |
| Session | When and where is the session, if known? | Open question (empty options) |

## Round 2. Target (after research and scoring)

| Header | Question | Options |
|---|---|---|
| Process | Which process should the brief target? | Up to three qualifying candidates. Label: the process name. Description: its verdict line. Never add options to fill a quota. Skip when a qualifying task was chosen |
| Sponsor | Who sponsors and funds the work? | Ask only if research found more than one plausible buyer; options are the roles found |
| Constraint | Which constraint should the case lead with? | Ask only if both apply. **Capacity**: freed capacity converts into a KPI an owner moves. **External spend**: bought-in work moves in house and a budget line falls |
| Hero KPI | Which KPI should the case lead with? | Ask only if research leaves several plausible. Options are the KPIs found, each described by its goal (Increase Revenue, Reduce Costs or Manage Risks) and its owner. The hero KPI is the one movement the team would commit to |

## Round 3. Design (before writing)

| Header | Question | Options |
|---|---|---|
| Result | What would be ready to use after a good run? | Ask only when the evidence leaves this unclear. Offer the actual formats the team uses, or request a redacted example |
| Data | How should the demonstration get its data? | **Files only**: documents in the Cowork task. **Files and MCP**: documents plus the system records through a demo MCP server. **MCP first**: system records through MCP; files only for documents. Recommend by the rule in data-and-mcp.md. Reimagination Studio makes the documents and hosts the demo servers |
| Length | How long should the brief be? | Ask only if the audience does not settle it. **Full brief**: fifteen to twenty-five pages with appendices. **Short overview**: four to six pages for the customer |

## Round 4. After the build

| Header | Question | Options |
|---|---|---|
| Next | What should happen next? | **Build the demo**: Reimagination Studio builds the workshop, the skills, the demo servers, and the deck with the demo movie, the documents and the plugin; about an hour (recommended). **Log the brief only**: add the brief to a new workshop and start its analysis, to carry on in the Studio. **Stop here**: finish with the brief |
