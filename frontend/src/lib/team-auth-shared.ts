import { isTeamEmail } from './demo';

export const SESSION_COOKIE = 'dt_mock_session';

/** Deterministic id for an allowlisted team account, identical on every device/browser. */
export const teamUserId = (email: string) => `u-team-${email.trim().toLowerCase()}`;

export const teamEmailFromUserId = (userId: string): string | null => {
  if (!userId.startsWith('u-team-')) return null;
  const email = userId.slice('u-team-'.length);
  return isTeamEmail(email) ? email : null;
};
