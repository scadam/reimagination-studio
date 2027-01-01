# Promoting a skill into the scenario library

A service owner promotes a Cowork skill someone forged in a workshop, or a group of such skills alike as one, into the
[Copilot Cowork scenario library](https://github.com/scadam/cowork-scenario-library) from the admin page's **Scenario library** tab
([apps/studio/src/lib/scenario-library/promote.ts](../../../apps/studio/src/lib/scenario-library/promote.ts)). Before anything can be
published, a deterministic scan checks the generic skill, its sample files and its example output against a deny-list of everything
that could identify the organisation or the project ([denylist.ts](../../../apps/studio/src/lib/scenario-library/denylist.ts)); a group's
list is made for each of its skills from its own workshop and merged into one.

## What is here

| Path | What it is |
|---|---|
| `vocabulary.txt` | Generic English words that never go on the deny-list on their own, so that a workshop called "Click-and-collect order promise recovery" does not stop the generic skill from saying "click" or "promise". An organisation's own names, the people, the addresses and the codes are denied whatever this list holds. A word written with a capital ("Priya", "Fabrikam") is only ever a name in these texts: an organisation or a person called so is still denied by it. |

The words come from text that names no organisation: the library's own skills (their SKILL.md, references and READMEs, the catalogue and
the library's README), the authoring guides, the Studio's documentation and its English interface. A word is kept when it appears in
at least two files, so a name that one file happens to mention stays out; one never written in lower case there (outside addresses
and links) keeps its capital.

## Refreshing the list

When the library adds many skills, make the list again from a clone of the library:

```
cd apps/studio
npx tsx scripts/library-vocabulary.mts <clone of cowork-scenario-library>
```

Then run the tests (`npx vitest run src/lib/scenario-library`) and commit the new list.
