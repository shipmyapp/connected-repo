/**
 * What a push carries for the device beyond its words (Firebase shows the
 * push itself, so it rides in the web-push fields): the page a tap opens
 * (`data.url` for the app's own handler, `fcmOptions.link` for Firebase's;
 * the service worker reads both, root ADR-041), the app's icon and its
 * monochrome badge (Android draws the badge from its alpha). Pictures come
 * from the origin the push links to, so a team host shows its own.
 */
export const fcmTapTo = (input: { path: string; url: string }) => {
	const origin = new URL(input.url).origin;
	return {
		fcm: async () => ({
			_passthrough: {
				body: {
					data: { url: input.path },
					webpush: {
						notification: {
							icon: `${origin}/android-chrome-192x192.png`,
							badge: `${origin}/badge-96x96.png`,
						},
						fcmOptions: { link: input.url },
					},
				},
			},
		}),
	};
};
