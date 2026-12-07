import { LoginPage } from "@frontend/modules/auth/pages/Login.page";
import { ResetPasswordPage } from "@frontend/modules/auth/pages/ResetPassword.page";
import NoAccessPage from "@frontend/tenant/pages/NoAccess.page";
import { Navigate, Route, Routes, useSearchParams } from "react-router";

const AuthErrorRedirect = () => {
	const [searchParams] = useSearchParams();
	const error = searchParams.get("error");

	// Redirect to login page with error parameter
	return <Navigate to={`/auth/login?error=${error || "unknown_error"}`} replace />;
};

/**
 * Where an email-confirmation link lands (from Kosh 0532177). On success the
 * person is already signed in, so they go straight in; a used or expired link
 * goes back to sign-in with a note.
 */
const EmailVerifiedRedirect = () => {
	const [searchParams] = useSearchParams();
	return (
		<Navigate
			to={searchParams.has("error") ? "/auth/login?error=verify_failed" : "/dashboard"}
			replace
		/>
	);
};

const AuthRouter = () => {
	return (
		<Routes>
			<Route path="/">
				<Route index element={<Navigate to="/auth/login" />} />
				<Route path="login" element={<LoginPage />} />
				<Route path="reset-password" element={<ResetPasswordPage />} />
				<Route path="verified" element={<EmailVerifiedRedirect />} />
				<Route path="no-access" element={<NoAccessPage />} />
				<Route path="error" element={<AuthErrorRedirect />} />
			</Route>
		</Routes>
	);
};

export default AuthRouter;
