# What was taken from outside, and what was refused

One entry per source, so the same question is not argued twice.

## 2026-12-30: the site template's design work (krishna-404/astro-seo-geo-template, pull requests 25, 26 and 27)

Asked for by the owner: bring its latest design and direction over, as far as building apps needs it.

**Taken, rewritten for apps**
- The `design-direction` skill: the short start, the interview, themes as prompts, two or three shown before one is applied, the brief.
- `craft.md`: a role for each part became a kind for each screen; how the main object, forms and charts are finished; the last look.
- `docs/design/brief.md`: the owner's house rules and the decisions.
- `docs/prompts.md` and the rule in `AGENTS.md`: a thin ask gets a better prompt. `yarn lint:prompts` fails when a prompt names a skill that is not here.
- The measured sweep: `yarn check:design` reads the app's real screens, signed in, on a phone and a computer, light and dark. Added for apps: contrast on the screen, words cut off by a box, icons with no name, more than one main button.
- The pictures: `yarn design:shoot`.

**Refused**
- Scroll stories, the film, pinned bands, the CSS scroll effects, and the rhythm report: they pace a page read once. An app screen is used every day.
- "No three equal boxes" as a check: a list or a grid of items is the content of an app. It stays a judgement in `craft.md`.
- `design:scan` (Impeccable): it opens an address signed out, so it would see the sign-in page and nothing else.
- `design:refs` (the awwwards and Godly sweep): those are marketing sites. The skill names libraries of app screens instead.
- `design:images` (paid generated pictures): nothing in the app needs one. The rule for them is in the skill, section 3.
- The search rules (one page per query, metadata, sources): they belong to the site.
