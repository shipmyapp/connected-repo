// /reset (root ADR-056): forget the installed app's code (its service workers and Cache Storage)
// and open the app from the server. The same as Reset app on the error screens
// (src/lib/app-update/app-update.ts resetApp). Never IndexedDB, OPFS, localStorage or cookies:
// they hold the device's unsynced offline writes, its media and the sign-in.
// Served by nginx outside the service worker, never cached or precached. Each step says itself.
const say = (text) => {
	const step = document.getElementById("step");
	if (step) step.textContent = text;
};

(async () => {
	say("Clearing the saved app…");
	try {
		const registrations = navigator.serviceWorker
			? await navigator.serviceWorker.getRegistrations()
			: [];
		await Promise.all(registrations.map((registration) => registration.unregister()));
	} catch {
		// Nothing registered, or no service workers here.
	}
	try {
		const names = self.caches ? await caches.keys() : [];
		await Promise.all(names.map((name) => caches.delete(name)));
	} catch {
		// No Cache Storage here.
	}
	say("Opening the app…");
	window.location.replace("/");
})();
