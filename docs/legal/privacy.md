# Privacy notice (skeleton)

> Template placeholder. A fork must replace this text with its own, reviewed by counsel, before publishing it.

**Controller:** TODO: legal name, address. **Privacy contact:** TODO: name, email.

TODO: effective date (keep it equal to `LEGAL_VERSION`).

## What we collect and why

| Data | Why | Kept |
|---|---|---|
| Sign-in identity from Google or Apple (name, email, picture, provider account id) | To sign you in | While your account exists |
| If you sign in with an email and password: your name, email, and the password stored only as a salted hash (never the password itself); whether you confirmed the email | To sign you in, and to make sure the email is yours | While your account exists |
| Links we email you to confirm your email or set a new password (each works once, for one hour) | To prove the email is yours before signing you in or changing your password | One hour; the queued email up to 7 days |
| Sign-in attempts per email (kept as a one-way hash, never the email) and per IP address | To stop guessing and email floods | Up to one hour |
| Your profile settings (time zone, theme, reminder times) | To run the app as you set it | While your account exists |
| Your notification choices: for each kind of notification (a teammate's new entry, your reminder), whether it reaches you in the app, as a push and by email | To send each notification only the ways you chose, on every device and in every team | While your account exists |
| Content you create (journal entries, attached files) | To show it to you and your team | Until you delete it or your account |
| Team memberships and invitations (email or phone of people you invite) | To share with your team | While the team exists |
| Sessions (IP address, browser, operating system, device) | Security, "Where you're signed in", rate limits | Up to 30 days per session |
| Your devices: for each phone, tablet or computer you use, its kind, model, browser, operating system and version, screen size, time zone and language; whether the app is installed there and when it was last opened installed; whether notifications are allowed there; its push token; the app's install offers there and what came of them; a random device label kept in the `app_device` cookie (up to 400 days, renewed while used, never used to sign in) | To offer the app and ask for notifications only where they are missing, to send notifications to the devices you turned them on for, and to recognise an iPhone's Safari and its Home Screen app as one phone (matched from these few facts, never from your position or anything you type) | While your account exists |
| Connected apps (which AI apps you connected, the access you granted, what each changed) | To let you see and end each connection | While connected; the record of changes while your account exists |
| Error reports (your account id, never your content; screen recordings masked) | To fix bugs | TODO: retention |
| Your agreement to these texts (version, time) | To show what you agreed to | While your account exists |

## Cookies and local storage

- The session cookies, to keep you signed in.
- The `app_device` cookie described above.
- The app's offline copy of your data on your device (IndexedDB and the browser's file storage), so it works without a connection. It is removed from the device when you delete your account there, and from your other devices the next time they open the app online after the account is deleted.

## Who else processes it

Hosting: TODO. Object storage: TODO. Google and Apple (sign-in). Novu (notifications, and the emails that confirm your email or set a new password). Firebase Cloud Messaging (push). Sentry (error reports). TODO: any other processor.

## Your rights

Download your data from Profile → Download my data. Delete your account from Profile → Delete my account (after leaving or deleting your teams; 30-day grace, during which signing in again keeps it). See and end your sessions from Profile → Where you're signed in. For anything else, write to the privacy contact. TODO: the authority you can complain to.

## What deletion removes and what stays

Removed: your account, profile, sessions, devices, connected apps, your journal entries and files (also the copies in file storage), your personal team. Stays: teams you created and left stay with their members (without your name as creator); invitations other teams sent to your email stay with those teams; the operators' record of actions they took on your account (by account id only).

## Children

TODO: minimum age.

## Changes

We tell you before material changes apply and ask you to agree again in the app.
