import { useEffect, useRef } from 'react';

export type Week = { key: string; label: string };

/**
 * A dropdown of checkboxes, one per trip week, to choose which weeks the chart
 * overlays.
 */
export default function WeekPicker({
  weeks,
  selected,
  upcoming,
  onChange,
}: {
  weeks: Week[];
  selected: string[];
  /** The weeks "Upcoming" selects. */
  upcoming: string[];
  onChange: (keys: string[]) => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  // Close when clicking anywhere else, as a <select> would.
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        ref.current.open = false;
      }
    };
    document.addEventListener('click', close);
    return () => {
      document.removeEventListener('click', close);
    };
  }, []);

  const toggle = (key: string) => {
    const next = selected.includes(key)
      ? selected.filter((k) => k !== key)
      : [...selected, key];
    // Kept in week order, so chart colors and table columns stay in order.
    onChange(weeks.map((w) => w.key).filter((k) => next.includes(k)));
  };

  const summary =
    selected.length === 1
      ? (weeks.find((w) => w.key === selected[0])?.label ?? '1 week')
      : `${String(selected.length)} of ${String(weeks.length)} weeks`;

  return (
    <details className="weekPicker" ref={ref}>
      <summary>Weeks: {summary}</summary>
      <div className="weekPickerMenu">
        <div className="weekPickerActions">
          <button type="button" onClick={() => onChange(upcoming)}>
            Upcoming
          </button>
          <button
            type="button"
            onClick={() => onChange(weeks.map((w) => w.key))}
          >
            All
          </button>
          <button type="button" onClick={() => onChange([])}>
            None
          </button>
        </div>
        {weeks.map((week) => (
          <label key={week.key}>
            <input
              type="checkbox"
              checked={selected.includes(week.key)}
              onChange={() => toggle(week.key)}
            />
            {week.label}
          </label>
        ))}
      </div>
    </details>
  );
}
