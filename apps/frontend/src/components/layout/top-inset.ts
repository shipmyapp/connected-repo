import { useLayoutEffect } from "react";

/**
 * The height of the strip above every page (the update strip, `components/pwa/UpdateBanner.tsx`),
 * kept as a CSS variable on the document: 0 when there is none. It sits in the page's flow and
 * pushes the page down; what else is pinned to the top (the app bar, the offline banner, the
 * route progress bar) sits below it, and full-height layouts take it off their height, so the
 * strip never covers the app. A new element pinned to the top uses `top: TOP_INSET`; a new
 * full-height layout `calc(100vh - ${TOP_INSET})`.
 */
const TOP_INSET_VAR = "--app-top-inset";
export const TOP_INSET = `var(${TOP_INSET_VAR}, 0px)`;

/** Keep the inset equal to this element's height while it is on screen. */
export function useTopInset(element: HTMLElement | null): void {
	useLayoutEffect(() => {
		if (!element) return;
		const root = document.documentElement;
		const measure = () => root.style.setProperty(TOP_INSET_VAR, `${element.offsetHeight}px`);
		measure();
		// Its words change (downloading → updating) and wrap differently on a phone.
		const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
		observer?.observe(element);
		return () => {
			observer?.disconnect();
			root.style.removeProperty(TOP_INSET_VAR);
		};
	}, [element]);
}
