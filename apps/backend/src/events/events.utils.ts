import {
	journalEntryCreatedFanoutTaskDef,
	notificationDispatchTaskDef,
	subscriptionAlertWebhookTaskDef,
	userCreatedEventDef,
	userDeletedEventDef,
	userReminderTaskDef,
} from "@backend/events/events.schema";
import { journalEntryCreatedFanoutHandler } from "@backend/modules/journal-entries/notifications/created_fanout.notifications.journal_entries";
import { reminderNotificationJournalEntryHandler } from "@backend/modules/journal-entries/notifications/reminder.notifications.journal_entries";
import { notificationDispatchHandler } from "@backend/modules/notifications/services/dispatch.notifications.service";
import { userCreatedNotificationHandler } from "@backend/modules/users/notifications/user_created.notifications.user";
import { userDeletedNotificationHandler } from "@backend/modules/users/notifications/user_deleted.notifications.user";
import { SsrfBlockedError } from "@backend/modules/webhook_calls/handlers/ssrf_guard.utils";
import { subscriptionAlertWebhookHandler } from "@backend/modules/webhook_calls/handlers/subscription_alert_webhook.handler";
import { captureBackendException } from "@backend/utils/backend-error-tracking.utils";
import { logger } from "@backend/utils/logger.utils";
import axios from "axios";
import type { Query } from "orchid-orm";
import { createEventHandler, createTaskHandler } from "pg-tbus";
import { reportTaskFailures } from "./task_failures";
import { tbus } from "./tbus";

/**
 * Adapter for running pg-tbus queries within an Orchid ORM transaction
 * context. Pass the per-request `Query` so the bus insert participates in the
 * same transaction as the caller's writes.
 */
export const orchidToTbusQueryAdapter = (queryCtx: Query) => {
	return async <T = unknown>(props: {
		text: string;
		values: unknown[];
		name?: string;
	}): Promise<{ rows: T[]; rowCount: number }> => {
		const result = await queryCtx.q.adapter.query(props.text, props.values);
		return { rows: result.rows as T[], rowCount: result.rowCount };
	};
};

// Tracks the in-flight startEventBus() promise. gracefulShutdown awaits this
// before calling tbus.stop() / db.$close(). Without it, pg-tbus's stop()
// returns while start()'s migrate() is still running, we close the pool, and
// migrate() crashes on pool.connect() with "Cannot use a pool after end".
let tbusStartPromise: Promise<void> | null = null;
export const getTbusStartPromise = (): Promise<void> | null => tbusStartPromise;

export const startEventBus = (): Promise<void> => {
	const run = async (): Promise<void> => {
		try {
			tbus.registerHandler(
				createEventHandler({
					task_name: "user.created",
					eventDef: userCreatedEventDef,
					handler: reportTaskFailures("user.created", userCreatedNotificationHandler, {
						tags: (input) => ({ user_id: input.userId }),
					}),
				}),
			);

			tbus.registerHandler(
				createEventHandler({
					task_name: "user.deleted",
					eventDef: userDeletedEventDef,
					handler: reportTaskFailures("user.deleted", userDeletedNotificationHandler, {
						tags: (input) => ({ user_id: input.userId }),
					}),
				}),
			);

			tbus.registerTask(
				createTaskHandler({
					taskDef: userReminderTaskDef,
					handler: reportTaskFailures("user_reminder", reminderNotificationJournalEntryHandler),
				}),
			);

			tbus.registerTask(
				createTaskHandler({
					taskDef: subscriptionAlertWebhookTaskDef,
					// The subscriber's endpoint failing is theirs, and is kept on the
					// webhook call's row; only our own errors go to Sentry.
					handler: reportTaskFailures(
						"subscription_alert_webhook",
						subscriptionAlertWebhookHandler,
						{
							expected: (error) => axios.isAxiosError(error) || error instanceof SsrfBlockedError,
						},
					),
				}),
			);

			tbus.registerTask(
				createTaskHandler({
					taskDef: journalEntryCreatedFanoutTaskDef,
					handler: reportTaskFailures(
						"journal_entry_created_fanout",
						journalEntryCreatedFanoutHandler,
					),
				}),
			);

			tbus.registerTask(
				createTaskHandler({
					taskDef: notificationDispatchTaskDef,
					handler: reportTaskFailures("notification_dispatch", notificationDispatchHandler, {
						tags: (input) => ({ workflow_id: input.workflowId }),
					}),
				}),
			);

			await tbus.start();
		} catch (error) {
			logger.error({ err: error }, "Failed to start pg-tbus event bus");
			captureBackendException(error, {
				captureAll: true,
				tags: { handler: "start_event_bus" },
			});
		}
	};

	tbusStartPromise = run();
	return tbusStartPromise;
};
