import { userImageZod } from "@connected-repo/zod-schemas/user.zod";
import { APIError } from "better-auth/api";

/**
 * Better Auth stores any string as a person's picture, but every answer that
 * shows the person checks it against `userImageZod`: a value saved here and
 * refused there is a 500 for them and their teammates.
 */
const isUserImage = (image: unknown) =>
	image === undefined || userImageZod.nullable().safeParse(image).success;

/** Sign-up: a picture that cannot be shown is left out; it never stops an account. */
export const withUsableImage = <T extends { image?: unknown }>(user: T) =>
	isUserImage(user.image) ? user : { ...user, image: null };

/** Profile update: the caller chose the picture, so they are told. */
export const assertUserImage = (user: { image?: unknown }) => {
	if (isUserImage(user.image)) return;
	throw new APIError("BAD_REQUEST", {
		code: "INVALID_IMAGE",
		message: "Use a web address (https://…) for the picture.",
	});
};
