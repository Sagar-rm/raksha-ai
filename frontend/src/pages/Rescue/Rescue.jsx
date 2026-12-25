import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useUpdates } from '../../hooks/useUpdates';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { useResponderGPS } from '../../hooks/useResponderGPS';
import { useSSE } from '../../hooks/useSSE';
import { isStale, useRescueRoute } from '../../hooks/useRescueRoute';
import { isOpenSOS, sosPath } from '../../services/sosService';
import MapView from '../../components/MapView/MapView';
import EarthquakePanel from '../../components/EarthquakePanel/EarthquakePanel';
import { isValidLatLng, calculateBoundsCenter } from '../../utils/latlng';
import { fetchTeams, fetchStats, fetchActiveSOS, claimSOS, fetchResponderHistory, assignSOS, updateSOSStatus, updateTeamStatus, getTeamLocations } from '../../services/rescueService';
import RelativeTime from '../../components/RelativeTime/RelativeTime';
import { formatAbsoluteTime } from '../../utils/timestamp';

const SOS_STATUS = {
  active:      { label: 'Active',      cls: 'badge-critical', desc: 'Awaiting acknowledgement' },
  acknowledged:{ label: 'Acknowledged',cls: 'badge-info',     desc: 'Claimed by responder' },
  responding:  { label: 'Responding',  cls: 'badge-warning',  desc: 'Team assigned' },
  resolved:    { label: 'Resolved',    cls: 'badge-safe',     desc: 'Incident resolved' },
  cancelled:   { label: 'Cancelled',   cls: 'badge-neutral',  desc: 'Cancelled by citizen' },
  failed:      { label: 'Failed',      cls: 'badge-critical', desc: 'Response failed' },
};

const TEAM_STATUS = {
  active:     { cls: 'badge-safe',     label: 'Active' },
  'en-route': { cls: 'badge-warning',  label: 'En Route' },
  standby:    { cls: 'badge-neutral',  label: 'Standby' },
  'off-duty': { cls: 'badge-neutral',  label: 'Off Duty' },
};

function IncidentHistory({ refreshKey }) {
  const tr = useTranslation();
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const size = 20;
  useEffect(() => {
    let current = true;
    setRows(null);
    setFailed(false);
    fetchResponderHistory({ closed_only: true, limit: size + 1, offset })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Invalid history');
        if (current) setRows(data);
      })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [offset, refreshKey]);

  return (
    <section className="card space-y-3 p-4">
      <h2 className="section-title">{tr('ui.closedIncidents')}</h2>
      {failed ? <p role="alert">{tr('ui.unableToLoadHistoryUseRefreshTo')}</p>
        : !rows ? <p>{tr('ui.loadingHistory')}</p>
        : !rows.length ? <p>{tr('ui.noClosedIncidentsOnThisPage')}</p>
        : rows.slice(0, size).map(row => (
          <article key={row.id} className="rounded-lg bg-rs-surface-2 border border-rs-border p-3">
            <div className="flex justify-between">
              <span className="font-mono text-sm">SOS #{row.id}</span>
              <span className={`badge ${SOS_STATUS[row.status]?.cls}`}>{tr(SOS_STATUS[row.status]?.label)}</span>
            </div>
            <p className="text-sm text-rs-text-2">{row.message}</p>
            <p className="text-xs text-rs-text-3">{tr('ui.reported')} {formatAbsoluteTime(row.created_at)}
              {row.claimed_by && ` ${tr('ui.responder3')}${row.claimed_by}`}
              {row.assigned_team_id && ` ${tr('ui.team3')}${row.assigned_team_id}`}
            </p>
            {row.failure_reason && <p className="text-xs text-rs-text-2">{tr(row.failure_reason)}</p>}
          </article>
        ))}
      <div className="flex gap-2">
        <button className="btn btn-secondary btn-sm" disabled={!offset} onClick={() => setOffset(offset - size)}>{tr('core.previous')}</button>
        <button className="btn btn-secondary btn-sm" disabled={!rows || rows.length <= size} onClick={() => setOffset(offset + size)}>{tr('core.next')}</button>
      </div>
    </section>
  );
}

export default function Rescue() {
  const tr = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const userLocation = useAppStore((s) => s.userLocation);

  // Development-only preview: allow inspecting the rescue console without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  const [teams, setTeams] = useState([]);
  const [stats, setStats] = useState({});
  const [sosList, setSosList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const selectedSOS = sosList.find(row => row.id === selectedId);
  const [actionError, setActionError] = useState(null);
  const loadRequest = useRef(null);
  const [actionLoading, setActionLoading] = useState(null);
  const [resolveConfirm, setResolveConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [activeTab, setActiveTab] = useState('incidents');
  const enabled = isAuthenticated && !isAuthLoading;
  const { active: isTracking, stopping, fix: myLocation, shared, error: locationError,
    start: startTracking, stop: stopTracking } = useResponderGPS(enabled && user?.role === 'responder');
  const [teamLocations, setTeamLocations] = useState([]);
  const teamRequest = useRef(null);
  const assigned = useRef([]);
  const [destination, setDestination] = useState(null);
  const [, tick] = useState(0);
  const fresh = myLocation && !isStale(myLocation.recorded_at);
  const origin = !locationError && fresh && shared && !isStale(shared.updated_at) ? shared : null;
  const navigating = destination && selectedSOS && destination.id === selectedSOS.id && origin && selectedSOS.claimed_by === user?.id;
  const { route: navigationRoute, error: routeError, loading: routing } =
    useRescueRoute(navigating ? origin : null, selectedSOS, destination?.attempt);
  useEffect(() => { if (!isTracking || destination?.id !== selectedId) setDestination(null); }, [isTracking, destination, selectedId]);

  const loadTeamLocations = useCallback(async () => {
    const request = getTeamLocations();
    teamRequest.current = request;
    try {
      const rows = await request;
      if (teamRequest.current === request) setTeamLocations(Array.isArray(rows) ? rows : []);
    } catch {
      if (teamRequest.current === request) setTeamLocations([]);
    }
  }, []);

  const load = useCallback(async () => {
    const request = Promise.all([fetchTeams(), fetchStats(), fetchActiveSOS()]);
    loadRequest.current = request;
    try {
      const [teamRows, counts, incidents] = await request;
      if (loadRequest.current !== request) return;
      if (!Array.isArray(teamRows) || !Array.isArray(incidents) || !counts) {
        throw new Error('Invalid operations response');
      }
      setTeams(teamRows);
      setStats(counts);
      const open = incidents.filter(isOpenSOS);
      const mine = open.filter(row => row.claimed_by === user?.id ||
        teamRows.some(team => team.id === row.assigned_team_id)).map(row => row.id);
      if (assigned.current.some(id => !mine.includes(id))) stopTracking();
      assigned.current = mine;
      setSosList(open);
      setSelectedId(id => open.some(row => row.id === id) ? id : null);
      setError(null);
    } catch (err) {
      if (loadRequest.current !== request) return;
      if ([401, 403].includes(err.response?.status)) {
        setTeams([]);
        setSosList([]);
        setStats({});
        setError('Access denied. Approved responder access is required.');
        if (!isPreview) navigate('/login');
      } else {
        setError('Queue refresh failed. Displayed records may be stale. Refresh before acting.');
      }
    } finally {
      if (loadRequest.current === request) setLoading(false);
    }
  }, [navigate, isPreview, user?.id, stopTracking]);

  const refresh = useCallback(() => {
    load();
    loadTeamLocations();
  }, [load, loadTeamLocations]);
  const onQueueEvent = useCallback(event => {
    if (event.type === 'team_location') loadTeamLocations();
    else refresh();
  }, [refresh, loadTeamLocations]);
  useUpdates('rescue_team', topics => { if (!topics.includes('*')) refresh(); });
  const { isConnected: sseConnected } = useSSE('/api/sos/queue/events', { enabled, onMessage: onQueueEvent });
  const onIncidentEvent = useCallback(event => {
    if (event.type === 'location_update') load();
  }, [load]);
  useSSE(selectedId ? sosPath(selectedId) + '/events' : '', { enabled, onMessage: onIncidentEvent });

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) { navigate('/login'); return; }
    refresh();
    const interval = setInterval(refresh, 30000);
    const clock = setInterval(() => tick(n => n + 1), 10000);
    return () => {
      clearInterval(clock);
      clearInterval(interval);
      teamRequest.current = null;
      loadRequest.current = null;
    };
  }, [isAuthenticated, isAuthLoading, navigate, isPreview, refresh]);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const mutateIncident = async (sos, send, expected, message) => {
    if (actionLoading || error) return;
    setActionLoading(sos.id);
    setActionError(null);
    try {
      const result = await send();
      if (result?.success !== true || result.status !== expected) {
        throw new Error('Unconfirmed status');
      }
      showToast(message, 'success');
      if (expected === 'resolved') stopTracking();
    } catch (err) {
      const detail = err.response?.data?.detail;
      const reason = typeof detail === 'string' ? detail : detail?.message;
      setActionError(reason || 'Incident update was not confirmed. Check the refreshed queue before retrying.');
    } finally {
      await load();
      setActionLoading(null);
    }
  };

  const handleClaim = sos => mutateIncident(sos, () => claimSOS(sos.id),
    'acknowledged', 'Incident claimed and acknowledged.');
  const handleAssign = (sos, teamId) => mutateIncident(sos, () => assignSOS(sos.id, teamId),
    'responding', 'Team assigned successfully.');

  const handleTeamStatusChange = async (team, status) => {
    setActionLoading(`team-${team.id}`);
    try {
      await updateTeamStatus(team.id, { status, current_task: team.current_task });
      setTeams((prev) => prev.map((t) => t.id === team.id ? { ...t, status } : t));
      showToast(`${tr('ui.teamStatusUpdatedTo')} ${tr(status)}.`, 'success');
    } catch (err) {
      if (err.response?.status === 403) {
        showToast('Not authorized to update this team.', 'error');
      } else if (err.response?.status === 400) {
        showToast(err.response.data.detail || 'Invalid status transition.', 'error');
      } else {
        showToast('Failed to update team status. Please retry.', 'error');
      }
    } finally {
      setActionLoading(null);
    }
  };

  const handleResolveSOS = (sos) => {
    setResolveConfirm(sos.id);
  };

  const cancelResolve = () => {
    setResolveConfirm(null);
  };

  const executeResolve = (sos) => {
    setResolveConfirm(null);
    return mutateIncident(sos, () => updateSOSStatus(sos.id, 'resolved', undefined, sos.status),
      'resolved', 'Incident marked as resolved.');
  };

  const displayTeams = teams;
  const mapMarkers = [
    ...sosList
      .filter((s) => isValidLatLng(s.lat, s.lng))
      .map((s) => ({
        lat: s.lat,
        lng: s.lng,
        id: s.id,
        color: 'red',
        popup: (
          <div className="text-xs">
            <p className="font-bold text-red-500 mb-1">SOS #{String(s.id).slice(-6)}</p>
            <p>{tr('ui.status')} {tr(s.status)}</p>
            {s.claimed_by && <p>{tr('ui.claimedByResponder')} {s.claimed_by}</p>}
          </div>
        ),
      })),
    ...teamLocations
      .filter(l => l.responder_id !== user?.id && !l.stale && !isStale(l.updated_at) && isValidLatLng(l.lat, l.lng))
      .map((l) => ({
        lat: l.lat,
        lng: l.lng,
        id: `responder-${l.team_id}-${l.responder_id}`,
        color: 'team',
        popup: (
          <div className="text-xs">
            <p className="font-bold text-amber-600 mb-1">{teams.find(t => t.id === l.team_id)?.name} {tr('ui.responder3')}{l.responder_id}</p>
            <p>{tr('ui.accuracy')} {l.accuracy != null ? `±${Math.round(l.accuracy)}m` : tr('ui.unknown')}</p>
            <p>{tr('ui.updated3')} {l.updated_at ? <RelativeTime timestamp={l.updated_at} /> : tr('ui.unknown')}</p>
          </div>
        ),
      })),
  ];

  const points = mapMarkers.map(m => [m.lat, m.lng]);
  if (fresh) points.push([myLocation.lat, myLocation.lng]);
  const mapCenter = calculateBoundsCenter(points);
  const busyTeams = new Set(sosList.map(row => row.assigned_team_id));
  const availableTeams = teams.filter(team => team.status !== 'off-duty' && !busyTeams.has(team.id));
  const disabled = Boolean(actionLoading || error);
  const statCards = [
    { label: 'Open SOS', value: sosList.length, color: 'text-red-400', bg: 'bg-red-900/20 border-red-800/50' },
    { label: 'Awaiting claim', value: sosList.filter(s => s.status === 'active').length, color: 'text-amber-400', bg: 'bg-amber-900/20 border-amber-800/50' },
    { label: 'Acknowledged', value: sosList.filter(s => s.status === 'acknowledged').length, color: 'text-blue-400', bg: 'bg-blue-900/20 border-blue-800/50' },
    { label: 'Responding', value: sosList.filter(s => s.status === 'responding').length, color: 'text-amber-400', bg: 'bg-amber-900/20 border-amber-800/50' },
    { label: 'Teams Active', value: stats.teams_active ?? '—', color: 'text-emerald-400', bg: 'bg-emerald-900/20 border-emerald-800/50' },
    { label: 'Resolved', value: stats.resolved_sos ?? '—', color: 'text-blue-400', bg: 'bg-blue-900/20 border-blue-800/50' },
  ];

  if (loading) {
    return (
      <div className="page-container bg-rs-bg flex items-center justify-center">
        <div className="text-center">
          <svg className="w-6 h-6 animate-spin text-rs-blue mx-auto mb-2" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          <p className="text-sm text-rs-text-3">{tr('ui.loadingOperationsConsole')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container bg-rs-bg">
      {/* Toast */}
      {toast && (
        <div className={`toast ${toast.type === 'success' ? 'toast-success' : toast.type === 'error' ? 'toast-error' : 'toast-info'}`}>
          {tr(toast.msg)}
        </div>
      )}

      <div className="page-inner">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className={`badge ${
                user?.role === 'admin' ? 'badge-info bg-purple-100 text-purple-700 border-purple-200' : 'badge-warning'
              }`}>{user?.role === 'admin' ? tr('ui.admin') : tr('ui.responder')}</span>
              {sseConnected && (
                <span className="badge badge-safe bg-emerald-100 text-emerald-700 border-emerald-200 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  {tr('ui.live')}
                </span>
              )}
              {!sseConnected && <span className="badge badge-neutral">{tr('ui.pollingEvery30s')}</span>}
              <span className={origin ? 'badge badge-safe' : 'badge badge-neutral'}>
                {stopping ? tr('ui.stopping') : !isTracking ? tr('ui.trackingOff') : locationError ? tr('ui.sharingUnconfirmed')
                  : !myLocation ? tr('ui.waitingForGps') : !fresh ? tr('ui.staleGps') : origin ? tr('ui.trackingLive') : tr('ui.uploadingGps')}
              </span>
            </div>
            <h1 className="page-title">{tr('ui.operationsConsole')}</h1>
            <p className="page-subtitle">{tr('ui.incidentManagementAndRescueTeamCoordination')}</p>
            {myLocation && <p className="text-xs text-rs-text-2 mt-1">
              GPS {myLocation.lat.toFixed(6)}, {myLocation.lng.toFixed(6)} · {myLocation.accuracy != null
                ? '±' + Math.round(myLocation.accuracy) + ' m' : tr('ui.accuracyUnknown')} {tr('ui.updated4')} {formatAbsoluteTime(myLocation.recorded_at)}
            </p>}
            <p className="text-xs text-rs-text-3 mt-1">{tr('ui.startTrackingSharesGpsWithYourTeams')}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0 self-start sm:self-auto">
            <button onClick={refresh} className="btn btn-secondary btn-sm flex-shrink-0" disabled={loading}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              {tr('ui.refresh')}
            </button>
            {isTracking ? (
              <button onClick={() => stopTracking()}
                className="btn btn-sm bg-red-600 text-white hover:bg-red-700 flex-shrink-0">
                <svg className="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {tr('ui.stopTracking')}
              </button>
            ) : (
              <button onClick={startTracking} disabled={loading || stopping || user?.role !== 'responder'}
                className="btn btn-sm bg-emerald-600 text-white hover:bg-emerald-700 flex-shrink-0">
                <svg className="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                </svg>
                {tr('ui.startTracking')}
              </button>
            )}
          </div>
        </div>

        {locationError && (
          <div className="alert-banner-warning mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {tr(locationError)}
          </div>
        )}

        {error && (
          <div className="alert-banner-info mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {tr(error)}
          </div>
        )}

        {actionError && (
          <div role="alert" className="alert-banner-warning mb-4">
            <span className="flex-1">{tr(actionError)}</span>
            <button className="btn btn-sm" onClick={() => setActionError(null)}>{tr('ui.dismiss')}</button>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          {statCards.map((s) => (
            <div key={s.label} className={`stat-card border ${s.bg}`}>
              <span className={`stat-value ${s.color}`}>{error ? '—' : s.value}</span>
              <span className="stat-label">{tr(s.label)}</span>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 p-1 bg-rs-surface-2 rounded-lg border border-rs-border mb-4 w-fit">
          {[
            { key: 'incidents', label: 'Incidents' },
            { key: 'history', label: 'History' },
            { key: 'teams', label: 'Teams' },
            { key: 'map', label: 'Map' },
          ].map((tab) => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                 activeTab === tab.key
                   ? 'bg-rs-blue text-white shadow-sm border border-rs-border'
                   : 'text-rs-text-3 hover:text-rs-text'
              }`}>
              {tr(tab.label)}
              {tab.key === 'incidents' && !error && sosList.length > 0 && (
                <span className="ml-1.5 w-4 h-4 bg-red-600 text-white text-[10px] rounded-full inline-flex items-center justify-center font-bold">
                  {sosList.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'history' && <IncidentHistory refreshKey={sosList} />}
        {activeTab === 'incidents' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            {/* Incident List */}
            <div className="lg:col-span-2 space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="section-title mb-0">{tr('ui.sosIncidents')}{error ? '—' : sosList.length})</span>
              </div>

              {sosList.length === 0 ? (
                <div className="card p-8">
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <p className="empty-state-title">{error ? tr('ui.queueUnavailable') : tr('ui.noOpenIncidents2')}</p>
                    <p className="empty-state-desc text-xs">{error ? tr('ui.refreshToRetry') : tr('ui.noPendingRequestsInTheLastRefresh')}</p>
                  </div>
                </div>
              ) : (
                sosList.map((sos) => {
                  const cfg = SOS_STATUS[sos.status] || SOS_STATUS.active;
                  const isSelected = selectedSOS?.id === sos.id;
                  const isClaimedByOther = sos.claimed_by && sos.claimed_by !== user?.id;
                  return (
                    <div key={sos.id} className={`w-full text-left card p-4 transition-all ${isSelected ? 'ring-2 ring-rs-blue' : 'hover:shadow-card-md'} ${isClaimedByOther ? 'opacity-75 border-l-4 border-amber-500' : ''}`}>
                      <button className="w-full text-left" aria-pressed={isSelected} onClick={() => {
                        setSelectedId(isSelected ? null : sos.id);
                        setResolveConfirm(null);
                      }}>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="font-mono text-xs font-bold text-rs-text">SOS #{sos.id}</span>
                        <span className={`badge ${cfg.cls}`}>{tr(cfg.label)}</span>
                      </div>
                      <p className="text-xs text-rs-text-2 mb-1 line-clamp-2">{sos.message || tr('ui.emergencySos')}</p>
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <span className="text-[11px] text-rs-text-4">
                          <RelativeTime timestamp={sos.created_at} />
                        </span>
                        {isClaimedByOther && (
                          <span className="text-[11px] text-amber-400 bg-amber-900/20 px-2 py-0.5 rounded">
                            {tr('ui.claimedByOther')}
                          </span>
                        )}
                      </div>
                      </button>
                      {sos.status === 'active' && !sos.claimed_by && (
                        <button onClick={() => handleClaim(sos)} disabled={disabled}
                          className="btn btn-sm bg-blue-900/20 text-rs-blue border border-blue-800/50 mt-2 w-full">
                          {tr('ui.claimAcknowledge')}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Incident Detail */}
            <div className="lg:col-span-3">
              {!selectedSOS ? (
                <div className="card p-10 h-full flex items-center justify-center">
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <svg className="w-5 h-5 text-rs-text-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                    </div>
                    <p className="empty-state-title">{tr('ui.selectAnIncident')}</p>
                    <p className="empty-state-desc text-xs">{tr('ui.clickAnIncidentToViewDetailsAnd')}</p>
                  </div>
                </div>
              ) : (
                <div className="card p-5 space-y-4 animate-fade-in">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-rajdhani font-bold text-xl text-rs-text">
                        SOS #{selectedSOS.id}
                      </h2>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`badge ${(SOS_STATUS[selectedSOS.status] || SOS_STATUS.active).cls}`}>
                          {tr((SOS_STATUS[selectedSOS.status] || SOS_STATUS.active).label)}
                        </span>
                        <span className="text-xs text-rs-text-4">
                          <RelativeTime timestamp={selectedSOS.created_at} />
                        </span>
                        {selectedSOS.claimed_by && (
                          <span className={`badge ${selectedSOS.claimed_by === user?.id ? 'badge-info' : 'badge-warning'}`}>
                            {selectedSOS.claimed_by === user?.id ? tr('ui.claimedByYou') : `${tr('ui.claimedByResponder2')} ${selectedSOS.claimed_by}`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    {selectedSOS.lat != null && selectedSOS.lng != null && isValidLatLng(selectedSOS.lat, selectedSOS.lng) && (
                      <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                        <p className="text-xs text-rs-text-3 mb-0.5">{tr('core.location')}</p>
                        <p className="font-mono text-xs font-medium text-rs-text">
                          {Number(selectedSOS.lat).toFixed(6)}, {Number(selectedSOS.lng).toFixed(6)}
                        </p>
                      </div>
                    )}
                    {selectedSOS.assigned_team_id && (
                      <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                        <p className="text-xs text-rs-text-3 mb-0.5">{tr('ui.assignedTeam')}</p>
                        <p className="font-medium text-xs text-rs-text">
                          {displayTeams.find((t) => t.id === selectedSOS.assigned_team_id)?.name || selectedSOS.assigned_team_id}
                        </p>
                      </div>
                    )}
                    {selectedSOS.claimed_by && (
                      <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                        <p className="text-xs text-rs-text-3 mb-0.5">{tr('ui.claimedBy2')}</p>
                        <p className="font-medium text-xs text-rs-text">
                          {tr('ui.responder')} {selectedSOS.claimed_by} {selectedSOS.claimed_by === user?.id ? tr('ui.you2') : ''}
                        </p>
                      </div>
                    )}
                    {selectedSOS.claimed_at && (
                      <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                        <p className="text-xs text-rs-text-3 mb-0.5">{tr('ui.claimedAt')}</p>
                        <p className="font-mono text-xs text-rs-text">
                          <RelativeTime timestamp={selectedSOS.claimed_at} />
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="p-4 bg-rs-surface-2 rounded-lg border border-rs-border">
                    <p className="text-xs font-semibold text-rs-text-3 mb-1">{tr('ui.message')}</p>
                    <p className="text-sm text-rs-text-2">{selectedSOS.message || tr('ui.emergencySosNoAdditionalDetailsProvided')}</p>
                  </div>

                  {/* Actions */}
                  <div className="space-y-2">
                    {selectedSOS.status === 'active' && !selectedSOS.claimed_by && (
                      <button onClick={() => handleClaim(selectedSOS)}
                        disabled={disabled}
                        className="btn btn-primary w-full">
                        {tr('ui.claimAcknowledgeIncident')}
                      </button>
                    )}

                    {selectedSOS.status === 'acknowledged' && selectedSOS.claimed_by === user?.id && (
                      <div>
                        <label className="label" htmlFor="team-select">{tr('ui.assignRescueTeam')}</label>
                        <div className="flex gap-2">
                          <select id="team-select" className="select flex-1 text-sm"
                            onChange={(e) => e.target.value && handleAssign(selectedSOS, parseInt(e.target.value))}
                            disabled={disabled || !availableTeams.length} value="">
                            <option value="" disabled>{tr('ui.selectATeam')}</option>
                            {availableTeams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name} — {t.agency} ({t.members} {tr('ui.members')} {tr(t.status)}
                                </option>
                              ))}
                          </select>
                        </div>
                        <p className="text-xs text-rs-text-4 mt-1">{availableTeams.length ? tr('ui.onlyAvailableAuthorizedTeamsAreShown') : tr('ui.noAuthorizedTeamIsCurrentlyAvailable')}</p>
                      </div>
                    )}

                    {/* Route-to-incident navigation (Phase 08) */}
                    {['acknowledged', 'responding'].includes(selectedSOS.status) && selectedSOS.claimed_by === user?.id && (
                      <div>
                        <button onClick={() => setDestination({ id: selectedSOS.id, attempt: Date.now() })}
                          disabled={!origin || routing || !isValidLatLng(selectedSOS.lat, selectedSOS.lng) || actionLoading === selectedSOS.id}
                          className={`btn btn-sm w-full ${origin ? 'bg-rs-blue text-white hover:bg-rs-blue-dark' : 'bg-rs-surface-2 text-rs-text-4 border border-rs-border cursor-not-allowed'}`}>
                          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                          {routing ? tr('ui.calculatingRoute') : origin ? tr('ui.navigateToIncident') : tr('ui.startTrackingToNavigate')}
                        </button>
                        {routeError && <p className="text-xs text-amber-400">{tr(routeError)}</p>}
                        {navigationRoute && (
                          <div className="mt-2 p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-semibold text-rs-text-3">{tr('ui.routeToIncident')}</span>
                              <span className="badge badge-safe bg-emerald-900/20 text-emerald-400 text-[10px] border-emerald-800/50">{tr('ui.osrmRoadRoute')}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <p className="text-rs-text-4">{tr('core.distance')}</p>
                                <p className="font-medium text-rs-text">{navigationRoute.distance_km != null ? `${navigationRoute.distance_km} km` : '—'}</p>
                              </div>
                              <div>
                                <p className="text-rs-text-4">{tr('ui.estimatedDrive')}</p>
                                <p className="font-medium text-rs-text">{navigationRoute.vehicle_time_min != null ? `${navigationRoute.vehicle_time_min} min` : '—'}</p>
                              </div>
                            </div>
                            {navigationRoute.warning && (
                              <p className="text-xs text-amber-500 mt-2">{tr(navigationRoute.warning)}</p>
                            )}
                            {navigationRoute.source === 'osrm' && (
                              <button className="btn btn-secondary btn-sm mt-2 mr-2" onClick={() => setActiveTab('map')}>{tr('ui.viewRouteOnMap')}</button>
                            )}
                            <button onClick={() => setDestination(null)}
                              className="btn btn-ghost btn-sm text-xs mt-2 text-rs-text-3">{tr('ui.clearRoute')}</button>
                          </div>
                        )}
                      </div>
                    )}

                    {['acknowledged', 'responding'].includes(selectedSOS.status) && selectedSOS.claimed_by === user?.id && (
                      <div>
                        {resolveConfirm === selectedSOS.id ? (
                          <div className="alert-banner-warning">
                            <div className="flex-1">
                              <span className="font-semibold">{tr('ui.markThisIncidentAsResolved')}</span>
                              <span className="text-xs text-amber-400 ml-1">{tr('ui.thisClosesTheIncidentPermanently')}</span>
                            </div>
                            <div className="flex gap-2 mt-3">
                              <button onClick={() => executeResolve(selectedSOS)}
                                disabled={disabled}
                                className="btn btn-sm bg-red-600 text-white hover:bg-red-700 flex-1">
                                {tr('ui.confirmResolved')}
                              </button>
                              <button onClick={cancelResolve} className="btn btn-sm flex-1">
                                {tr('core.cancel')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button onClick={() => handleResolveSOS(selectedSOS)}
                            disabled={disabled}
                            className="btn btn-sm bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 w-full">
                            {tr('ui.markResolved')}
                          </button>
                        )}
                      </div>
                    )}

                    {(selectedSOS.claimed_by && selectedSOS.claimed_by !== user?.id) && (
                      <div className="alert-banner-warning">
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        {tr('ui.thisIncidentIsClaimedByAnotherResponder')}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'teams' && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {displayTeams.length === 0 ? (
              <div className="sm:col-span-2 lg:col-span-3 card p-8">
                <div className="empty-state">
                  <p className="empty-state-title">{tr('ui.noAuthorizedTeams')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.youAreNotAssignedToAnyRescue')}</p>
                </div>
              </div>
            ) : (
              displayTeams.map((team) => {
                const member = teamLocations.find(row => row.team_id === team.id);
                const tcfg = TEAM_STATUS[team.status] || TEAM_STATUS.standby;
                return (
                  <div key={team.id} className="card p-4">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h3 className="font-semibold text-sm text-rs-text">{team.name}</h3>
                      <span className={`badge ${tcfg.cls}`}>{tr(tcfg.label)}</span>
                    </div>
                    <p className="text-xs text-rs-text-3">{team.agency} · {team.members} {tr('ui.members2')}</p>
                    {team.current_task && <p className="text-xs text-rs-text-2 mt-2 italic">{team.current_task}</p>}
                    <p className="text-xs text-rs-text-3 mb-2">
                      {!member ? tr('ui.teamGpsUnavailable') : member.stale || isStale(member.updated_at)
                        ? tr('ui.staleTeamGps') : isValidLatLng(member.lat, member.lng)
                          ? `${tr('ui.memberGps')} ${member.lat.toFixed(6)}, ${member.lng.toFixed(6)}` : tr('ui.teamGpsUnavailable')}
                    </p>
                    <div>
                      <label className="label" htmlFor={`team-status-${team.id}`}>{tr('ui.teamStatus')}</label>
                      <select
                        id={`team-status-${team.id}`}
                        value={team.status}
                        onChange={(e) => handleTeamStatusChange(team, e.target.value)}
                        disabled={actionLoading === `team-${team.id}`}
                        className="select text-xs w-full"
                      >
                        {['standby', 'active', 'en-route', 'off-duty'].map((s) => (
                          <option key={s} value={s}>{tr(s.charAt(0).toUpperCase() + s.slice(1))}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'map' && (
          <div className="space-y-4">
            {routeError && <p className="text-xs text-amber-400">{tr(routeError)}</p>}
            {navigationRoute && <p className="text-sm text-rs-text-2">
              {selectedId} · {navigationRoute.distance_km} km · {navigationRoute.source === 'osrm'
                ? tr('ui.osrmRoadRoute') : tr('ui.straightLineEstimateOnly')}
              {navigationRoute.vehicle_time_min != null && ` ${tr('ui.estimatedDrive2')} ${navigationRoute.vehicle_time_min} min`}
            </p>}
            <div className="card relative overflow-hidden" style={{ height: '65vh' }}>
              {mapCenter ? (
                <MapView
                  center={mapCenter}
                  zoom={10}
                  markers={mapMarkers}
                  fitPoints={navigating ? [[origin.lat, origin.lng], [selectedSOS.lat, selectedSOS.lng]] : points}
                  userLocation={fresh ? myLocation : null}
                  evacuationRoute={navigationRoute?.path ?? null}
                  height="100%"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-rs-surface-2">
                  <svg className="w-12 h-12 text-rs-text-4 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <p className="text-sm text-rs-text-3">{tr('ui.noValidLocationDataAvailable')}</p>
                  <p className="text-xs text-rs-text-4">{tr('ui.incidentsOrTeamsWithValidCoordinatesWill')}</p>
                </div>
              )}
            </div>
            <EarthquakePanel
              lat={myLocation?.lat ?? userLocation?.lat ?? null}
              lng={myLocation?.lng ?? userLocation?.lng ?? null}
            />
          </div>
        )}
      </div>
    </div>
  );
}
