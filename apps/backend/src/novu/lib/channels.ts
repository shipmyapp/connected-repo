/**
 * The channel switches `notify()` puts on a person's notification
 * (`channelsFor`, `@connected-repo/zod-schemas/notifications/notifications`).
 * Each step runs only when its channel is on. A trigger without them (one
 * queued before they existed, an operator's check) keeps the old behaviour:
 * in-app and push, no email.
 */
export const CHANNEL_FLAGS = {
	inApp: { type: "boolean" },
	push: { type: "boolean" },
	email: { type: "boolean" },
} as const;

type Flags = { inApp?: boolean; push?: boolean; email?: boolean };

export const skipInApp = (payload: Flags) => () => payload.inApp === false;
export const skipPush = (payload: Flags) => () => payload.push === false;
export const skipEmail = (payload: Flags) => () => payload.email !== true;
