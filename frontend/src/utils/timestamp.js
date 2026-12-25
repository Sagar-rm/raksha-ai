/**
 * Centralized timestamp handling for RAKSHA AI.
 *
 * Backend contract:
 *   - All datetimes stored in the database are naive datetimes representing UTC
 *     (see backend/services/tracking.py: "SQLite stores naive UTC").
 *   - APIs serialize them as timezone-aware ISO 8601 with a ``Z`` suffix
 *     (backend/utils/timestamp.py:utc_iso), so the browser interprets them as
 *     UTC regardless of the client's local timezone.
 *
 * Without the ``Z`` suffix a browser in Asia/Kolkata (UTC+5:30) interprets a
 * stored UTC instant as local time, which made a just-created record appear
 * roughly 5 hours 30 minutes in the past ("5 hours ago" instead of "just now").
 * This module treats naive timestamps as UTC and never applies a hardcoded
 * offset.
 */

/** Parse an ISO 8601 timestamp safely.
 *
 * - Accepts trailing ``Z`` and ``+00:00`` (UTC).
 * - Treats naive timestamps (no timezone) as UTC per the backend convention.
 * - Returns ``null`` for missing or unparseable values so callers degrade
 *   gracefully instead of showing bogus relative times.
 */
export function parseTimestamp(value) {
  if (value == null || value === '') return null;
  try {
    if (value instanceof Date || typeof value === 'number') {
      const dt = new Date(value);
      return Number.isFinite(dt.getTime()) ? dt : null;
    }
    let text = String(value).trim();
    if (!text) return null;
    text = text.replace(/^(\d{4}-\d\d-\d\d) /, '$1T').replace(/z$/, 'Z');
    if (/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(text)) text += 'Z';
    const dt = new Date(text);
    if (Number.isNaN(dt.getTime())) return null;
    return dt;
  } catch {
    return null;
  }
}

/** Format a relative time string: "just now", "30 seconds ago", "1 minute ago",
 * "5 minutes ago", "1 hour ago", "2 days ago", etc. */
export function formatRelativeTime(value, language = 'en', tr) {
  const dt = parseTimestamp(value);
  if (!dt) return '';
  const now = Date.now();
  const diffMs = now - dt.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffMs / 60000);

  // Future clock skew or within the first 10 seconds -> "just now"
  if (diffMs < 0 || diffSecs < 10) return language === 'en' || !tr ? 'just now' : tr('core.justNow');
  if (language !== 'en') {
    const [amount, unit, key] = diffSecs < 60 ? [diffSecs, 'second', 'ui.seconds']
      : diffMins < 60 ? [diffMins, 'minute', 'core.minutes']
        : diffMins < 1440 ? [Math.floor(diffMins / 60), 'hour', 'core.hours']
          : [Math.floor(diffMins / 1440), 'day', 'core.days'];
    if (Intl.RelativeTimeFormat.supportedLocalesOf(language).length) {
      return new Intl.RelativeTimeFormat(language).format(-amount, unit);
    }
    if (tr) return `${amount} ${tr(key)} ${tr('core.ago')}`;
  }
  if (diffSecs < 60) return `${diffSecs} seconds ago`;
  if (diffMins < 60) return `${diffMins} minute${diffMins === 1 ? '' : 's'} ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
}

/** Format an absolute timestamp in the user's local timezone. */
export function formatAbsoluteTime(value, options = {}) {
  const dt = parseTimestamp(value);
  if (!dt) return '';
  const defaults = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  };
  const locale = typeof document !== 'undefined' && document.documentElement.lang;
  return dt.toLocaleString(locale || undefined, Object.keys(options).length ? options : defaults);
}

// datetime-local uses the browser's wall clock, whereas our API uses UTC.
export function localInputValue(value) {
  const dt = parseTimestamp(value);
  if (!dt) return '';
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// Open-Meteo timezone=auto labels are already wall times at the forecast location.
export function forecastLabel(value, options, language = 'en') {
  const dt = parseTimestamp(value);
  return dt ? dt.toLocaleString(language, { ...options, timeZone: 'UTC' }) : '';
}
