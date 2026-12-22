type KbdProps = {
  children: string;
  // Extra classes, used to adapt the colours to the background it sits on.
  className?: string;
  // Hide the key from screen readers. Used where the same information is
  // already given in another way (the aria-keyshortcuts attribute), so that it
  // is not read out twice or glued into a button's name.
  decorative?: boolean;
};

/*
 * A key cap: shows a keyboard key in the text, like the "?" in "Press ? for help".
 * <kbd> is the HTML element made for exactly this.
 */
export default function Kbd({ children, className = '', decorative = false }: KbdProps) {
  return (
    <kbd
      aria-hidden={decorative ? 'true' : undefined}
      className={`inline-flex min-w-5 items-center justify-center rounded border px-1 font-mono text-xs leading-5 ${className}`}
    >
      {children}
    </kbd>
  );
}
