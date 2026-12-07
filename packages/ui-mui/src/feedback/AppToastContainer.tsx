import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ToastContainer, type ToastContainerProps } from "react-toastify";
import { useThemeMode } from "../theme/ThemeContext";

/**
 * Toasts live in their own element on `<body>`, kept out of `aria-hidden`. An
 * open MUI Dialog sets `aria-hidden` on every other child of `<body>`,
 * `#root` included, so a toast said while a dialog stayed open was never read
 * out by a screen reader.
 */
const useToastHost = (): HTMLElement => {
	const [host] = useState(() => {
		const element = document.createElement("div");
		element.setAttribute("data-app-toasts", "");
		return element;
	});
	useLayoutEffect(() => {
		document.body.appendChild(host);
		const observer = new MutationObserver(() => {
			if (host.hasAttribute("aria-hidden")) host.removeAttribute("aria-hidden");
		});
		observer.observe(host, { attributes: true, attributeFilter: ["aria-hidden"] });
		return () => {
			observer.disconnect();
			host.remove();
		};
	}, [host]);
	return host;
};

/**
 * react-toastify's container in the app's resolved mode. Never pass the
 * theme setting itself: it can be "system", which Toastify has no theme
 * for, and toasts then drew white text on a white card (both
 * apps). The CSS import (`react-toastify/dist/ReactToastify.css`) stays in
 * each app's entry.
 */
export const AppToastContainer = (props: ToastContainerProps) => {
	const { actualMode } = useThemeMode();
	const host = useToastHost();
	return createPortal(
		<ToastContainer
			position="top-right"
			autoClose={5000}
			closeOnClick
			pauseOnHover
			draggable
			{...props}
			theme={actualMode}
		/>,
		host,
	);
};
