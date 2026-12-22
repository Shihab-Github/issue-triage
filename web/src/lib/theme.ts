/*
 * Light and dark theme: the rules, and the few places that touch the browser.
 *
 * Three things are easy to confuse:
 *   - the CHOICE the user made: "system", "light" or "dark";
 *   - the SYSTEM preference: does the operating system ask for dark?
 *   - the RESOLVED theme actually shown: only "light" or "dark".
 *
 * "System" is the default and means "follow the operating system", including
 * when it switches at sunset. Only an explicit choice overrides it.
 */

export type ThemeChoice = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

// Where the choice is remembered. The same string appears in the small script in
// index.html (which must run before React). A test checks the two agree.
export const THEME_STORAGE_KEY = 'issue-triage:theme';

// Anything read from storage is untrusted: another version of the app, a browser
// extension or the user could have left any text there. Only a known value is
// accepted; everything else means "system".
export function parseThemeChoice(raw: string | null): ThemeChoice {
  return THEME_CHOICES.find((choice) => choice === raw) ?? 'system';
}

export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): ResolvedTheme {
  if (choice === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return choice;
}

// Reading and writing storage can throw: private browsing modes and strict
// privacy settings block it. The app must still work, so a failure just means
// "the choice lasts until the page is reloaded".
export function readStoredThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function storeThemeChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Not stored. See above.
  }
}

// The whole theme switch is one class on <html>. The CSS in index.css defines
// the colours for ".dark"; nothing else needs to know which theme is active.
export function applyTheme(theme: ResolvedTheme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}
