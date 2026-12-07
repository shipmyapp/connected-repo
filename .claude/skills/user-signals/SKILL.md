---
name: user-signals
description: Read what the people using the app tell us, in words and in actions (Sentry errors, replays and feedback, the database read-only, any analytics the fork adds, and the interviews in docs/research), to understand who they are, what they came for, where they stop and what breaks; then keep a value-proposition ledger in their own words and turn the evidence into ranked decisions for the owner. Use for "what are users doing", "check Sentry and everything", "what do users value", before a product decision or a change of wording, and after every interview.
---

# User signals: who they are, what they want, where they stop

Three outputs, every run:

1. **A dated report**, `docs/research/signals/YYYY-MM-DD.md`: what the numbers and the words say now, and what moved since the last report.
2. **The value-proposition ledger**, `docs/research/value-props.md`: each value people name, in their words, with every piece of evidence and its count. Product wording (`docs/design/voice.md`) and any marketing are built from it.
3. **Decisions to put to the owner**: ranked, each tied to its evidence, as rows in `docs/research/issues.md`. Nothing in the product or its wording changes without the owner's yes.

Create the folder and the two files on the first run.

## The sources, and how to read each

| Source | What it tells | How to read it |
|---|---|---|
| Sentry, the frontend and backend projects | Errors by people affected; replays with rage and dead clicks; user feedback | Sentry MCP or API: unresolved issues sorted by users (14 days), issues with `issue.category:feedback`, replays with `count_rage_clicks:>0` or `count_dead_clicks:>0`, then watch the worst replay end to end. `docs/sentry-triage.md` says what is already known. |
| The database, read-only | What they do: sign-ups, teams made, members invited and joined, entries written, devices and installs, push granted, connected apps | Only through a read-only role or a replica the owner gives the session (never the app's own credentials, never a write). Counts and dates, never content (below). The console (`apps/superadmin`) shows teams, users and the audit trail. |
| Analytics, if the fork adds it | Pages, funnels, rage clicks, channels | The fork's own runbook; say which property and window. |
| Interviews and demos | Motivations and expectations in their own words | `docs/research/interviews/*.md`, one file per conversation: what was seen, then what it means. Recordings and transcripts stay outside the repository. |

## Rules

- **Privacy first.** Never read or copy what a person wrote for themselves (an entry's text, a file), an email, a phone number or a code. Participants' names stay out of the repository unless they said otherwise. Counts, choices, reasons and the words people wrote *to us* (feedback, an interview) are fine, quoted without who wrote them. Nothing read here goes to an outside service.
- **Say n, always.** Every number carries its count and window ("3 of 4 who answered", "25 rage clicks from 8 people, 28 days"). One person's words are a quote, not a trend.
- **Separate the owner and the team from users.** The owner tests on live accounts. Ask once which accounts and teams are theirs, note it in the report, and leave them out before calling anything a pattern.
- **Observation first, then diagnosis.** Write what was seen, then what you think it means, separately. A replay can overturn a diagnosis; the observation stands.
- **Cross-check.** A rage click should have a replay; an interview complaint should show in what people do; where two sources disagree, say so.

## The run

1. **Collect.** Read the last report in `docs/research/signals/` first, then each source above for the window (28 days unless asked), and every interview newer than the last report.
2. **Read it as questions**, each answered with evidence and n:
   - Who came, and who stayed past the first day?
   - What did they come for? (the first thing each did)
   - Where do they stop? (sign-up → first team or entry → invite → a member joins → back the next week; install and push offers)
   - What breaks or confuses? (Sentry by people affected; rage and dead clicks with their page; one replay watched end to end)
   - What do they say? (feedback, interview quotes)
   - What did they expect that the product did not do? (dead clicks on things that look tappable, requests for things that do not exist)
3. **Update the ledger.** Add evidence to an existing value, or open a new one when two independent sources name it. Rank by independent sources, then people, then mentions. Note where the product's words lead with something the evidence does not support.
4. **Decide.** Rank what to do next by people affected × how close it sits to the core job, each with its evidence, as rows in `docs/research/issues.md` (`Source` points at the report).
5. **Write the report** (shape below) and tell the owner what changed in the ledger's ranking.

## The report's shape

```
# YYYY-MM-DD · User signals (window: N days)

**Sources read**: … **Not read, and why**: …
**Left out as the owner's or the team's**: …

## Since the last report
## Who they are
## What they came for
## Where they stop
## What breaks
## What they say
## What they expected
## Value propositions (changes to the ledger)
## Decisions for the owner (ranked, each with its evidence)
```

From MyPropInfo's `user-signals` skill, without its product's sources, queries and recording tools.
