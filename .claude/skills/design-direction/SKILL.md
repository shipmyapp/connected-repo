---
name: design-direction
description: Give an app built from this template a design of its own instead of the stock look. Interview the owner about the person, the moment and the feeling; read real apps live; show two or three themes on the app's own screens and get a yes; write docs/design/brief.md; apply it through the theme; prove it with yarn check:design and yarn design:shoot. Use when a fork starts, when someone says the app looks bland, generic or unlike what they approved, before a redesign, and before the first screen of a new kind.
---

# Design direction for an app

The stock theme is sound: it is readable, reachable by thumb and works in the dark. It is also what every fork starts with, so an app that never chooses looks like a template. This skill is the choosing. It is done once per app and revisited when the product moves.

`docs/design/direction.md` holds the rules every app keeps. `docs/design/brief.md` holds what this app chose inside them. `docs/design/voice.md` holds the words. Read all three first.

**An app is not a website.** People open it every day to do one thing. A look that delights once and slows the tenth visit is wrong here: no scroll stories, no hero, no entrance on every screen. Character comes from type, colour, how dense the screen is, the shape of the main object, and one moment.

**A short ask is enough.** "Make it look good" or "like Linear but warm" starts the work. Take the closest prompt in `docs/prompts.md`, fill it from the repo (`project.md`, the brief, `docs/research` if the fork has it), say in a line or two what you added, and ask only what is still open below. They still see themes before anything is applied.

## 1. Ask

In the session, up to four questions at a time, with concrete options. Write the answers word for word in the brief, section 1. "You decide" is a yes to your recommendation; record it as that.

1. **The person and the moment.** Who opens it, where, holding what, how often, and what just happened? "A site engineer, one hand, bright sun, ten times a day" decides more than any mood word.
2. **The one job.** What they do most, and the number or thing they look for first.
3. **Three words, and three things that are not apps.** A tool, a place, a printed object. "A well-kept logbook" can be drawn. "Modern and clean" cannot.
4. **The moment they would tell someone about.** The one place that may be more than plain.
5. **Fixed and off limits.** The logo, colours that must stay, looks they never want, apps they like and why.
6. **Real content.** Five true records of the main object, the longest name, the emptiest account. Screens are judged on these.

## 2. Look, before deciding

Read live, never from memory, and note the date. Write six to ten lines in the brief, section 2: what each does with type, colour, density and movement, and what it refuses.

- **Apps that do this job**, from the owner's list and the app stores: their screenshots and their one-star reviews. Reviews say where the design fails.
- **Screen and flow libraries**: Mobbin, Refero and Page Flows for lists, forms, onboarding, empty and error states. Look up the kind of screen you are about to build, not only whole apps.
- **How a look is put into words**: [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) describes known brands' systems. Read one or two near this trade for which colour does which job and how few sizes there are. Take the discipline, never the values.
- **Platform habits**: Apple's Human Interface Guidelines and Material Design, for what a thumb already expects.

A page you cannot open is named as unread. References show the register; a screen recognisable as one of them is someone else's.

## 3. Show two or three themes, get a yes

Nothing is applied before the owner has chosen. Write each theme as a prompt you could build from:

1. *The idea*, one sentence: a thing from this person's world and what the app does with it.
2. *What each colour is for.* A colour with no job goes. One accent, in light and in dark.
3. *Type and density*: the face, how few sizes, how many rows fit on a phone.
4. *The main object*: how one record looks in a list, opened, and picked.
5. *The one moment*: what starts it, what changes, where it rests, and what it is with motion off.
6. *What stays plain*: forms, settings, tables.

If two themes differ only in colour, they are one theme. Two looks everyone ships are refused unless the brand owns them: purple to blue with a glow, and white cards with grey borders and one blue accent.

**Show, do not describe.** For each theme change `packages/ui-mui/src/theme/theme.config.tsx` and the one main screen, run `yarn design:shoot`, keep the phone and computer pictures in light and dark, and put the files back. Send the pictures side by side with your recommendation first, and ask which one. Record what they chose and what they refused, in their words.

Generated pictures cost money and can mislead: show the prompt and the price and get a yes for each. They may show a place, a material or a mood, never a customer, a result or a screen of the app.

## 4. Write it down and apply it

Fill `docs/design/brief.md`, then apply it where every screen reads it, in this order:

1. **The theme** (`theme.config.tsx`): palette in both modes, type, radius, shadows, component defaults. `theme.config.test.ts` checks contrast; fix the colour, never the test. A team host re-colours `primary`, so nothing may depend on the brand's own hue.
2. **The places outside the theme** (direction.md section 2): boot screen, manifest, default brand, canvas, emails.
3. **Shared pieces** in `packages/ui-mui`: page head, main object, empty state. A second look for the same thing is fixed there.
4. **Screens**, the most used first. Read [craft.md](./craft.md) before each one.

A brand font is self-hosted and needs a reason: two weights at most, and measure what it adds to the installed app.

## 5. Prove it

1. `yarn lint:design`: colours, fonts, `transition: all` and tiny words in the source, both apps.
2. `yarn check:design`: the app's real screens at 390 and 1440, light and dark. Overflow, words cut off, contrast, tap targets, text size, boxes in boxes, more than one main button. A new screen joins `SCREENS` in `apps/frontend/e2e/design.spec.ts` in the change that adds it. A red is fixed in the screen or the theme, never by loosening the check.
3. `yarn design:shoot`: the same run, with a picture of each screen in `docs/design/shots/` (not committed). Look at every one, then do the last look in craft.md.
4. A real phone, for the thumb, the keyboard and the sun. Say so if nobody has done it.

The console (`apps/superadmin`) is covered by step 1 only. Check its screens by eye.

Show the owner old beside new at 390 px, as voice.md section 10 asks for words.

## 6. Keep it true

The brief gains a dated line when a decision changes. Revisit it when the main job changes, when `user-signals` finds people stopping on a screen, or when the owner brings an app they admire. A fault that keeps coming back and can be measured goes into `apps/frontend/e2e/design/audit.ts` with a proof that it goes red.
