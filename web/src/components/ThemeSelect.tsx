import { useId } from 'react';
import { parseThemeChoice, type ThemeChoice } from '../lib/theme';
import { useThemeStore } from '../store/themeStore';

const OPTIONS: ReadonlyArray<{ value: ThemeChoice; text: string }> = [
  { value: 'system', text: 'System' },
  { value: 'light', text: 'Light' },
  { value: 'dark', text: 'Dark' },
];

/*
 * Light, dark, or follow the system.
 *
 * A native <select> is enough, and has the right behaviour for free: it works
 * with the keyboard, is announced as "Theme, combo box" with its current value,
 * and its drop-down is drawn by the browser in the matching colours.
 */
export default function ThemeSelect() {
  const choice = useThemeStore((state) => state.choice);
  const setChoice = useThemeStore((state) => state.setChoice);
  const selectId = useId();

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={selectId} className="text-sm text-fg-muted">
        Theme
      </label>
      <select
        id={selectId}
        value={choice}
        onChange={(event) => {
          // parseThemeChoice turns the plain string into a ThemeChoice without a type cast.
          setChoice(parseThemeChoice(event.target.value));
        }}
        className="rounded border border-control bg-surface px-2 py-1 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.text}
          </option>
        ))}
      </select>
    </div>
  );
}
