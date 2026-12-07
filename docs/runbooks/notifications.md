# Runbook: notifications (Novu email, FCM push, the in-app Inbox)

The code is wired; a deployment needs accounts and environment values. Every message goes through Novu: the backend triggers a workflow and Novu delivers it by email (the email provider set up in Novu), push (Firebase Cloud Messaging) or in-app (the Inbox). Without `NOVU_SECRET_KEY` the app runs and sends nothing. Separately, the backend sends data-only "silent sync" pushes itself through `firebase-admin` (ADR-014). Adapted from MyPropInfo's runbook (3b0d54c7).

| Workflow (`apps/backend/src/novu/workflows/`) | Channels | Sent when |
| --- | --- | --- |
| `auth-email` | email | a password account asks to confirm its address or for a new password (payload `kind` verify or reset, the one-hour link) |
| `team-invitation` | email | someone is invited to a team by email |
| `journal-entry-created` | in-app, push, email (each as the person chose) | a team member writes an entry (to the team's other members) |
| `user-reminder` | in-app, push, email (each as the person chose) | a person's journal reminder time comes (`reminder_dispatch` cron) |
| `user-created` | in-app, push | an account is created |
| `test-push` | in-app, push | `notifications.testSendPush` (development aid) |

## 1. Novu account and keys

1. Sign up at novu.co and pick a region: **US** (`https://api.novu.co`, socket `https://ws.novu.co`) or **EU** (`https://eu.api.novu.co`, socket `https://eu.ws.novu.co`), or run Novu yourself. Novu has a Development and a Production environment with separate keys: the live app uses **Production**.
2. Settings → API Keys (Production): copy the **Secret Key** and the **Application Identifier**.

Backend (Dokploy environment; `apps/backend/.env` locally):

```
NOVU_SECRET_KEY=<Production secret key>
NOVU_API_URL=https://api.novu.co          # or https://eu.api.novu.co; blank = Novu Cloud (US)
NOVU_BRIDGE_URL=                           # blank = <VITE_API_URL origin>/api/novu
```

Frontend (build arguments; rebuild the frontend after changing them):

```
VITE_NOVU_APP_IDENTIFIER=<Application Identifier>
VITE_NOVU_API_URL=https://api.novu.co      # same region as above
VITE_NOVU_SOCKET_URL=https://ws.novu.co    # or https://eu.ws.novu.co
```

3. Workflows are code on the bridge (ADR-059). The backend serves them at `/api/novu`, and Novu must be able to reach that address: by default `<VITE_API_URL origin>/api/novu` (the frontend's nginx passes `/api/` to the backend), or `NOVU_BRIDGE_URL` when Novu reaches the backend another way. Check it from outside: `curl https://<api host>/api/novu?action=health-check` answers `{"status":"ok",…}`; any other action without Novu's signature answers 401.
   At start, when the workflow code changed since the last sync (a fingerprint kept in the `novu_sync_state` table) or Novu lacks one of the workflows, the backend asks Novu to sync the bridge (one request, retried after 8 s, 30 s and 2 min; the app serves meanwhile). The log says `Novu workflow sync completed` or why it skipped; a last failure goes to Sentry as `novu.sync`. After the first deploy, Novu → Workflows lists the six below. By hand (a new Novu environment, or after fixing the bridge address): `NOVU_SECRET_KEY=… NOVU_API_URL=… yarn workspace @connected-repo/backend novu:sync --bridge-url https://<api host>/api/novu`.
   A sync replaces Novu's copy with the code's. Before changing a workflow, pull what the dashboard holds (`novu:pull`, root AGENTS.md "Rule: Novu workflows: pull before you change them").
4. Novu → Integrations → **In-App** (Production): turn on **HMAC encryption**. The app signs each person's subscriber id with the secret key (`inbox_credentials.notifications.service.ts`), so nobody can open someone else's Inbox.

## 2. Email

1. Novu → Integrations → Add → Email: any provider Novu supports (Resend, Amazon SES, SendGrid, Brevo, Postmark, Mailgun…). Enter its API key and the sender address and name; activate it in **Production** and make it the **primary** email provider.
2. At the DNS host of the sending domain, add the provider's **SPF** and **DKIM** records and a **DMARC** record (`v=DMARC1; p=quarantine; rua=mailto:…`). Without them invitations land in spam.
3. Test: invite an email address to a team. Novu → Activity Feed shows each send and any provider error.

## 3. Push (Firebase Cloud Messaging)

1. console.firebase.google.com → create a project (or use one) → Project settings → General → **Add app → Web**. Copy its config into the frontend build arguments:

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

2. Project settings → **Cloud Messaging** → Web Push certificates → **Generate key pair**; the public key is `VITE_FIREBASE_VAPID_KEY`.
3. Project settings → **Service accounts** → Generate new private key (a JSON file). Use it twice, and keep it out of the repository:
   - Novu → Integrations → Add → Push → **Firebase Cloud Messaging**: paste the whole JSON, activate it in **Production** (notifications).
   - Backend `FIREBASE_SERVICE_ACCOUNT_JSON`, on one line (silent sync pushes; blank = off).
4. Rebuild and redeploy the frontend.

How it behaves: the app never asks for permission on load; the push ask follows the shared ladder (ADR-043). On allowing, the device's FCM address is stored on its `devices` row and copied to the person's Novu subscriber (ADR-042), and the `reconcile_fcm_tokens` cron prunes addresses Novu dropped. On an iPhone, web push works only once the app is installed to the home screen; Android and desktop work in the browser too. A notification tap navigates in place (ADR-041).

Test: on a phone, install the app and allow notifications; from another account in the same team, write an entry. The push arrives, and the Inbox shows it.

## 4. Checklist

| Where | Value |
| --- | --- |
| Backend | `NOVU_SECRET_KEY`, `NOVU_API_URL`, `NOVU_BRIDGE_URL` (optional), `FIREBASE_SERVICE_ACCOUNT_JSON` |
| Frontend build | `VITE_NOVU_APP_IDENTIFIER`, `VITE_NOVU_API_URL`, `VITE_NOVU_SOCKET_URL`, the six `VITE_FIREBASE_*` |
| Novu, Production | email provider (primary), FCM integration (service-account JSON), In-App HMAC on, six workflows listed after the first start; the bridge reachable from Novu |
| DNS | SPF, DKIM, DMARC for the sending domain |

Rotating: a new Novu secret key needs a backend redeploy, and a frontend rebuild only if the Application Identifier changed; provider keys live in Novu and need neither. A new Firebase service-account key goes into Novu and `FIREBASE_SERVICE_ACCOUNT_JSON` (backend redeploy).
