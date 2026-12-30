# Prompts: what to say to get good work

Copy one, fill the brackets, send it. Leave out what you don't know: Claude asks. A short line works too. Claude finds the closest prompt here, fills it from what the repo already knows, tells you what it added, and starts.

## Start and design

**Turn this template into my app**

> This is now [name], an app for [who] to [the one job]. The main thing in it is a [visit, order, listing], and it has [its few fields]. Replace the journal with it, keep teams, sync and sign-in as they are, and start with the list, the item and making one. Show me the plan before you write code.

**Give it its own look**

> Run /design-direction. People open it [where, when, how often]. It should feel like [an object or a place from their work]. Keep [logo, colour]. Show me two or three themes on the main screen before you apply one.

**It looks like every other app**

> Run /design-direction. Take pictures of every screen first and tell me what a stranger would remember. If the answer is nothing, propose three things that could only be ours.

**It doesn't look like what I approved**

> Compare [screen] with the theme I approved in the design brief. List every difference in type, colour, spacing and movement. Fix them and show me phone and computer, light and dark.

## Build

**A new screen**

> [Who] opens this from [where] because [what just happened]. They need to [see or do one thing]. Use these real examples: [two or three]. Show me the phone first, with the empty, loading, failed and offline states.

**A screen people get stuck on**

> On [screen], people [what they do or say]. Use /user-signals to see where they stop. Tell me the one change most likely to help, make only that, and tell me how we will know.

**A shorter form**

> [Form] takes too long. Tell me what each field is used for, drop or postpone what isn't needed now, and set sensible first values. Show me old beside new on a phone.

**A notification or an email**

> When [event], tell [who], because they need to [act]. Run /novu-pull first. Show me the words on each channel before you build it.

## Run it

**What should we do next?**

> Run /user-signals. Give me three things in order, the evidence for each in one line, and start on the first.

**Something is broken**

> [What I did], on [phone or browser], and I saw [what]. I expected [what]. Write a failing test first, then fix it.

**Check it before it goes out**

> Run /hygiene on this change and yarn check:design. List only what is still open, mine first.

## What makes a prompt work

1. **Name the person and the moment.** "A nurse between two patients, one hand free" gives a better screen than "users".
2. **Give real things.** Three true records with their longest names beat a description of the data.
3. **Say what it should feel like, as a thing.** "A well-kept logbook" can be drawn. "Modern and clean" cannot.
4. **Ask for one thing to remember,** not five effects.
5. **Say what done looks like.** "Show me on a phone first, with nothing in it yet."
6. **Change one thing at a time** once people use it.

## By kind of app: what to gather, and where a look can come from

The last column is a place to start from, not a design. Two booking apps should not get the same one.

| Kind | Gather before you start | Things from their world |
|---|---|---|
| Field work, inspections, repairs | A filled job sheet, the photos they take, where the signal drops | The clipboard, the tool roll, the tag on the part |
| Bookings, clinics, salons | A real week, the longest service name, what happens on a no-show | The appointment book, the card with the next date |
| Orders, stock, delivery | Ten real items with codes and units, a day's orders, what goes wrong | The packing slip, the shelf label, the crate mark |
| Sales, leads, listings | Five true leads from first call to close, who may see what | The visiting card, the site plan, the key ring |
| Money, bills, expenses | A month of entries, rounding and tax rules, who approves | The ledger, the stamped bill, the counterfoil |
| Learning, coaching, habits | One week of what a person really does, what counts as done | The notebook, the marked page, the wall chart |
| Notes, journals, records | Entries of every length, how they are found again | The spine of a diary, the index card, the ribbon |
| A team's inside tool | The spreadsheet it replaces, its busiest day, who only reads it | The sheet on the wall, the shift board |
