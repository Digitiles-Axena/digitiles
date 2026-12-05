/**
 * Demo-only browser persistence for the MOCK database (fixtures + your demo edits).
 * Never used for tokens or real personal data (Section 14). Absent when mocks are off.
 */
const KEY = 'digitiles-mock-db-v1';
export const demoStore = {
  load(): string | null {
    try {
      return typeof window === 'undefined' ? null : window.localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  save(json: string) {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(KEY, json);
    } catch {
      /* quota or privacy mode */
    }
  },
  clear() {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
};
