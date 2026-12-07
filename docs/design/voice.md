# Voice and copy

How every line a person reads is worded: screens, buttons, errors, empty states, toasts, emails, push notifications, and what a connected AI app is told to say. The look is in [direction.md](./direction.md).

From MyPropInfo's messaging rule ("concise, visual, direct"), Kosh's wording board, and both apps' copy modules, with the product words left out (see `docs/derived-apps-review-2026-12.md`). A fork keeps the rules and replaces the vocabulary in section 7 with its own.

## 1. The rules

1. **Say it to the reader, as what they can do or what happens next.** Use "you", and another person by their name ("Ask Maya to invite you", not "Contact the team administrator"). Never describe how the system works ("A request is created and routed to the owner").
2. **Say what is true for this person now.** The app knows which case the reader is in, so each state gets its own line and says only that case. No "If…", "unless", "otherwise": instead of "If you are an owner you can invite people", show Invite to owners and nothing to the rest.
3. **Positive and plain.** "It opens once Maya approves", not "You cannot see it until Maya approves". A promise is what stays true ("Only your team sees this"), not what never happens.
4. **A title and a button first.** Every page and every state of it (empty, sent, ended, failed) has a next step to tap; when there is nothing else, it leads back into the app. A line under the title only when the title and the button leave something unsaid. A paragraph that repeats the title, the button or the list below it is deleted. One fact, one place.
5. **Show before you tell.** Steps, a list of the real values, a picture or a chip before a sentence. "You invite → Maya accepts → Maya sees the team" beats a paragraph.
6. **Short.** A title is a few words. A line is one sentence. Cut "please", "simply", "just", "successfully", "currently", "in order to".
7. **Plain words for someone new.** No internal names (see section 7) and no jargon without an explanation beside it, in an info button or a helper line, only where a person would ask.

## 2. Mechanics

- **Sentence case** for everything: titles, buttons, labels, menu items, tabs ("Create team", not "Create Team").
- **No exclamation marks**, no "Oops", no emoji in product text.
- **Numbers as digits** ("3 members"), with the right plural ("1 member"). Dates, times and numbers are formatted for the reader's locale: `<When>` for times (frontend ADR-F11), `Intl.DateTimeFormat(undefined, …)` and `Intl.NumberFormat(undefined, …)` otherwise; never a locale written into the code.
- **"Sign in"** and **"sign out"** as verbs, "sign-in" as a noun; never "log in", "login" or "logout" in product text.
- **Contractions are fine** ("can't", "you're"); keep one style within a screen.
- **Names the person gave** (a team's name, a file's name) are shown as they typed them, never re-cased.

## 3. Buttons and links

- A button is a verb, and names what it does: "Create team", "Remove member", "Download my data". Not "OK", "Submit", "Yes".
- The button that confirms names the act again: a dialog titled "Remove Maya from the team?" has "Remove", not "Confirm".
- Cancel is "Cancel". A dismissal that changes nothing is "Not now" (it comes back later, root ADR-043) or "Close".
- A link says where it goes ("Open team settings"), never "click here".

## 4. Errors

- **What failed, in a few words, then what to do:** "Couldn't save the branding. Try again." "Couldn't reach the server. Check your connection."
- The server's own sentence wins when there is one: show `describeError(error)` (`@connected-repo/ui-mui/utils/rpc_errors`), which turns a refusal into its sentence and anything unknown into "Something went wrong. Try again." Never show a raw `error.message` from a 500, a stack, a status code or a table name.
- Never blame the reader ("You entered an invalid email"): say what is needed ("Enter an email like name@example.com").
- A field's error sits under the field and says how to fix it.
- A backend refusal carries a code the client can act on and one sentence in `message` written to this guide (root: refusals keep their code and data).

## 5. Empty states, toasts and confirmations

- **Empty**: what will be here and the one action that fills it. "No entries yet. Write your first one." Never sample data presented as real, never a made-up number.
- **Toasts** say what happened, in the past tense, in a few words: "Team created", "Maya was removed", "Changes saved". Not "Team created successfully!". Add Undo when the act can be undone. One at a time.
- **Confirmations** (frontend ADR-F08): the title asks the question with the object named ("Delete this entry?"), one line says what is lost and what is kept, and the button names the act. Keep typing a word to confirm for acts that cannot be undone and reach a whole account or team; deleting one item is one tap on the named button.

## 6. Emails, notifications and connected apps

- **Push and in-app notifications**: the title is the news ("Maya joined Design"), the body the one detail that matters. A tap opens the screen the news is about.
- **Emails** have one purpose and one button. The subject says the news, not the product ("Maya invited you to Design", not "Notification from Acme"). The sign-off is the app's name; no "Do not reply to this email" unless the reply really goes nowhere.
- **Promise to tell only someone who can be told**: "We'll email you when it's ready" only when the account has an email and notifications on; otherwise say what happens ("It opens here once Maya approves").
- **Connected apps (MCP)**: a tool's description and its refusals are written for the AI app that reads them, and what it is told to say to the person follows this guide. A new word or decision in the app reaches the tools' descriptions in the same change (root ADR-045).
- Notification wording is also edited in the Novu dashboard; read the Novu rule in the root `AGENTS.md` before changing it in code.

## 7. Vocabulary

People read the words on the left. The code may use the words on the right; the screen never does.

| Say | Not |
| --- | --- |
| team | workspace, tenant, organisation |
| member; Owner, Admin, Member (the label above them is "Role") | user, seat |
| invite, invitation | grant, provision |
| remove (a member), leave (a team) | revoke, deprovision |
| sign in, sign out | log in, login, logout, authenticate |
| account | user record, profile record |
| connected app | OAuth client, MCP client |
| device | client, user agent |
| the team's web address | slug, tenant host |

The operator console speaks to operators and may say "user", "account" and "slug"; the app never does.

## 8. Legal, privacy and trust

- Say what the product controls ("Only your team sees this"), never what it cannot promise: no "secure", "encrypted", "private" or "safe" as a claim in product text unless `docs/legal/privacy.md` says the same thing in the same words.
- Consent and legal lines are written once, in the legal texts and their links, and changed only with them (root rule on personal data and the legal texts).

## 9. Sample and test data

- Sample names, places and content shown in the app, in screenshots and in the e2e suite are an invented, international cast (for example Maya Lane, Daniel Okafor, Leo Martins, Sofia Hart) in invented places. No real person's name, number or address, and no real customer data in the repository, its fixtures or its screenshots.
- A fixture made from a real file is anonymized and says so in a comment; otherwise it is synthetic.

## 10. Where the words live

- A module with more than a few strings, or with strings used in more than one file, keeps them in a `<module>.copy.ts` beside it (`components/pwa/install.copy.ts`, `modules/connected-apps/connected-apps.copy.ts`): one object of plain strings and small functions for the ones with a value in them.
- Shared words (the error fallback, the access sentences) live in `packages/ui-mui` (`utils/rpc_errors`), not copied into each app.
- A change of wording on a screen people use is shown at 390 px, old beside new, to whoever owns the product before it ships.
