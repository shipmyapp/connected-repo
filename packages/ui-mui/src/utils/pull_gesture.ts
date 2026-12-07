/** How far the indicator must come, after damping, before letting go refreshes. */
export const PULL_TRIGGER_PX = 64;
const PULL_MAX_PX = 96;
/** Pulls feel heavy, as on iOS: the indicator travels half as far as the finger. */
const DAMPING = 0.5;
/** Movement under this many pixels does not yet say whether it is a pull or a swipe. */
const SLOP_PX = 8;

/** How far the indicator has come for a finger that has pulled `dy` pixels down. */
export const pullDistance = (dy: number): number =>
	Math.max(0, Math.min(PULL_MAX_PX, dy * DAMPING));

/**
 * What a finger that moved `dx`, `dy` from where it touched down is doing:
 * too little to say yet, pulling down, or something else (a sideways swipe,
 * a drawer's own swipe, a scroll up) that the pull leaves alone.
 */
export const gestureOf = (dx: number, dy: number): "undecided" | "pull" | "other" => {
	if (Math.abs(dx) < SLOP_PX && Math.abs(dy) < SLOP_PX) return "undecided";
	return dy > 0 && dy > Math.abs(dx) ? "pull" : "other";
};

/** Overlays that scroll and swipe on their own: a touch inside one is never a pull. */
const OVERLAY = "[role='dialog'], [role='presentation'], [aria-modal='true'], .MuiDrawer-root";

/**
 * Whether a touch that starts on `target` may become a pull: not inside an
 * overlay, none open (an open dialog or drawer owns the screen), and no box
 * between it and the page scrolled down (that box scrolls first).
 */
export const mayStartPull = (target: EventTarget | null, doc: Document): boolean => {
	if (doc.querySelector("[aria-modal='true']")) return false;
	if (!(target instanceof Element)) return true;
	if (target.closest(OVERLAY)) return false;
	for (let box: Element | null = target; box; box = box.parentElement) {
		if (box.scrollTop > 0) return false;
	}
	return true;
};
