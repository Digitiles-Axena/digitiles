// Team allowlist sign-up (server-side truth): only these team emails may register.
// Each member sets their own password; there is no common/team password.
// Override with TEAM_ALLOWLIST_EMAILS (comma-separated) in the server environment.
const DEFAULT_TEAM_EMAILS = [
  'islamtanzim2000@gmail.com',
  'joyetamondal958@gmail.com',
  'md.zunayed02@gmail.com',
  'shahidhossainlekhon99@gmail.com',
  'shahidlekhon06@gmail.com',
  'syed.mostafa.ashef@g.bracu.ac.bd',
];

function teamEmails() {
  const raw = process.env.TEAM_ALLOWLIST_EMAILS;
  if (!raw) return DEFAULT_TEAM_EMAILS;
  return raw.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

function isTeamEmail(email) {
  return typeof email === 'string' && teamEmails().includes(email.trim().toLowerCase());
}

module.exports = { DEFAULT_TEAM_EMAILS, teamEmails, isTeamEmail };
