---
name: novu-pull
description: Pull what a Novu environment holds (workflows, steps, values edited in the dashboard, preferences) and carry dashboard edits into the code before changing a workflow; also how to write a new workflow for the bridge. Use before ANY change in apps/backend/src/novu, when someone says a notification or email was changed in Novu, when adding a workflow, or when asked to pull, sync or compare Novu workflows.
---

# Novu: pull, tell the user, then change

Workflows are `@novu/framework` code in `apps/backend/src/novu/workflows/`,
served to Novu on the bridge at `/api/novu` (root ADR-059). A start compares a
fingerprint of that code with the one recorded at the last sync
(`novu_sync_state`) and, only when it changed (or Novu lacks a workflow),
asks Novu to sync the bridge: Novu then replaces its copy of every workflow
with the code's. People can still change a workflow in the dashboard (its
name, preferences, step values), and that change is lost at the next sync of
changed code unless it is carried into the code first. This skill is how.

## 1. The key comes from the session's environment, never from chat

The scripts read `NOVU_SECRET_KEY` and `NOVU_API_URL` from the shell. In a
cloud session they come from the environment's settings; locally, from the
shell you run them in, never from `.env` files.

- Check: `[ -n "$NOVU_SECRET_KEY" ] && echo set || echo missing`. Never print
  the key itself.
- Missing: ask the user to add it to the session environment's settings (an
  environment variable `NOVU_SECRET_KEY` holding the Secret Key of the Novu
  environment to check, **Production** unless they say otherwise, from Novu
  dashboard → that environment → **API Keys**, and `NOVU_API_URL`). A new
  session picks it up. **Never ask for the key in chat**, and keep it out of
  files, commits, PR text and summaries.
- Or as a network secret: host the host of `NOVU_API_URL`, header
  `Authorization`, prefix `ApiKey`, the Secret Key as the value. The proxy adds
  the key to every request and the session never sees it: run the scripts with
  `NODE_USE_ENV_PROXY=1` (Node's fetch ignores the proxy otherwise) and any
  placeholder as `NOVU_SECRET_KEY`.
- `NOVU_API_URL`: the Novu API this app uses: a self-hosted Novu API's URL, or
  Novu Cloud `https://api.novu.co` (`https://eu.api.novu.co` for the EU).

If the key isn't there, tell the user the dashboard was **not** checked, and
stop before changing any workflow unless they say to go ahead anyway.

## 2. Pull, without changing anything

```bash
cd apps/backend
yarn novu:pull     # NOVU_SECRET_KEY / NOVU_API_URL from the environment
```

It writes `apps/backend/.novu-pull/<workflowId>.json` (not committed) for each
workflow Novu has, and prints one block per workflow: when it was last changed
and by whom, its origin, its steps, and the steps whose values were edited in
the dashboard. It also names workflows that exist on one side only.

## 3. Tell the user, before changing anything

For each workflow that differs from the code, say in plain words who changed
what and when (quote the changed subjects and lines from the JSON's step
`controls.values`, `preferences`, `name`), and what the next sync of changed
code would do to it. If your change would drop a dashboard edit, say so and
ask before going ahead.

## 4. Carry dashboard edits into the code

Write the edited wording into the workflow's file and say so in the commit
("carries Priya's dashboard edit of the welcome push, 27 Oct"). A workflow
only in Novu is not deleted by a sync of the bridge; ask the user before
adding it to code or deleting it in the dashboard.

## 5. Write a workflow (the bridge format)

One file per workflow, `apps/backend/src/novu/workflows/<id>.workflow.ts`, the
id in kebab case, added to `novuWorkflows` in `workflows/index.ts`:

```ts
import { workflow } from "@novu/framework";
import { appEmail, emailCard } from "@backend/novu/lib/layout";

export const authEmailWorkflow = workflow(
	"auth-email",
	async ({ step, payload }) => {
		await step.email("send-email", async () => ({
			subject: payload.subject,
			body: appEmail({
				content: emailCard({
					title: payload.title,
					paragraphs: [payload.text],
					button: { url: payload.url, label: payload.buttonLabel },
				}),
			}),
		}));
	},
	{
		name: "Sign-in email",
		description: "Confirms an address or resets a sign-in.",
		payloadSchema: {
			type: "object",
			properties: {
				subject: { type: "string" },
				title: { type: "string" },
				text: { type: "string" },
				url: { type: "string" },
				buttonLabel: { type: "string" },
			},
			required: ["subject", "title", "text", "url", "buttonLabel"],
			additionalProperties: false,
		} as const,
	},
);
```

- `payloadSchema` is a JSON schema written `as const`: it types `payload` in
  the steps, and Novu refuses a trigger whose payload does not match it.
  Optional fields are left out of `required`; `triggerNotification` drops empty
  values before triggering.
- Steps: `step.email` (`{ subject, body }`, body is HTML), `step.push`
  (`{ subject, body }`), `step.inApp` (`{ subject?, body, redirect? }`). The
  step id is what Novu shows and keeps edits against; never rename one
  casually.
- Text a person typed goes through `escapeHtml` (`novu/lib/html.ts`) in email
  HTML; `emailCard` escapes its title and paragraphs itself.
- A push that opens a screen when tapped passes `providers: fcmTapTo({ path,
  url })` (`novu/lib/push.ts`) as the step's options.
- A workflow of a switchable kind (sent through `notify()`, root ADR-059)
  spreads `...CHANNEL_FLAGS` into its `payloadSchema` properties and gives each
  step `skip: skipInApp(payload)` / `skipPush(payload)` / `skipEmail(payload)`
  (`novu/lib/channels.ts`). An auth or invitation email has no kind and no
  flags.
- Then: add the id to the expected list in
  `src/request_handlers/novu.handler.test.ts`, trigger it through
  `queueNotification` (request) or `triggerNotification` (task), and the next
  start syncs it (or `yarn novu:sync --bridge-url <public URL>/api/novu`).

## 6. Check and commit

`yarn workspace @connected-repo/backend check-types`, `yarn lint`, and
`yarn workspace @connected-repo/backend test:run src/request_handlers/novu.handler.test.ts src/novu`.
Commit, saying what step 3 found, and repeat it in the PR description.
