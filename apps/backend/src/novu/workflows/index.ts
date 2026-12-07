import { authEmailWorkflow } from "./auth_email.workflow";
import { journalEntryCreatedWorkflow } from "./journal_entry_created.workflow";
import { teamInvitationWorkflow } from "./team_invitation.workflow";
import { testPushWorkflow } from "./test_push.workflow";
import { userCreatedWorkflow } from "./user_created.workflow";
import { userReminderWorkflow } from "./user_reminder.workflow";

/**
 * Every workflow the bridge serves (`/api/novu`, root ADR-059). A new one is
 * added here; the next start syncs it to Novu (its fingerprint changed).
 */
export const novuWorkflows = [
	authEmailWorkflow,
	journalEntryCreatedWorkflow,
	teamInvitationWorkflow,
	testPushWorkflow,
	userCreatedWorkflow,
	userReminderWorkflow,
];
