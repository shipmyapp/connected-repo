import { TopProgressBar } from "@frontend/components/layout/TopProgressBar";
import { UpdateBanner } from "@frontend/components/pwa/UpdateBanner";
import { useServiceWorkerNavigation } from "@frontend/hooks/use-service-worker-navigation";
import { Outlet } from "react-router";

export const RootLayout = () => {
	// A notification tap shows its screen in this window, through the router: no reload,
	// so the DataWorker and any pending writes carry on.
	useServiceWorkerNavigation();
	return (
		<>
			{/* First in the flow: its own row above every page, which it pushes down. */}
			<UpdateBanner />
			<TopProgressBar />
			<Outlet />
		</>
	);
};
