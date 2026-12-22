import { create } from 'zustand';
import { readStoredThemeChoice, storeThemeChoice, type ThemeChoice } from '../lib/theme';

/*
 * The user's theme choice ("system", "light" or "dark").
 *
 * It starts from what was remembered last time and writes every change back, so
 * the choice survives a reload. Applying the theme to the page is a separate job
 * (see hooks/useThemeEffect.ts): this store only says what the user wants.
 */
type ThemeState = {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
};

export const useThemeStore = create<ThemeState>()((set) => ({
  choice: readStoredThemeChoice(),

  setChoice: (choice) => {
    storeThemeChoice(choice);
    set({ choice });
  },
}));
