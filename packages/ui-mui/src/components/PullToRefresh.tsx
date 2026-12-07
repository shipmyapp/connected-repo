import RefreshIcon from "@mui/icons-material/Refresh";
import Box from "@mui/material/Box";
import { keyframes } from "@mui/material/styles";
import { useEffect, useRef, useState } from "react";
import { gestureOf, mayStartPull, PULL_TRIGGER_PX, pullDistance } from "../utils/pull_gesture";

const spin = keyframes`
	to { transform: rotate(360deg); }
`;

export interface PullToRefreshProps {
	/** Listen for pulls at all; off where the browser has its own (outside an installed app). */
	enabled: boolean;
	/** The refresh; the indicator spins until it settles, and a failure is the caller's to show. */
	onRefresh: () => Promise<unknown>;
	/** Where the indicator comes from: the bottom edge of the app bar. */
	top?: string;
}

/**
 * Pull down at the top of the page to refresh it. An installed app has no
 * reload button and, on an iPhone, no pull of its own: this draws one. A
 * round arrow follows the finger, turns as it comes, takes the accent once
 * letting go will refresh, and spins while `onRefresh` runs (under reduced
 * motion it holds still and only takes the accent). Touch only, at the top of the page only; never from inside
 * or under an open dialog or drawer, never for a sideways swipe. The
 * indicator is fixed over the page, so nothing in the layout moves. From Kosh
 * becceac, which took it from MyPropInfo.
 */
export function PullToRefresh({ enabled, onRefresh, top = "56px" }: PullToRefreshProps) {
	const [pull, setPull] = useState(0);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const refreshing = useRef(false);
	const onRefreshRef = useRef(onRefresh);
	onRefreshRef.current = onRefresh;

	useEffect(() => {
		if (!enabled) return;
		let start: { x: number; y: number } | null = null;
		let isPulling = false;
		let distance = 0;
		const atTop = () => (document.scrollingElement?.scrollTop ?? window.scrollY) <= 0;
		const cancel = () => {
			start = null;
			isPulling = false;
			distance = 0;
			setPull(0);
		};

		const onStart = (event: TouchEvent) => {
			const touch = event.touches[0];
			const mayPull =
				touch !== undefined &&
				event.touches.length === 1 &&
				!refreshing.current &&
				atTop() &&
				mayStartPull(event.target, document);
			start = mayPull ? { x: touch.clientX, y: touch.clientY } : null;
			isPulling = false;
			distance = 0;
		};
		const onMove = (event: TouchEvent) => {
			const touch = event.touches[0];
			if (start === null || !touch) return;
			if (event.touches.length > 1) return cancel();
			const dx = touch.clientX - start.x;
			const dy = touch.clientY - start.y;
			if (!isPulling) {
				const gesture = gestureOf(dx, dy);
				if (gesture === "undecided") return;
				if (gesture === "other") return cancel();
				isPulling = true;
			}
			// Scrolled away from the top meanwhile: this is a scroll, not a pull.
			if (!atTop()) return cancel();
			distance = pullDistance(dy);
			setPull(distance);
		};
		const onEnd = () => {
			if (start === null) return;
			const isReady = isPulling && distance >= PULL_TRIGGER_PX;
			start = null;
			isPulling = false;
			if (!isReady) {
				setPull(0);
				return;
			}
			refreshing.current = true;
			setIsRefreshing(true);
			setPull(PULL_TRIGGER_PX * 0.75);
			void onRefreshRef
				.current()
				.catch(() => undefined)
				.finally(() => {
					refreshing.current = false;
					setIsRefreshing(false);
					setPull(0);
				});
		};

		document.addEventListener("touchstart", onStart, { passive: true });
		document.addEventListener("touchmove", onMove, { passive: true });
		document.addEventListener("touchend", onEnd);
		document.addEventListener("touchcancel", cancel);
		return () => {
			document.removeEventListener("touchstart", onStart);
			document.removeEventListener("touchmove", onMove);
			document.removeEventListener("touchend", onEnd);
			document.removeEventListener("touchcancel", cancel);
		};
	}, [enabled]);

	if (!(pull > 4 || isRefreshing)) return null;
	const isReady = pull >= PULL_TRIGGER_PX || isRefreshing;
	return (
		<Box
			role={isRefreshing ? "status" : undefined}
			aria-label={isRefreshing ? "Refreshing" : undefined}
			data-ready={isReady}
			sx={{
				position: "fixed",
				top,
				left: "50%",
				zIndex: (theme) => theme.zIndex.appBar + 1,
				display: "grid",
				placeItems: "center",
				width: 40,
				height: 40,
				ml: "-20px",
				borderRadius: "50%",
				bgcolor: "background.paper",
				boxShadow: 3,
				color: isReady ? "primary.main" : "text.secondary",
				pointerEvents: "none",
				"& svg": isRefreshing ? { animation: `${spin} 800ms linear infinite` } : undefined,
				"@media (prefers-reduced-motion: reduce)": {
					transition: "none !important",
					"& svg": { animation: "none" },
				},
			}}
			style={{
				transform: `translateY(${Math.round(pull - 28)}px)`,
				opacity: Math.min(1, pull / 32),
				transition: isRefreshing || pull === 0 ? "transform 200ms ease-out, opacity 200ms" : "none",
			}}
		>
			<RefreshIcon
				aria-hidden
				fontSize="small"
				style={isRefreshing ? undefined : { transform: `rotate(${Math.round(pull * 4)}deg)` }}
			/>
		</Box>
	);
}
