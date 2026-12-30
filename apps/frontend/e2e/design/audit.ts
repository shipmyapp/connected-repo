/**
 * What a browser can measure of docs/design/direction.md, read from the rendered
 * screen: a `transition: all` from a library, a label a theme shrank or a row that
 * overflows at 390px is invisible to a search of the source.
 *
 * `auditScreen` runs inside the page, so it must not use anything outside itself.
 * Each check is proven on a faulty page in `design.spec.ts`; the judgement a browser
 * cannot make is in the `design-direction` skill.
 */
export interface Finding {
	check: string;
	where: string;
	detail: string;
}

export const auditScreen = ({ isPhone }: { isPhone: boolean }): Finding[] => {
	const findings = new Map<string, Finding>();
	const nameOf = (el: Element) => {
		const parts: string[] = [];
		for (let e: Element | null = el; e && e !== document.body && parts.length < 3; ) {
			const mui = [...e.classList].find((c) => /^Mui[A-Z]\w+-root$/.test(c));
			parts.unshift(e.tagName.toLowerCase() + (mui ? `.${mui}` : ""));
			e = e.parentElement;
		}
		const words = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40);
		return `${parts.join(" > ")}${words ? ` "${words}"` : ""}`;
	};
	const report = (check: string, el: Element, detail: string) => {
		const where = nameOf(el);
		findings.set(`${check}|${where}|${detail}`, { check, where, detail });
	};

	const isShown = (el: Element) => {
		if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
		const box = el.getBoundingClientRect();
		return box.width > 1 && box.height > 1;
	};
	const hasOwnWords = (el: Element) =>
		[...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue?.trim());
	/** Under an open dialog the screen behind it is not what the person is looking at. */
	const dialogs = [...document.querySelectorAll('[role="dialog"]')].filter(isShown);
	const scope = dialogs.at(-1) ?? document.body;
	const shown = [...scope.querySelectorAll("*")].filter(
		(el) => isShown(el) && !el.closest('[aria-hidden="true"], [data-app-toasts]'),
	);

	// Colours as the browser paints them, whatever notation the style uses.
	const canvas = document.createElement("canvas");
	canvas.width = 1;
	canvas.height = 1;
	const pen = canvas.getContext("2d", { willReadFrequently: true });
	type Colour = [number, number, number, number];
	const parsed = new Map<string, Colour>();
	const colourOf = (css: string): Colour => {
		const known = parsed.get(css);
		if (known) return known;
		if (!pen) return [0, 0, 0, 0];
		pen.clearRect(0, 0, 1, 1);
		pen.fillStyle = css;
		pen.fillRect(0, 0, 1, 1);
		const [r = 0, g = 0, b = 0, a = 0] = pen.getImageData(0, 0, 1, 1).data;
		const colour: Colour = [r, g, b, a / 255];
		parsed.set(css, colour);
		return colour;
	};
	const over = (top: Colour, below: Colour): Colour => {
		const mix = (i: 0 | 1 | 2) => top[i] * top[3] + below[i] * (1 - top[3]);
		return [mix(0), mix(1), mix(2), 1];
	};
	/** What is painted behind an element, or null when a picture or a gradient is. */
	const backdropOf = (el: Element): Colour | null => {
		const layers: Colour[] = [];
		for (let e: Element | null = el; e; e = e.parentElement) {
			const style = getComputedStyle(e);
			if (style.backgroundImage !== "none") return null;
			const layer = colourOf(style.backgroundColor);
			if (layer[3] > 0) layers.push(layer);
			if (layer[3] === 1) break;
		}
		return layers.reduceRight<Colour>((below, top) => over(top, below), [255, 255, 255, 1]);
	};
	const luminance = ([r, g, b]: Colour) => {
		const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((v) => {
			const s = v / 255;
			return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
	};

	// §5: nothing makes the page scroll sideways, or hangs off the screen unreachable.
	const width = document.documentElement.clientWidth;
	const pageWidth = document.documentElement.scrollWidth;
	if (pageWidth > width + 1) {
		report("overflow", document.documentElement, `the page is ${pageWidth}px wide on ${width}px`);
	}
	const isContained = (el: Element) => {
		for (let e = el.parentElement; e; e = e.parentElement) {
			if (getComputedStyle(e).overflowX !== "visible") return true;
		}
		return false;
	};

	const isBox = (el: Element) => {
		const style = getComputedStyle(el);
		if (Number.parseFloat(style.borderTopLeftRadius) < 4) return false;
		const hasBorder =
			Number.parseFloat(style.borderTopWidth) > 0 && colourOf(style.borderTopColor)[3] > 0;
		return hasBorder || style.boxShadow !== "none";
	};
	const HEADINGS = "h1, h2, h3, h4, h5, h6";

	for (const el of shown) {
		const style = getComputedStyle(el);
		const box = el.getBoundingClientRect();

		if (style.position !== "absolute" && style.position !== "fixed") {
			if ((box.right > width + 1 || box.left < -1) && !isContained(el)) {
				report("spill", el, `runs from ${Math.round(box.left)} to ${Math.round(box.right)}px`);
			}
		}

		// §7: `all` animates layout too. It is every element's default: only a duration counts.
		if (
			style.transitionProperty.split(",").some((p) => p.trim() === "all") &&
			style.transitionDuration.split(",").some((d) => Number.parseFloat(d) >= 0.05)
		) {
			report("transition", el, "transition: all; name the properties");
		}

		// §4 and the brief's refusals: the marks of a generated screen.
		if (style.backgroundClip === "text" && style.backgroundImage !== "none") {
			report("gradient-text", el, "words painted with a gradient");
		}
		if (style.backdropFilter !== "none" && !el.closest("header")) {
			report("glass", el, `backdrop-filter outside the app bar`);
		}
		const left = Number.parseFloat(style.borderLeftWidth);
		const right = Number.parseFloat(style.borderRightWidth);
		if (
			Number.parseFloat(style.borderTopLeftRadius) >= 4 &&
			Math.max(left, right) >= 3 &&
			Math.min(left, right) <= 1
		) {
			report("stripe", el, "a thick line down one side of a rounded box");
		}
		if (el.querySelector(HEADINGS) && isBox(el)) {
			for (let e = el.parentElement; e && e !== scope; e = e.parentElement) {
				if (!isBox(e)) continue;
				report("nested", el, "a box inside a box; group with space or a divider");
				break;
			}
		}
		// §8: an icon alone says nothing to a screen reader.
		if (
			el.matches('button, a[href], [role="button"]') &&
			!el.textContent?.trim() &&
			!el.getAttribute("aria-label") &&
			!el.getAttribute("aria-labelledby") &&
			!el.getAttribute("title") &&
			!el.querySelector("img[alt]:not([alt='']), svg title, [aria-label]")
		) {
			report("unnamed", el, "a control with an icon and no aria-label");
		}

		// §5: a finger needs 44px. Links inside a sentence are exempt, as WCAG exempts them.
		if (
			isPhone &&
			el.matches('button, [role="button"], [role="tab"], select, textarea, nav a, header a')
		) {
			// A control drawn small may keep its hit area in an absolute `::after`.
			const halo = getComputedStyle(el, "::after");
			const grows = halo.content !== "none" && halo.position === "absolute";
			const w = Math.max(box.width, (grows && Number.parseFloat(halo.width)) || 0);
			const h = Math.max(box.height, (grows && Number.parseFloat(halo.height)) || 0);
			if (h < 43.5 || w < 43.5) {
				report("target", el, `${Math.round(w)}×${Math.round(h)}px, under 44px`);
			}
		}

		if (!hasOwnWords(el)) continue;

		// voice.md: an icon comes from the icon set, never an emoji.
		if (/(?![©®™])\p{Extended_Pictographic}/u.test(el.textContent ?? "")) {
			report("emoji", el, "an emoji in the app's own words");
		}

		// §5: words are wrapped or shortened with an ellipsis, never cut by the edge of a box.
		for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
			const frame = getComputedStyle(e);
			if (frame.overflowX === "auto" || frame.overflowX === "scroll") break;
			if (frame.overflowX === "visible") continue;
			const edge = e.getBoundingClientRect();
			if (frame.textOverflow !== "ellipsis" && box.right > edge.right + 1) {
				report("cut-off", el, `${Math.round(box.right - edge.right)}px past the box that hides it`);
			}
			break;
		}

		// §3: nothing under 12px, measured after a drawing is scaled.
		const scale = el instanceof SVGGraphicsElement ? Math.abs(el.getScreenCTM()?.a ?? 1) : 1;
		const size = Number.parseFloat(style.fontSize) * scale;
		if (size < 11.9) report("tiny", el, `words at ${Math.round(size * 10) / 10}px, under 12px`);

		// §2: 4.5:1, or 3:1 for large words. A disabled control is exempt.
		if (el.closest(':disabled, [aria-disabled="true"], .Mui-disabled')) continue;
		const backdrop = backdropOf(el);
		if (!backdrop) continue;
		let fade = 1;
		for (let e: Element | null = el; e; e = e.parentElement) {
			fade *= Number.parseFloat(getComputedStyle(e).opacity);
		}
		const [r, g, b, a] = colourOf(style.color);
		const [hi = 0, lo = 0] = [luminance(over([r, g, b, a * fade], backdrop)), luminance(backdrop)]
			.sort((x, y) => y - x)
			.map((l) => l + 0.05);
		const isLarge = size >= 24 || (size >= 18.66 && Number.parseInt(style.fontWeight, 10) >= 700);
		const floor = isLarge ? 3 : 4.5;
		if (hi / lo < floor) report("contrast", el, `${(hi / lo).toFixed(2)}:1, needs ${floor}:1`);
	}

	// §1: one filled main button on a screen, or in the dialog over it.
	const filled = shown.filter((el) =>
		el.matches(".MuiButton-contained.MuiButton-colorPrimary, .MuiFab-primary"),
	);
	if (filled.length > 1 && filled[1]) {
		const labels = filled.map((el) => `"${el.textContent?.trim()}"`).join(", ");
		report("main-action", filled[1], `${filled.length} filled primary buttons: ${labels}`);
	}

	// §3: one h1, and it is on the first screen.
	if (scope === document.body) {
		const titles = shown.filter((el) => el.matches("h1"));
		if (titles.length !== 1) report("title", document.body, `${titles.length} h1 on the screen`);
		for (const title of titles) {
			if (title.getBoundingClientRect().top + scrollY > innerHeight) {
				report("title", title, "the h1 starts below the first screen");
			}
		}
	}

	return [...findings.values()];
};
