import { escapeHtml } from "./html";

/**
 * The frame every email is drawn in (formerly the Novu layout `app`): a grey
 * page, the message's own card, and a footer naming the address it went to.
 * Code-defined workflows render their own HTML, so the layout is a function
 * here rather than a dashboard layout. Email clients ignore style sheets, so
 * it is tables and inline styles only. Email cannot read the app's theme, so
 * its colours repeat the theme's by hand (the button is the theme's primary,
 * `packages/ui-mui/src/theme/theme.config.tsx`); a palette change updates them
 * in the same commit.
 */
export const appEmail = (input: {
	/** The card: `emailCard(...)`, or a body of its own. */
	content: string;
	/** The subscriber's address, for the footer line; absent leaves the line out. */
	recipientEmail?: string | null;
	/** Where the person changes which emails arrive; absent for an invitation. */
	settingsUrl?: string;
}): string => {
	const footer = [
		input.recipientEmail ? `You're getting this at ${escapeHtml(input.recipientEmail)}.` : "",
		input.settingsUrl
			? `<a href="${escapeHtml(input.settingsUrl)}" style="color:#59636e;">Change what reaches you by email</a>.`
			: "",
	]
		.filter(Boolean)
		.join(" ");
	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="color-scheme" content="light">
	<meta name="supported-color-schemes" content="light">
</head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2328;">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;">
		<tr><td align="center" style="padding:40px 16px;">
			${input.content}
			<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
				<tr><td align="center" style="padding:20px 8px 0;font-size:12px;line-height:18px;color:#59636e;">${footer}</td></tr>
			</table>
		</td></tr>
	</table>
</body>
</html>`;
};

/**
 * One message as a card: a headline, its paragraphs and one button. Every
 * text is escaped here; `paragraphs` are plain text, one per paragraph.
 */
export const emailCard = (input: {
	title: string;
	paragraphs: string[];
	button: { url: string; label: string };
}): string => {
	const paragraphs = input.paragraphs
		.map((text) => `<p style="margin:0 0 16px;">${escapeHtml(text)}</p>`)
		.join("\n");
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e5e8;border-radius:10px;">
	<tr><td style="padding:32px 40px 36px;font-size:15px;line-height:23px;color:#1f2328;">
<h1 style="margin:0 0 16px;font-size:24px;line-height:30px;font-weight:600;color:#1f2328;">${escapeHtml(input.title)}</h1>
${paragraphs}
<p style="margin:8px 0 0;"><a href="${escapeHtml(input.button.url)}" style="display:inline-block;background:#0069d9;color:#ffffff;text-decoration:none;font-size:15px;line-height:20px;font-weight:600;padding:12px 22px;border-radius:6px;">${escapeHtml(input.button.label)}</a></p>
	</td></tr>
</table>`;
};
