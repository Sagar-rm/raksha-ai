import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchEarthquakes } from '../../services/disasterService';
import { formatAbsoluteTime } from '../../utils/timestamp';

const DEFAULT_REFRESH_MS = 5 * 60 * 1000;
const DEFAULT_MAX_EVENTS = 8;

const formatDateTime = (iso) => formatAbsoluteTime(iso, {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
}) || '—';

const formatMagnitude = (magnitude) =>
  typeof magnitude === 'number' && Number.isFinite(magnitude)
    ? magnitude.toFixed(1)
    : '—';

export default function EarthquakePanel({
  lat = null,
  lng = null,
  refreshMs = DEFAULT_REFRESH_MS,
  maxEvents = DEFAULT_MAX_EVENTS,
  className = '',
}) {
  const tr = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestIdRef = useRef(0);

  const hasLocation = lat != null && lng != null;

  const load = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++requestIdRef.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await fetchEarthquakes(
        hasLocation ? lat : null,
        hasLocation ? lng : null,
      );
      if (requestId !== requestIdRef.current) return;
      setData(res);
      setError(null);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      const detail = err?.response?.data?.detail;
      setError(
        typeof detail === 'string' && detail
          ? detail
          : err?.message || 'Unable to load earthquake data',
      );
      setData(null);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [hasLocation, lat, lng]);

  // Load on mount and whenever the selected location changes.
  useEffect(() => {
    setData(null);
    setError(null);
    load();
  }, [load]);

  // Refresh periodically while mounted (backend caches the USGS feed).
  useEffect(() => {
    if (!refreshMs) return undefined;
    const timer = setInterval(() => load({ silent: true }), refreshMs);
    return () => clearInterval(timer);
  }, [load, refreshMs]);

  const events = Array.isArray(data?.events) ? data.events : [];
  const visibleEvents = events.slice(0, maxEvents);
  const sourceLabel = data
    ? data.stale
      ? 'USGS · stale'
      : data.cached
        ? 'USGS · cached'
        : 'USGS · live'
    : null;
  const badgeClass = data?.stale || data?.cached
    ? 'bg-amber-900/30 text-amber-400'
    : 'bg-emerald-900/30 text-emerald-400';

  return (
    <div data-testid="earthquake-panel" className={`card p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="section-title mb-0">{tr('ui.recentEarthquakes')}</h2>
        {sourceLabel && (
          <span
            data-testid="earthquake-source-badge"
            className={`badge text-xs ${badgeClass}`}
          >
            {tr(sourceLabel)}
          </span>
        )}
      </div>
      <p className="text-[11px] text-rs-text-4 mb-3">
        {tr('ui.usgsReportedEventsFromTheLast24')}
      </p>

      {loading ? (
        <div data-testid="earthquake-loading" className="space-y-2 py-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-12 rounded-lg" />
          ))}
          <p className="text-xs text-rs-text-3 text-center">{tr('ui.loadingEarthquakeData')}</p>
        </div>
      ) : error ? (
        <div data-testid="earthquake-error" className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-rs-text-3">
            <span className="w-2 h-2 rounded-full bg-red-600 flex-shrink-0" />
            <span>{tr('ui.earthquakeDataUnavailable')}</span>
          </div>
          <p className="text-[11px] text-rs-text-3">{tr(error)}</p>
          <button
            type="button"
            onClick={() => load()}
            className="btn btn-sm btn-secondary text-xs"
          >
            {tr('ui.retry')}
          </button>
        </div>
      ) : data ? (
        <>
          {data.stale && (
            <div
              data-testid="earthquake-stale-notice"
              className="alert-banner-warning mb-3 text-xs"
            >
              {tr('ui.showingCachedUsgsDataFrom')} {formatDateTime(data.last_fetched_at)}{tr('ui.liveRefreshFailed')}{data.stale_reason ? `: ${tr(data.stale_reason)}` : '.'}
            </div>
          )}

          {visibleEvents.length === 0 ? (
            <div data-testid="earthquake-empty" className="text-center py-4">
              <p className="text-xs text-rs-text-3">
                {tr('ui.noReportedEarthquakesInThisRegionIn')}
              </p>
              <p className="text-[11px] text-rs-text-4 mt-1">
                {tr('ui.anEmptyListDoesNotMeanThe')}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleEvents.map((eq) => (
                <div
                  key={eq.id}
                  data-testid="earthquake-item"
                  className="p-3 rounded-lg bg-rs-surface-2 border border-rs-border"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="badge bg-orange-900/30 text-orange-400 text-xs">
                        M {formatMagnitude(eq.magnitude)}
                      </span>
                      <p className="font-medium text-xs text-rs-text">{eq.location}</p>
                    </div>
                    {eq.url && (
                      <a
                        href={eq.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-rs-blue no-underline font-medium flex-shrink-0"
                      >
                        {tr('ui.usgsEvent')}
                      </a>
                    )}
                  </div>
                  <p className="text-[11px] text-rs-text-3 mt-1">
                    {tr('ui.depth')} {eq.depth_km != null ? `${eq.depth_km} km` : tr('ui.unavailable')}
                    {' · '}
                    {eq.distance_km != null
                      ? `${eq.distance_km} ${tr('ui.kmFromYourLocation')}`
                      : tr('ui.distanceUnavailable')}
                    {' · '}
                    <span data-testid="earthquake-time">{formatDateTime(eq.time)}</span>
                  </p>
                </div>
              ))}
              {events.length > visibleEvents.length && (
                <p className="text-[11px] text-rs-text-4 text-center">
                  {tr('ui.showing')} {visibleEvents.length} {tr('ui.of')} {events.length} {tr('ui.reportedEvents')}
                </p>
              )}
            </div>
          )}

          <div className="mt-3 pt-2 border-t border-rs-border text-[10px] text-rs-text-4">
            <p>{tr('ui.sourceUsgsLastUpdated')} {formatDateTime(data.last_fetched_at)}</p>
            {!hasLocation && (
              <p className="mt-1">{tr('ui.setYourLocationToSeeTheDistance')}</p>
            )}
          </div>
        </>
      ) : (
        <p className="text-xs text-rs-text-3">{tr('ui.noEarthquakeDataAvailable')}</p>
      )}
    </div>
  );
}
