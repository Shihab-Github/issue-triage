import { useEffect } from 'react';
import { applyTheme, resolveTheme } from '../lib/theme';
import { useThemeStore } from '../store/themeStore';

/*
 * Keeps the page's theme in line with the user's choice.
 *
 * Called once, in <App>. It runs whenever the choice changes, and, while the
 * choice is "system", also whenever the operating system switches between light
 * and dark (a laptop going dark at sunset while the dashboard stays open).
 *
 * The first paint is NOT done here: React starts after the page is already on
 * screen, so a dark-mode user would see a white flash. The small script in
 * index.html sets the class before anything is drawn. This effect then keeps it
 * up to date.
 */
export function useThemeEffect(): void {
  const choice = useThemeStore((state) => state.choice);

  useEffect(() => {
    const systemQuery = window.matchMedia('(prefers-color-scheme: dark)');

    function update(): void {
      applyTheme(resolveTheme(choice, systemQuery.matches));
    }

    update();

    // An explicit choice ignores the system, so there is nothing to listen to.
    if (choice !== 'system') {
      return;
    }

    systemQuery.addEventListener('change', update);
    return () => {
      systemQuery.removeEventListener('change', update);
    };
  }, [choice]);
}
