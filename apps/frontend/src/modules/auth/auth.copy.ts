/**
 * The sign-in pages' shared words (docs/design/voice.md): what failed, then
 * what to do; never a raw error or a code.
 */
export const authCopy = {
	googleDidNotStart: "Google sign-in didn't start. Try again in a moment.",
	appleDidNotStart: "Apple sign-in didn't start. Try again in a moment.",
	/** `?error=` on the sign-in page: from Better Auth's callback, or a link that failed. */
	signInError: (code: string): string =>
		({
			oauth_failed: "Google couldn't sign you in. Try again.",
			state_mismatch: "That sign-in took too long and was cancelled. Try again.",
			callback_error: "Google couldn't finish signing you in. Try again.",
			verify_failed:
				"That confirmation link has expired or was already used. Sign in to get a new one.",
		})[code] ?? "Sign-in didn't work. Try again.",
} as const;
