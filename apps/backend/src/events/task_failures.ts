import { captureBackendException } from "@backend/utils/backend-error-tracking.utils";
import { logger } from "@backend/utils/logger.utils";

type ReportOptions<I> = {
	/** Sentry tags naming what the task was about (an id, never personal data). */
	tags?: (input: I) => Record<string, string>;
	/** Failures that are not ours and are recorded elsewhere: retried, not reported. */
	expected?: (error: unknown) => boolean;
};

/**
 * pg-tbus retries a task that throws and reports nothing, so a task failing on
 * every attempt was only a log line. Each failed attempt is now logged and sent
 * to Sentry, tagged with the task, and the error goes back to the bus for its
 * retry policy.
 */
export const reportTaskFailures =
	<P extends { input: unknown }, R>(
		task: string,
		run: (props: P) => Promise<R>,
		options: ReportOptions<P["input"]> = {},
	) =>
	async (props: P): Promise<R> => {
		try {
			return await run(props);
		} catch (error) {
			if (!options.expected?.(error)) {
				const tags = { handler: task, ...options.tags?.(props.input) };
				logger.error(
					{ err: error, ...tags },
					`${task} failed; pg-tbus retries it while attempts remain`,
				);
				captureBackendException(error, { captureAll: true, tags });
			}
			throw error;
		}
	};
