import { describeError } from "@connected-repo/ui-mui/utils/rpc_errors";
import type {
	NotificationPreferences,
	NotificationPreferencesView,
} from "@connected-repo/zod-schemas/notifications/notifications";
import { useOnlineStatus } from "@frontend/hooks/useOnlineStatus";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";

/**
 * The person's notification choices (root ADR-059), online only: they live on
 * the account and only the server applies them, so nothing is queued offline;
 * the page says so instead. A switch moves at once and goes back if the
 * server refuses.
 */
export const useNotificationPreferences = () => {
	const queryClient = useQueryClient();
	const isOnline = useOnlineStatus();
	const queryKey = orpc.notifications.preferences.queryOptions().queryKey;
	const query = useQuery({
		...orpc.notifications.preferences.queryOptions(),
		enabled: isOnline,
		staleTime: 60_000,
	});
	const mutation = useMutation(
		orpc.notifications.setPreferences.mutationOptions({
			onMutate: async ({ preferences }) => {
				await queryClient.cancelQueries({ queryKey });
				const before = queryClient.getQueryData<NotificationPreferencesView>(queryKey);
				if (before) queryClient.setQueryData(queryKey, { ...before, preferences });
				return { before };
			},
			onError: (error, _input, context) => {
				if (context?.before) queryClient.setQueryData(queryKey, context.before);
				toast.error(describeError(error));
			},
			onSuccess: (view) => queryClient.setQueryData(queryKey, view),
		}),
	);
	return {
		view: query.data,
		isLoading: query.isPending && isOnline,
		isError: query.isError,
		refetch: () => void query.refetch(),
		isOnline,
		isSaving: mutation.isPending,
		save: (preferences: NotificationPreferences) => mutation.mutate({ preferences }),
	};
};
