type SessionLike = { user: { deletionRequestedAt?: Date | string | null } };

/**
 * Signing in during the grace period cancels a requested deletion (root
 * ADR-046, from Kosh fed1ff6), but Better Auth wrote the new session's
 * cookie copy of the user before the server cleared the request. So when
 * the copy says pending, read once past the cookie cache. That read also
 * rewrites the cookie, so the person is told "cancelled" once.
 */
export async function settlePendingDeletion<S extends SessionLike>(
	session: S,
	options: { alreadyUncached: boolean; readUncached: () => Promise<S | null> },
): Promise<{ session: S; cancelled: boolean }> {
	if (!session.user.deletionRequestedAt || options.alreadyUncached) {
		return { session, cancelled: false };
	}
	const fresh = await options.readUncached().catch(() => null);
	if (!fresh || fresh.user.deletionRequestedAt)
		return { session: fresh ?? session, cancelled: false };
	return { session: fresh, cancelled: true };
}
