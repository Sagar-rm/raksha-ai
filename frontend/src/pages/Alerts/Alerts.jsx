import { useState, useEffect, useCallback } from 'react';
import { fetchAlerts, fetchAIReport } from '../../services/alertService';

const SEVERITY_CONFIG = {
  critical: { cls: 'badge-critical', dot: 'bg-red-600',    label: 'Critical' },
  high:     { cls: 'badge-high',     dot: 'bg-amber-500',  label: 'High' },
  moderate: { cls: 'badge-moderate', dot: 'bg-orange-400', label: 'Moderate' },
  low:      { cls: 'badge-low',      dot: 'bg-green-500',  label: 'Low' },
};

const normalizeAlert = (a) => ({
  ...a,
  severity: a.severity?.toLowerCase() || 'low',
  disaster_type: a.disaster_type?.toLowerCase() || a.type?.toLowerCase() || 'other',
  id: a.id || `alert-${Math.random()}`,
});

const getTimeAgo = (iso) => {
  if (!iso) return '';
  const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
};

export default function Alerts() {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [aiReport, setAiReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [search, setSearch] = useState('');

  const loadAlerts = useCallback(() => {
    let mounted = true;
    setLoading(true);
    fetchAlerts({ include_inactive: 'false' })
      .then((data) => { if (mounted) setAlerts(data.map(normalizeAlert)); })
      .catch((err) => { if (mounted) setError(err.message || 'Unable to load alerts.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    loadAlerts();
    const interval = setInterval(loadAlerts, 30000);
    return () => clearInterval(interval);
  }, [loadAlerts]);

  const handleSelectAlert = async (alert) => {
    setSelectedAlert(alert);
    setAiReport(null);
    setLoadingReport(true);
    try {
      const report = await fetchAIReport(alert.id);
      setAiReport(report);
    } catch {
      setAiReport({ report: 'AI report unavailable for this alert.', confidence: 0, dataSources: [] });
    } finally {
      setLoadingReport(false);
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
          <h1 className="page-title">Alerts</h1>
          <p className="page-subtitle">Active disaster warnings and emergency alerts across India</p>
        </div>

        {/* Demo data notice */}
        {alerts.some(a => a.source === 'demo') && (
          <div className="alert-banner-warning mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>Some alerts are demo data (source: demo). Connect live alert sources for real-time warnings.</span>
          </div>
        )}

        {/* Filters */}
        <div className="card p-4 mb-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-rs-text-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input type="text" placeholder="Search alerts…" value={search} onChange={(e) => setSearch(e.target.value)}
                className="input pl-9 text-sm" />
            </div>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="select text-sm flex-shrink-0 w-full sm:w-40">
              {types.map((t) => <option key={t} value={t}>{t === 'all' ? 'All Types' : t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
            </select>
            <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="select text-sm flex-shrink-0 w-full sm:w-40">
              {severities.map((s) => <option key={s} value={s}>{s === 'all' ? 'All Severities' : SEVERITY_CONFIG[s]?.label || s}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Alert list */}
          <div className="lg:col-span-2 space-y-2">
            {loading ? (
              <div className="space-y-2">{[1,2,3].map((i) => <div key={i} className="skeleton h-24 rounded-lg" />)}</div>
            ) : error ? (
              <div className="card p-6 text-center">
                <p className="text-sm font-medium text-rs-text mb-1">Unable to load alerts</p>
                <p className="text-xs text-rs-text-3">{error}</p>
                <button onClick={() => window.location.reload()} className="btn btn-secondary btn-sm mt-3">Retry</button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="card p-8">
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No alerts found</p>
                  <p className="empty-state-desc text-xs">
                    {alerts.length === 0 ? 'No active alerts at this time.' : 'Try clearing your filters.'}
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
                          <span className={`badge flex-shrink-0 ${cfg.cls}`}>{alert.severity}</span>
                        </div>
                        <p className="text-xs text-rs-text-3">{alert.location}</p>
                        <div className="flex items-center gap-3 mt-2 flex-wrap">
                          <span className="pill text-[10px] capitalize">{alert.disaster_type}</span>
                          <span className="text-[11px] text-rs-text-4">{getTimeAgo(alert.onsetTime || alert.created_at)}</span>
                          {alert.source && alert.source !== 'admin' && (
                            <span className={`pill text-[10px] ${alert.source === 'demo' ? 'bg-amber-900/30 text-amber-400' : 'bg-blue-900/30 text-blue-400'}`}>
                              Source: {alert.source}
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
                  <p className="empty-state-title">Select an alert</p>
                  <p className="empty-state-desc text-xs">Click an alert on the left to see details and AI analysis.</p>
                </div>
              </div>
            ) : (
              <div className="card p-5 space-y-4 animate-fade-in">
                {/* Header */}
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h2 className="font-rajdhani font-bold text-xl text-rs-text">{selectedAlert.name}</h2>
                    <span className={`badge flex-shrink-0 ${SEVERITY_CONFIG[selectedAlert.severity]?.cls || 'badge-neutral'}`}>
                      {selectedAlert.severity}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-rs-text-3">
                    <span className="flex items-center gap-1">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      </svg>
                      {selectedAlert.location}
                    </span>
                    <span className="pill capitalize">{selectedAlert.disaster_type}</span>
                    <span>{getTimeAgo(selectedAlert.onsetTime || selectedAlert.created_at)}</span>
                    {selectedAlert.source && <span>Source: {selectedAlert.source}</span>}
                  </div>
                </div>

                {/* Description */}
                <div className="p-4 bg-rs-surface-2 rounded-lg border border-rs-border">
                  <p className="text-sm text-rs-text-2 leading-relaxed">{selectedAlert.description || 'No description available.'}</p>
                </div>

                {/* Affected population */}
                {selectedAlert.affectedPopulation && (
                  <div className="flex items-center gap-3 p-3 bg-amber-900/20 border border-amber-800/50 rounded-lg">
                    <svg className="w-4 h-4 text-amber-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <div>
                      <p className="text-xs font-semibold text-amber-400">Affected Population</p>
                      <p className="text-sm text-amber-400 font-bold">{selectedAlert.affectedPopulation?.toLocaleString('en-IN')} people</p>
                    </div>
                  </div>
                )}

                {/* AI Report */}
                <div>
                  <h3 className="section-title">AI Situation Report</h3>
                  {loadingReport ? (
                    <div className="space-y-2">
                      <div className="skeleton h-4 rounded w-full" />
                      <div className="skeleton h-4 rounded w-5/6" />
                      <div className="skeleton h-4 rounded w-4/5" />
                    </div>
                  ) : aiReport ? (
                    <div className="p-4 bg-blue-900/20 border border-blue-800/50 rounded-lg">
                      <p className="text-sm text-rs-text-2 leading-relaxed whitespace-pre-line">{aiReport.report}</p>
                      {aiReport.confidence > 0 && (
                        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-blue-200 flex-wrap">
                          <span className="text-xs text-blue-600 font-medium">Confidence: {Math.round(aiReport.confidence * 100)}%</span>
                          {aiReport.dataSources?.length > 0 && (
                            <span className="text-xs text-rs-text-4">· Sources: {aiReport.dataSources.join(', ')}</span>
                          )}
                          {aiReport.source && (
                            <span className={`pill text-[10px] ${aiReport.source === 'demo-fallback' ? 'bg-amber-900/30 text-amber-400' : 'bg-emerald-900/30 text-emerald-400'}`}>
                              {aiReport.source === 'demo-fallback' ? 'Demo Fallback' : 'AI Generated'}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-rs-text-3 italic">Select an alert to load AI analysis.</p>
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
