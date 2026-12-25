import { useRelativeTime } from '../../hooks/useRelativeTime';

/**
 * Displays a timestamp as a relative time that auto-updates (just now,
 * 5 minutes ago, 1 hour ago, …) without requiring a page refresh.
 *
 * Falls back to ``emptyText`` (default empty string) for missing or
 * unparseable values.
 */
export default function RelativeTime({ timestamp, className = '', emptyText = '' }) {
  const text = useRelativeTime(timestamp);
  return (
    <span className={`text-[10px] text-rs-text-4 ${className}`}>
      {text || emptyText}
    </span>
  );
}
