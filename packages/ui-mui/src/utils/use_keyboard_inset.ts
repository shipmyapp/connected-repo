import { useEffect, useState } from "react";

/** How much of the bottom of the page the on-screen keyboard covers, in pixels. */
export function keyboardInsetOf(
	layoutHeight: number,
	visual: { height: number; offsetTop: number },
) {
	return Math.max(0, Math.round(layoutHeight - visual.height - visual.offsetTop));
}

/** Below this a change is browser chrome (an address bar sliding away), not a keyboard. */
export const MIN_KEYBOARD_PX = 80;

/** The inset to apply: the keyboard's height, or 0 for anything smaller than a keyboard. */
export const keyboardInsetFor = (
	layoutHeight: number,
	visual: { height: number; offsetTop: number },
): number => {
	const inset = keyboardInsetOf(layoutHeight, visual);
	return inset >= MIN_KEYBOARD_PX ? inset : 0;
};

/**
 * Phones keep the page where it was and slide the keyboard over it, so a sheet
 * docked to the bottom ends up underneath. The visual viewport is the part
 * still showing; the gap below it is the keyboard. Only the component that
 * reads this re-renders (a sheet sets its own margin from it): the page's own
 * layout never moves, since a layout shift while the keyboard opens dismissed
 * it again on iOS. From MyPropInfo, through Kosh (becceac).
 */
export function useKeyboardInset(isActive = true) {
	const [inset, setInset] = useState(0);

	useEffect(() => {
		const visual = typeof window === "undefined" ? undefined : window.visualViewport;
		if (!isActive || !visual) {
			setInset(0);
			return;
		}
		const update = () => setInset(keyboardInsetFor(window.innerHeight, visual));
		update();
		visual.addEventListener("resize", update);
		visual.addEventListener("scroll", update);
		return () => {
			visual.removeEventListener("resize", update);
			visual.removeEventListener("scroll", update);
		};
	}, [isActive]);

	return inset;
}
