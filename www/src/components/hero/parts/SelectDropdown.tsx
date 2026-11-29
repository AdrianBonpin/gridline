import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

/**
 * The application's `SelectDropdown` (`desktop/src/components/ui/SelectDropdown.tsx`),
 * `ghost` variant only: the one dropdown the replica needs is the Queries panel's
 * History / Saved switch, and the `pill` variant belongs to the app's connection
 * form.
 *
 * It lives in its own module so it reaches the browser only when a panel that
 * uses it does. `Home` is the one eager panel — its markup is the served HTML —
 * and keeping this out of that graph is 1 KB of the page's gzip budget.
 *
 * The app's `Tooltip` is not ported (it portals and is hover-only); every control
 * here carries the tooltip's text as `title`/`aria-label` instead.
 */
/* ── SelectDropdown ─────────────────────────────────────
 * desktop/src/components/ui/SelectDropdown.tsx, `ghost` variant only: the
 * replica's one dropdown (the Queries panel's History/Saved switch) is the app's
 * ghost variant, and the `pill` variant belongs to the connection form.
 */
export function SelectDropdown({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange(value: string): void;
  options: { value: string; label: string }[];
  "aria-label": string;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedLabel = options.find((option) => option.value === value)?.label ?? "Select…";

  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleMouseDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        aria-label={ariaLabel}
        aria-expanded={open}
        className="flex items-center gap-1 text-sm text-text-muted hover:text-text transition-colors cursor-pointer"
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown size={14} className="text-text-muted" />
      </button>
      {open && (
        <div className="absolute left-0 mt-1 rounded-xl bg-surface border border-border py-1 z-10 min-w-[200px] w-full shadow-lg">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className="flex items-center gap-2 px-3 py-2 text-sm text-text-muted hover:text-text hover:bg-surface-raised w-full text-left transition-colors cursor-pointer"
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── the app's menu shell ───────────────────────────────
 * The dropdown surface every app menu uses (ActionRow's selection menu,
 * ImportExportMenu, TagFilterDropdown, DbViewerToolbar): a rounded-xl surface
 * with a 1px border, a shadow, and shadow-lg's lift.
 */
export const MENU_SURFACE =
  "absolute mt-1 rounded-xl bg-surface border border-border py-1 z-20 shadow-lg";

/** One row in an app menu. */
export const MENU_ITEM =
  "flex items-center gap-2 px-3 py-2 text-sm text-text-muted hover:text-text hover:bg-surface-raised w-full text-left transition-colors cursor-pointer";
