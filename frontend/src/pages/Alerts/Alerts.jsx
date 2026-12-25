import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect, useCallback, useRef } from 'react';
import useAppStore from '../../store/useAppStore';
import { fetchAlerts, fetchAIReport } from '../../services/alertService';
import RelativeTime from '../../components/RelativeTime/RelativeTime';
import { formatAbsoluteTime } from '../../utils/timestamp';

const SEVERITY_CONFIG = {
  critical: { cls: 'badge-critical', dot: 'bg-red-600',    label: 'Critical' },
  high:     { cls: 'badge-high',     dot: 'bg-amber-500',  label: 'High' },
  moderate: { cls: 'badge-moderate', dot: 'bg-orange-400', label: 'Moderate' },
  low:      { cls: 'badge-low',      dot: 'bg-green-500',  label: 'Low' },
};

const normalizeAlert = (a) => ({
  ...a,
  id: a.id ?? a.alert_id,
  name: a.name || a.location_name || a.disaster_type || 'Alert',
  location: a.location || a.location_name || 'Location unavailable',
  severity: a.severity?.toLowerCase() || 'low',
  disaster_type: a.disaster_type?.toLowerCase() || a.type?.toLowerCase() || 'other',
  onsetTime: a.onsetTime || a.onset_time || a.created_at || null,
  expiresAt: a.expiresAt || a.expires_at || null,
  affectedPopulation: a.affectedPopulation ?? a.affected_population ?? null,
});

import { useUpdates } from '../../hooks/useUpdates';
import { Link } from 'react-router-dom';

export default function Alerts() {
  const tr = useTranslation();
  const [revision, reload] = useState(0);
  useUpdates('alert', () => reload(n => n + 1));
  const userLocation = useAppStore((s) => s.userLocation);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [aiReport, setAiReport] = useState(null);
  const [aiReportError, setAiReportError] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const reportRequest = useRef(0);
  const [typeFilter, setTypeFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [radiusKm, setRadiusKm] = useState(200);

  const loadAlerts = useCallback(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    const params = { include_inactive: 'false' };
    if (nearbyOnly && userLocation?.lat != null && userLocation?.lng != null) {
      params.user_lat = userLocation.lat;
      params.user_lng = userLocation.lng;
      params.nearby_only = 'true';
      params.radius_km = radiusKm;
    }
    fetchAlerts(params)
      .then((data) => {
        if (!mounted) return;
        const next = data.map(normalizeAlert);
        setAlerts(next);
        setSelectedAlert(prev => next.find(a => a.id === prev?.id) ?? null);
      })
      .catch((err) => { if (mounted) setError(err.message || 'Unable to load alerts.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [nearbyOnly, radiusKm, userLocation]);

  useEffect(() => loadAlerts(), [loadAlerts, revision]);

  const handleSelectAlert = async (alert) => {
    const request = ++reportRequest.current;
    setSelectedAlert(alert);
    setAiReport(null);
    setAiReportError(null);
    setLoadingReport(true);
    try {
      const report = await fetchAIReport(alert.id);
      if (request === reportRequest.current) setAiReport(report);
    } catch (err) {
      if (request !== reportRequest.current) return;
      const detail = err?.response?.data?.detail;
      setAiReportError(
        typeof detail === 'string' && detail
          ? detail
          : err?.message || 'AI situation report is currently unavailable for this alert.'
      );
    } finally {
      if (request === reportRequest.current) setLoadingReport(false);
    }
  };

  const types = ['all', ...new Set(alerts.map((a) => a.disaster_type).filter(Boolean))];
  const severities = ['all', 'critical', 'high', 'moderate', 'low'];

  const filtered = alerts.filter((a) => {
    const typeOk = typeFilter === 'all' || a.disaster_type === typeFilter;
    const sevOk = severityFilter === 'all' || a.severity === severityFilter;
    const searchOk = !search || a.name?.toLowerCase().includes(search.toLowerCase()) || a.location?.toLowerCase().includes(search.toLowerCase());
    return typeOk && sevOk && searchOk;
  });

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner">
        <div className="mb-6">
          <h1 className="page-title">{tr('core.alerts')}</h1>
          <Link to="/evacuate" className="btn btn-secondary btn-sm my-2">{tr('ui.planEvacuation')}</Link>
          <p className="page-subtitle">{tr('ui.activeDisasterWarningsAndEmergencyAlertsAcross')}</p>
        </div>

        {/* Data source disclosure */}
        <div className="alert-banner-info mb-4">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>
            {tr('ui.showingActiveNonExpiredAlertsRecordedBy')}
          </span>
        </div>

        {/* Filters */}
        <div className="card p-4 mb-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-rs-text-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input type="text" placeholder={tr('ui.searchAlerts')} value={search} onChange={(e) => setSearch(e.target.value)}
                className="input pl-9 text-sm" />
            </div>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="select text-sm flex-shrink-0 w-full sm:w-40">
              {types.map((t) => <option key={t} value={t}>{tr(t === 'all' ? 'All Types' : t.charAt(0).toUpperCase() + t.slice(1))}</option>)}
            </select>
            <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="select text-sm flex-shrink-0 w-full sm:w-40">
              {severities.map((s) => <option key={s} value={s}>{tr(s === 'all' ? 'All Severities' : SEVERITY_CONFIG[s]?.label || s)}</option>)}
            </select>
          </div>
          
          {/* Nearby filter */}
          <div className="flex flex-col sm:flex-row gap-3 mt-3 pt-3 border-t border-rs-border">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={nearbyOnly}
                onChange={(e) => setNearbyOnly(e.target.checked)}
                className="w-4 h-4 rounded border-rs-border text-rs-blue focus:ring-rs-blue"
                disabled={userLocation?.lat == null || userLocation?.lng == null}
              />
              <span className="text-sm text-rs-text-2">{tr('ui.showOnlyNearbyAlerts')}</span>
              {(userLocation?.lat == null || userLocation?.lng == null) && (
                <span className="text-xs text-rs-text-4">{tr('ui.requiresLocationAccess')}</span>
              )}
            </label>
            {nearbyOnly && userLocation?.lat != null && userLocation?.lng != null && (
              <div className="flex items-center gap-2">
                <label className="text-xs text-rs-text-3">{tr('ui.radius')}</label>
                <select
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(parseInt(e.target.value))}
                  className="select text-sm w-28"
                >
                  <option value={50}>50 km</option>
                  <option value={100}>100 km</option>
                  <option value={200}>200 km</option>
                  <option value={500}>500 km</option>
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Alert list */}
          <div className="lg:col-span-2 space-y-2">
            {loading ? (
              <div className="space-y-2">{[1,2,3].map((i) => <div key={i} className="skeleton h-24 rounded-lg" />)}</div>
            ) : error ? (
              <div className="card p-6 text-center">
                <p className="text-sm font-medium text-rs-text mb-1">{tr('ui.unableToLoadAlerts')}</p>
                <p className="text-xs text-rs-text-3">{tr(error)}</p>
                <button onClick={() => window.location.reload()} className="btn btn-secondary btn-sm mt-3">{tr('ui.retry')}</button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="card p-8">
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="empty-state-title">{tr('ui.noAlertsFound')}</p>
                  <p className="empty-state-desc text-xs">
                    {alerts.length === 0 ? tr('ui.noActiveAlertsAtThisTime') : tr('ui.tryClearingYourFilters')}
                  </p>
                </div>
              </div>
            ) : (
              filtered.map((alert) => {
                const cfg = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.low;
                const isSelected = selectedAlert?.id === alert.id;
                return (
                  <button
                    key={alert.id}
                    onClick={() => handleSelectAlert(alert)}
                    className={`w-full text-left card p-4 transition-all ${
                      isSelected ? 'ring-2 ring-rs-blue border-rs-blue/30' : 'hover:shadow-card-md'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-2.5 h-2.5 rounded-full ${cfg.dot} flex-shrink-0 mt-1.5 ${alert.severity === 'critical' ? 'animate-pulse' : ''}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <p className="font-semibold text-sm text-rs-text leading-tight">{alert.name}</p>
                          <span className={`badge flex-shrink-0 ${cfg.cls}`}>{tr(alert.severity)}</span>
                        </div>
                        <p className="text-xs text-rs-text-3">{alert.location}</p>
                        <div className="flex items-center gap-3 mt-2 flex-wrap">
                          <span className="pill text-[10px] capitalize">{tr(alert.disaster_type)}</span>
                          <span className="text-[11px] text-rs-text-4">
                            <RelativeTime timestamp={alert.onsetTime || alert.created_at} />
                          </span>
                          {alert.source && alert.source !== 'admin' && (
                            <span className={`pill text-[10px] ${alert.source === 'demo' ? 'bg-amber-900/30 text-amber-400' : 'bg-blue-900/30 text-blue-400'}`}>
                              {tr('ui.source')} {alert.source}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Alert detail panel */}
          <div className="lg:col-span-3">
            {!selectedAlert ? (
              <div className="card p-10 h-full flex items-center justify-center">
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5 text-rs-text-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
                    </svg>
                  </div>
                  <p className="empty-state-title">{tr('ui.selectAnAlert')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.clickAnAlertOnTheLeftTo')}</p>
                </div>
              </div>
            ) : (
              <div className="card p-5 space-y-4 animate-fade-in">
                {/* Header */}
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h2 className="font-rajdhani font-bold text-xl text-rs-text">{selectedAlert.name}</h2>
                    <span className={`badge flex-shrink-0 ${SEVERITY_CONFIG[selectedAlert.severity]?.cls || 'badge-neutral'}`}>
                      {tr(selectedAlert.severity)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-rs-text-3">
                    <span className="flex items-center gap-1">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      </svg>
                      {selectedAlert.location}
                    </span>
                    <span className="pill capitalize">{tr(selectedAlert.disaster_type)}</span>
                    <span>{selectedAlert.source && <span>{tr('ui.source')} {selectedAlert.source}</span>}</span>
                    <RelativeTime timestamp={selectedAlert.onsetTime || selectedAlert.created_at} />
                  </div>
                </div>

                {/* Description */}
                <div className="p-4 bg-rs-surface-2 rounded-lg border border-rs-border">
                  <p dir="auto" className="text-sm text-rs-text-2 leading-relaxed whitespace-pre-line break-words">{selectedAlert.description || tr('ui.noDescriptionAvailable')}</p>
                  {selectedAlert.expires_at && <p className="text-xs mt-2">{tr('ui.expires')} {formatAbsoluteTime(selectedAlert.expires_at)}</p>}
                </div>

                {/* Affected population */}
                {selectedAlert.affectedPopulation != null && (
                  <div className="flex items-center gap-3 p-3 bg-amber-900/20 border border-amber-800/50 rounded-lg">
                    <svg className="w-4 h-4 text-amber-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <div>
                      <p className="text-xs font-semibold text-amber-400">{tr('ui.affectedPopulation')}</p>
                      <p className="text-sm text-amber-400 font-bold">{selectedAlert.affectedPopulation?.toLocaleString('en-IN')} {tr('ui.people')}</p>
                    </div>
                  </div>
                )}

                {/* AI Report */}
                <div>
                  <h3 className="section-title">{tr('ui.aiSituationReport')}</h3>
                  {loadingReport ? (
                    <div className="space-y-2">
                      <div className="skeleton h-4 rounded w-full" />
                      <div className="skeleton h-4 rounded w-5/6" />
                      <div className="skeleton h-4 rounded w-4/5" />
                    </div>
                  ) : aiReportError ? (
                    <div className="p-4 bg-amber-900/20 border border-amber-800/50 rounded-lg">
                      <p className="text-sm text-amber-400">{tr(aiReportError)}</p>
                    </div>
                  ) : aiReport ? (
                    <div className="p-4 bg-blue-900/20 border border-blue-800/50 rounded-lg">
                      <p className="text-sm text-rs-text-2 leading-relaxed whitespace-pre-line">{aiReport.report}</p>
                      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-blue-200 flex-wrap">
                        {(aiReport.data_sources?.length > 0 || aiReport.dataSources?.length > 0) && (
                          <span className="text-xs text-rs-text-4">
                            {tr('ui.sources')} {(aiReport.data_sources || aiReport.dataSources).join(', ')}
                          </span>
                        )}
                        {aiReport.source && (
                          <span className="pill text-[10px] bg-emerald-900/30 text-emerald-400">
                            {tr('ui.aiGuidance')} {aiReport.provider || aiReport.source}
                          </span>
                        )}
                        {aiReport.missing_inputs?.length > 0 && (
                          <span className="text-xs text-amber-500">{tr('ui.unavailableInputs')} {aiReport.missing_inputs.map(tr).join(', ')}</span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-rs-text-3 italic">{tr('ui.selectAnAlertToLoadAiAnalysis')}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
