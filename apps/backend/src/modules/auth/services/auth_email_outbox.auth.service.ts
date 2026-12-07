import { isTest } from "@backend/configs/env.config";
import type { AuthEmailKind } from "./auth_email.auth.service";

type OutboxEntry = { kind: AuthEmailKind; url: string; at: number };

/**
 * Under NODE_ENV=test only: the sign-in emails this process was asked to
 * send, newest last, so the backend tests and the browser tests (through
 * `GET /api/test/auth-emails`) can follow a link without Novu. In memory,
 * per process, a few per address. Every other environment records nothing.
 */
const outbox = new Map<string, OutboxEntry[]>();
const KEPT_PER_ADDRESS = 5;

const keyOf = (email: string) => email.trim().toLowerCase();

export const recordAuthEmail = (email: string, entry: Omit<OutboxEntry, "at">): void => {
	if (!isTest) return;
	const key = keyOf(email);
	const kept = [...(outbox.get(key) ?? []), { ...entry, at: Date.now() }];
	outbox.set(key, kept.slice(-KEPT_PER_ADDRESS));
};

/** The newest sign-in email sent to an address (of one kind, if given). */
export const lastAuthEmail = (email: string, kind?: AuthEmailKind): OutboxEntry | null => {
	if (!isTest) return null;
	const sent = (outbox.get(keyOf(email)) ?? []).filter((e) => !kind || e.kind === kind);
	return sent.at(-1) ?? null;
};
