# The size of the demo

Read this at step 0. The default is the **Interactive demo**: the deck, the sample data and the plugin, the three files a team's work
keeps. Every size starts from the same brief, workshop, grounded analysis and checked case, so a smaller size can grow later ("build
the interactive demo for [organisation]") without starting again.

| Size | When the user says | `scope` | Makes | Skips | About |
|---|---|---|---|---|---|
| **Interactive demo** (the default) | a demo, a new workshop, "to run it in Cowork", or nothing about the size | `interactive` | the deck, the sample data, the skills and the plugin | the demo servers (the demo runs on the sample data) | 50 minutes |
| **Video and PowerPoint** | only a video, a movie, a deck or a presentation, "just something to show" | `video_deck` | the deck, with the movie playing in it | the skills, the demo servers, the sample data, the plugin (step 6's servers, step 7) | 35 minutes |
| **Everything** | "do everything", a full or complete demo, tools or MCP servers, or the scenarios app's "Build a new Cowork demo" | `full` | those and the demo MCP servers with synthetic data, with skills that call them | nothing | an hour |

These are requested outputs, not a reason to force a skill. Check qualification, actual targets and validation in run.md first.
Take the size from the user's words, and record it as an assumption when you chose it for them.

## Older Studios

A Studio whose `capabilities` lack `output_scopes` (contract older than 2.7.0) makes everything: use **Everything**, leave `scope` out of
`produce_demo`, and say in the reply that a smaller size needs a newer Studio.
