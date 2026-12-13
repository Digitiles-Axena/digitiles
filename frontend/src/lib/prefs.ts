/** UI preferences live in plain cookies (no personal data) so the server can render them without a flash. */
export const THEME_COOKIE = 'dt_theme';
export const DIGITS_COOKIE = 'dt_digits';
export function setPrefCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; SameSite=Lax`;
}
