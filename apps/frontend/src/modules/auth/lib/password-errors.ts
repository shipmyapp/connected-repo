import { PASSWORD_MIN_LENGTH } from "@connected-repo/zod-schemas/account.zod";

/** What Better Auth's client returns as `error`. */
export type AuthClientError = { code?: string; status?: number; message?: string };

/**
 * Better Auth's error codes, and the backend's own limit (TOO_MANY_ATTEMPTS,
 * 429), in plain words. From Kosh 0532177.
 */
export const passwordErrorText = (error: AuthClientError, fallback: string): string => {
	if (error.status === 429 || error.code === "TOO_MANY_ATTEMPTS") {
		return "Too many tries. Wait a few minutes, then try again.";
	}
	switch (error.code) {
		case "INVALID_EMAIL_OR_PASSWORD":
			return "That email and password don't match. Try again, or set a new password.";
		case "USER_ALREADY_EXISTS":
		case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
			return "There's already an account for this email. Sign in instead, or set a new password if you signed up with Google or Apple.";
		case "PASSWORD_TOO_SHORT":
			return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
		case "PASSWORD_TOO_LONG":
			return "That password is too long.";
		case "INVALID_EMAIL":
			return "Enter an email like name@example.com.";
		case "INVALID_TOKEN":
			return "This link has expired or was already used. Ask for a new one from the sign-in page.";
		default:
			return fallback;
	}
};

/** A password sign-in refused only because the address is not confirmed yet. */
export const needsEmailConfirmation = (error: AuthClientError): boolean =>
	error.code === "EMAIL_NOT_VERIFIED";
