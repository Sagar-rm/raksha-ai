import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import MapView from '../../components/MapView/MapView';
import { isValidLatLng, calculateBoundsCenter } from '../../utils/latlng';
import { fetchTeams, fetchStats, fetchActiveSOS, claimSOS, acknowledgeSOS, assignSOS, updateSOSStatus, updateTeamStatus, getResponderQueueEventSource, getSOSEventSource } from '../../services/rescueService';

const SOS_STATUS = {
  active:      { label: 'Active',      cls: 'badge-critical', desc: 'Awaiting acknowledgement' },
  acknowledged:{ label: 'Acknowledged',cls: 'badge-info',     desc: 'Claimed by responder' },
  responding:  { label: 'Responding',  cls: 'badge-warning',  desc: 'Team assigned and en route' },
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

const getTimeAgo = (iso) => {
  if (!iso) return '';
  const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
};

export default function Rescue() {
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);

  // Development-only preview: allow inspecting the rescue console without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  const [teams, setTeams] = useState([]);
  const [stats, setStats] = useState({});
  const [sosList, setSosList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSOS, setSelectedSOS] = useState(null);
  const [actionLoading, setActionLoading] = useState(null);
  const [resolveConfirm, setResolveConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [activeTab, setActiveTab] = useState('incidents');
  const [sseConnected, setSseConnected] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  // SSE refs
  const queueEventSourceRef = useRef(null);
  const sosEventSourcesRef = useRef(new Map());
  const processedEventIdsRef = useRef(new Set());
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 10;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, s, sos] = await Promise.all([fetchTeams(), fetchStats(), fetchActiveSOS()]);
      setTeams(t || []);
      setStats(s || {});
      setSosList(Array.isArray(sos) ? sos : []);
      setDemoMode(false);
    } catch (err) {
      console.error('Failed to load responder data:', err);
      // Check if it's an auth error
      if (err.response?.status === 401 || err.response?.status === 403) {
        setError('Authentication failed. Please log in again.');
        if (!isPreview) navigate('/login');
      } else {
        setError('Failed to load data from backend. Showing cached data if available.');
        // Fall back to store data only if we have it, but mark as demo
        const storeTeams = useAppStore.getState().rescueTeams;
        if (storeTeams && storeTeams.length > 0) {
          setTeams(storeTeams);
          setDemoMode(true);
        }
        setSosList([]);
      }
    } finally {
      setLoading(false);
    }
  }, [navigate, isPreview]);

  // Initialize SSE connection for responder queue
  const connectQueueSSE = useCallback(() => {
    const token = localStorage.getItem('raksha_token');
    if (!token) return;

    // Clean up existing connection
    if (queueEventSourceRef.current) {
      queueEventSourceRef.current.close();
    }

    const es = getResponderQueueEventSource(token);
    queueEventSourceRef.current = es;

    es.onopen = () => {
      setSseConnected(true);
      reconnectAttemptsRef.current = 0;
      console.log('Responder queue SSE connected');
    };

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleQueueEvent(data);
      } catch (err) {
        console.warn('Failed to parse SSE message:', event.data, err);
      }
    };

    es.onerror = (err) => {
      setSseConnected(false);
      console.error('Responder queue SSE error:', err);
      queueEventSourceRef.current = null;

      // Attempt reconnection with exponential backoff
      if (reconnectAttemptsRef.current < maxReconnectAttempts) {
        reconnectAttemptsRef.current++;
        const delay = Math.min(1000 * 2 ** reconnectAttemptsRef.current, 30000);
        console.log(`Reconnecting in ${delay}ms (attempt ${reconnectAttemptsRef.current})`);
        reconnectTimeoutRef.current = setTimeout(connectQueueSSE, delay);
      } else {
        console.error('Max reconnection attempts reached');
        setError('Real-time connection lost. Please refresh the page.');
      }
    };
  }, []);

  const handleQueueEvent = useCallback((data) => {
    // Deduplicate events by ID if available
    const eventId = data.sos_id || data.id || JSON.stringify(data);
    if (processedEventIdsRef.current.has(eventId)) {
      return;
    }
    processedEventIdsRef.current.add(eventId);
    // Keep set size manageable
    if (processedEventIdsRef.current.size > 1000) {
      const first = processedEventIdsRef.current.values().next().value;
      processedEventIdsRef.current.delete(first);
    }

    switch (data.type) {
      case 'queue_state':
        // Full queue refresh
        setSosList(data.incidents || []);
        break;
      case 'sos_created':
        setSosList(prev => [data.sos, ...prev.filter(s => s.id !== data.sos.id)]);
        break;
      case 'sos_claimed':
      case 'sos_acknowledged':
      case 'sos_assigned':
      case 'sos_status_change':
        setSosList(prev => prev.map(s => s.id === data.sos_id ? { ...s, ...data } : s));
        if (selectedSOS?.id === data.sos_id) {
          setSelectedSOS(prev => prev ? { ...prev, ...data } : null);
        }
        break;
      case 'team_status_change':
        setTeams(prev => prev.map(t => t.id === data.team_id ? { ...t, ...data } : t));
        break;
      case 'heartbeat':
        // Connection alive
        break;
      default:
        console.log('Unknown queue event type:', data.type);
    }
  }, [selectedSOS]);

  // Connect to per-SOS SSE for selected incident
  const connectSOSSSE = useCallback((sosId) => {
    const token = localStorage.getItem('raksha_token');
    if (!token || sosEventSourcesRef.current.has(sosId)) return;

    const es = getSOSEventSource(sosId, token);
    sosEventSourcesRef.current.set(sosId, es);

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleSOSEvent(sosId, data);
      } catch (err) {
        console.warn('Failed to parse SOS SSE message:', event.data, err);
      }
    };

    es.onerror = () => {
      sosEventSourcesRef.current.delete(sosId);
    };
  }, []);

  const handleSOSEvent = useCallback((sosId, data) => {
    setSosList(prev => prev.map(s => s.id === sosId ? { ...s, ...data } : s));
    if (selectedSOS?.id === sosId) {
      setSelectedSOS(prev => prev ? { ...prev, ...data } : null);
    }
  }, [selectedSOS]);

  const disconnectAllSSE = useCallback(() => {
    if (queueEventSourceRef.current) {
      queueEventSourceRef.current.close();
      queueEventSourceRef.current = null;
    }
    sosEventSourcesRef.current.forEach(es => es.close());
    sosEventSourcesRef.current.clear();
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    setSseConnected(false);
  }, []);

  // Real-time polling fallback (every 30 seconds) if SSE fails
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) { navigate('/login'); return; }

    load();
    connectQueueSSE();

    // Fallback polling
    const interval = setInterval(load, 30000);

    return () => {
      clearInterval(interval);
      disconnectAllSSE();
    };
  }, [isAuthenticated, isAuthLoading, navigate, load, isPreview, connectQueueSSE, disconnectAllSSE]);

  // Connect to selected SOS SSE when selection changes
  useEffect(() => {
    if (selectedSOS?.id) {
      connectSOSSSE(selectedSOS.id);
    }
    return () => {
      // Keep per-SOS connections alive for a bit in case user re-selects
    };
  }, [selectedSOS, connectSOSSSE]);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleClaim = async (sos) => {
    setActionLoading(sos.id);
    try {
      await claimSOS(sos.id);
      // SSE will update the list, but we can optimistically update
      setSosList((prev) => prev.map((s) => s.id === sos.id ? { ...s, status: 'acknowledged', claimed_by: user.id, claimed_at: new Date().toISOString() } : s));
      if (selectedSOS?.id === sos.id) setSelectedSOS((s) => s ? { ...s, status: 'acknowledged', claimed_by: user.id, claimed_at: new Date().toISOString() } : null);
      showToast('Incident claimed and acknowledged.', 'success');
    } catch (err) {
      if (err.response?.status === 409) {
        const detail = err.response.data.detail;
        showToast(`Incident already claimed by ${detail.claimed_by_name || 'another responder'}.`, 'error');
      } else {
        showToast('Failed to claim incident. Please retry.', 'error');
      }
    } finally {
      setActionLoading(null);
    }
  };

  const handleAcknowledge = async (sos) => {
    setActionLoading(sos.id);
    try {
      await acknowledgeSOS(sos.id);
      setSosList((prev) => prev.map((s) => s.id === sos.id ? { ...s, status: 'acknowledged' } : s));
      if (selectedSOS?.id === sos.id) setSelectedSOS((s) => ({ ...s, status: 'acknowledged' }));
      showToast('SOS acknowledged.', 'success');
    } catch (err) {
      if (err.response?.status === 403) {
        showToast('Incident claimed by another responder.', 'error');
      } else {
        showToast('Failed to acknowledge SOS. Please retry.', 'error');
      }
    } finally {
      setActionLoading(null);
    }
  };

  const handleAssign = async (sos, teamId) => {
    setActionLoading(sos.id + teamId);
    try {
      await assignSOS(sos.id, teamId);
      setSosList((prev) => prev.map((s) => s.id === sos.id ? { ...s, status: 'responding', assigned_team_id: teamId } : s));
      if (selectedSOS?.id === sos.id) setSelectedSOS((s) => ({ ...s, status: 'responding', assigned_team_id: teamId }));
      showToast('Team assigned successfully.', 'success');
    } catch (err) {
      if (err.response?.status === 403) {
        showToast('Not authorized to assign this team.', 'error');
      } else if (err.response?.status === 409) {
        showToast('Team already assigned to another incident.', 'error');
      } else if (err.response?.status === 400) {
        showToast(err.response.data.detail || 'Cannot assign this team.', 'error');
      } else {
        showToast('Failed to assign team. Please retry.', 'error');
      }
    } finally {
      setActionLoading(null);
    }
  };

  const handleTeamStatusChange = async (team, status) => {
    setActionLoading(`team-${team.id}`);
    try {
      await updateTeamStatus(team.id, { status, current_task: team.current_task });
      setTeams((prev) => prev.map((t) => t.id === team.id ? { ...t, status } : t));
      showToast(`Team status updated to ${status}.`, 'success');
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

  const executeResolve = async (sos) => {
    setActionLoading(sos.id);
    setResolveConfirm(null);
    try {
      await updateSOSStatus(sos.id, 'resolved');
      setSosList((prev) => prev.map((s) => s.id === sos.id ? { ...s, status: 'resolved' } : s));
      if (selectedSOS?.id === sos.id) setSelectedSOS((s) => ({ ...s, status: 'resolved' }));
      showToast('Incident marked as resolved.', 'success');
    } catch (err) {
      showToast('Failed to mark incident resolved. Please retry.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  // Calculate map center from valid coordinates
  const getMapCenter = useCallback(() => {
    const validCoords = [];
    
    // Add team coordinates
    teams.forEach(t => {
      if (isValidLatLng(t.lat, t.lng)) {
        validCoords.push([t.lat, t.lng]);
      }
    });
    
    // Add SOS coordinates
    sosList.forEach(s => {
      if (isValidLatLng(s.lat, s.lng)) {
        validCoords.push([s.lat, s.lng]);
      }
    });
    
    if (validCoords.length === 0) {
      return null; // Will show "Map location unavailable"
    }
    
    return calculateBoundsCenter(validCoords);
  }, [teams, sosList]);

  const displayTeams = teams.length ? teams : [];
  const mapCenter = getMapCenter();
  const mapMarkers = [
    ...displayTeams
      .filter((t) => isValidLatLng(t.lat, t.lng))
      .map((t) => ({
        lat: t.lat,
        lng: t.lng,
        id: t.id,
        name: t.name,
        agency: t.agency,
        members: t.members,
        status: t.status,
        task: t.current_task,
        popup: (
          <div className="text-xs">
            <p className="font-bold text-emerald-500 mb-1">{t.name}</p>
            <p>{t.agency}</p>
            <p>Status: <strong>{t.status}</strong></p>
            {t.current_task && <p className="mt-1">{t.current_task}</p>}
          </div>
        ),
      })),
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
            <p>Status: {s.status}</p>
            {s.claimed_by && <p>Claimed by: Responder {s.claimed_by}</p>}
          </div>
        ),
      })),
  ];

  const statCards = [
    { label: 'Active SOS',  value: stats.active_sos ?? sosList.filter((s) => s.status === 'active').length, color: 'text-red-400', bg: 'bg-red-900/20 border-red-800/50' },
    { label: 'Acknowledged', value: sosList.filter((s) => s.status === 'acknowledged').length, color: 'text-blue-400', bg: 'bg-blue-900/20 border-blue-800/50' },
    { label: 'Responding',  value: stats.responding_sos ?? sosList.filter((s) => s.status === 'responding').length, color: 'text-amber-400', bg: 'bg-amber-900/20 border-amber-800/50' },
    { label: 'Teams Active',value: stats.teams_active ?? displayTeams.filter((t) => t.status === 'active').length, color: 'text-emerald-400', bg: 'bg-emerald-900/20 border-emerald-800/50' },
    { label: 'Resolved',    value: stats.resolved_sos ?? 0, color: 'text-blue-400', bg: 'bg-blue-900/20 border-blue-800/50' },
  ];

  if (loading) {
    return (
      <div className="page-container bg-rs-bg flex items-center justify-center">
        <div className="text-center">
          <svg className="w-6 h-6 animate-spin text-rs-blue mx-auto mb-2" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          <p className="text-sm text-rs-text-3">Loading operations console…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container bg-rs-bg">
      {/* Toast */}
      {toast && (
        <div className={`toast ${toast.type === 'success' ? 'toast-success' : toast.type === 'error' ? 'toast-error' : 'toast-info'}`}>
          {toast.msg}
        </div>
      )}

      <div className="page-inner">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className={`badge ${
                user?.role === 'admin' ? 'badge-info bg-purple-100 text-purple-700 border-purple-200' : 'badge-warning'
              }`}>{user?.role === 'admin' ? 'Admin' : 'Responder'}</span>
              {sseConnected && (
                <span className="badge badge-safe bg-emerald-100 text-emerald-700 border-emerald-200 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Live
                </span>
              )}
              {demoMode && (
                <span className="badge badge-warning bg-amber-100 text-amber-700 border-amber-200">
                  DEMO DATA
                </span>
              )}
            </div>
            <h1 className="page-title">Operations Console</h1>
            <p className="page-subtitle">Incident management and rescue team coordination</p>
          </div>
          <button onClick={load} className="btn btn-secondary btn-sm flex-shrink-0 self-start sm:self-auto" disabled={loading}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
        </div>

        {error && (
          <div className="alert-banner-info mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {error}
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {statCards.map((s) => (
            <div key={s.label} className={`stat-card border ${s.bg}`}>
              <span className={`stat-value ${s.color}`}>{s.value}</span>
              <span className="stat-label">{s.label}</span>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-rs-surface-2 rounded-lg border border-rs-border mb-4 w-fit">
          {[
            { key: 'incidents', label: 'Incidents' },
            { key: 'teams', label: 'Teams' },
            { key: 'map', label: 'Map' },
          ].map((tab) => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                 activeTab === tab.key
                   ? 'bg-rs-blue text-white shadow-sm border border-rs-border'
                   : 'text-rs-text-3 hover:text-rs-text'
              }`}>
              {tab.label}
              {tab.key === 'incidents' && sosList.filter((s) => s.status === 'active').length > 0 && (
                <span className="ml-1.5 w-4 h-4 bg-red-600 text-white text-[10px] rounded-full inline-flex items-center justify-center font-bold">
                  {sosList.filter((s) => s.status === 'active').length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'incidents' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            {/* Incident List */}
            <div className="lg:col-span-2 space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="section-title mb-0">SOS Incidents ({sosList.length})</span>
              </div>

              {sosList.length === 0 ? (
                <div className="card p-8">
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <p className="empty-state-title">No active incidents</p>
                    <p className="empty-state-desc text-xs">All clear. No pending SOS requests.</p>
                  </div>
                </div>
              ) : (
                sosList.map((sos) => {
                  const cfg = SOS_STATUS[sos.status] || SOS_STATUS.active;
                  const isSelected = selectedSOS?.id === sos.id;
                  const isClaimedByMe = sos.claimed_by === user?.id;
                  const isClaimedByOther = sos.claimed_by && sos.claimed_by !== user?.id;
                  return (
                    <button key={sos.id} onClick={() => setSelectedSOS(isSelected ? null : sos)}
                      className={`w-full text-left card p-4 transition-all ${isSelected ? 'ring-2 ring-rs-blue' : 'hover:shadow-card-md'} ${isClaimedByOther ? 'opacity-75 border-l-4 border-amber-500' : ''}`}>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="font-mono text-xs font-bold text-rs-text">SOS #{sos.id?.slice(-8) || sos.id}</span>
                        <span className={`badge ${cfg.cls}`}>{cfg.label}</span>
                      </div>
                      <p className="text-xs text-rs-text-2 mb-1 line-clamp-2">{sos.message || 'Emergency SOS'}</p>
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <span className="text-[11px] text-rs-text-4">{getTimeAgo(sos.created_at)}</span>
                        {isClaimedByOther && (
                          <span className="text-[11px] text-amber-400 bg-amber-900/20 px-2 py-0.5 rounded">
                            Claimed by other
                          </span>
                        )}
                      </div>
                      {(sos.status === 'active' || sos.status === 'acknowledged') && !isClaimedByOther && (
                        <div className="mt-2 flex gap-2">
                          {sos.status === 'active' && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleClaim(sos); }}
                              disabled={actionLoading === sos.id}
                              className="btn btn-sm bg-blue-900/20 text-rs-blue border border-blue-800/50 hover:bg-blue-800/30 text-xs py-1 flex-1"
                            >
                              Claim & Acknowledge
                            </button>
                          )}
                          {sos.status === 'acknowledged' && isClaimedByMe && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleAcknowledge(sos); }}
                              disabled={actionLoading === sos.id}
                              className="btn btn-sm bg-blue-900/20 text-rs-blue border border-blue-800/50 hover:bg-blue-800/30 text-xs py-1 flex-1"
                            >
                              Acknowledge
                            </button>
                          )}
                        </div>
                      )}
                    </button>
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
                    <p className="empty-state-title">Select an incident</p>
                    <p className="empty-state-desc text-xs">Click an incident to view details and take action.</p>
                  </div>
                </div>
              ) : (
                <div className="card p-5 space-y-4 animate-fade-in">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-rajdhani font-bold text-xl text-rs-text">
                        SOS #{selectedSOS.id?.slice(-8) || selectedSOS.id}
                      </h2>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`badge ${(SOS_STATUS[selectedSOS.status] || SOS_STATUS.active).cls}`}>
                          {(SOS_STATUS[selectedSOS.status] || SOS_STATUS.active).label}
                        </span>
                        <span className="text-xs text-rs-text-4">{getTimeAgo(selectedSOS.created_at)}</span>
                        {selectedSOS.claimed_by && (
                          <span className={`badge ${selectedSOS.claimed_by === user?.id ? 'badge-info' : 'badge-warning'}`}>
                            {selectedSOS.claimed_by === user?.id ? 'Claimed by you' : `Claimed by responder ${selectedSOS.claimed_by}`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    {selectedSOS.lat != null && selectedSOS.lng != null && isValidLatLng(selectedSOS.lat, selectedSOS.lng) && (
                      <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                        <p className="text-xs text-rs-text-3 mb-0.5">Location</p>
                        <p className="font-mono text-xs font-medium text-rs-text">
                          {Number(selectedSOS.lat).toFixed(4)}°N, {Number(selectedSOS.lng).toFixed(4)}°E
                        </p>
                      </div>
                    )}
                    {selectedSOS.assigned_team_id && (
                      <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                        <p className="text-xs text-rs-text-3 mb-0.5">Assigned Team</p>
                        <p className="font-medium text-xs text-rs-text">
                          {displayTeams.find((t) => t.id === selectedSOS.assigned_team_id)?.name || selectedSOS.assigned_team_id}
                        </p>
                      </div>
                    )}
                    {selectedSOS.claimed_by && (
                      <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                        <p className="text-xs text-rs-text-3 mb-0.5">Claimed By</p>
                        <p className="font-medium text-xs text-rs-text">
                          Responder {selectedSOS.claimed_by} {selectedSOS.claimed_by === user?.id ? '(You)' : ''}
                        </p>
                      </div>
                    )}
                    {selectedSOS.claimed_at && (
                      <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                        <p className="text-xs text-rs-text-3 mb-0.5">Claimed At</p>
                        <p className="font-mono text-xs text-rs-text">{getTimeAgo(selectedSOS.claimed_at)}</p>
                      </div>
                    )}
                  </div>

                  <div className="p-4 bg-rs-surface-2 rounded-lg border border-rs-border">
                    <p className="text-xs font-semibold text-rs-text-3 mb-1">Message</p>
                    <p className="text-sm text-rs-text-2">{selectedSOS.message || 'Emergency SOS — no additional details provided.'}</p>
                  </div>

                  {/* Actions */}
                  <div className="space-y-2">
                    {selectedSOS.status === 'active' && (
                      <button onClick={() => handleClaim(selectedSOS)}
                        disabled={actionLoading === selectedSOS.id}
                        className="btn btn-primary w-full">
                        Claim & Acknowledge Incident
                      </button>
                    )}

                    {(selectedSOS.status === 'acknowledged' && selectedSOS.claimed_by === user?.id) && (
                      <button onClick={() => handleAcknowledge(selectedSOS)}
                        disabled={actionLoading === selectedSOS.id}
                        className="btn btn-primary w-full">
                        Acknowledge
                      </button>
                    )}

                    {(selectedSOS.status === 'active' || selectedSOS.status === 'acknowledged') && selectedSOS.claimed_by === user?.id && (
                      <div>
                        <label className="label" htmlFor="team-select">Assign Rescue Team</label>
                        <div className="flex gap-2">
                          <select id="team-select" className="select flex-1 text-sm"
                            onChange={(e) => e.target.value && handleAssign(selectedSOS, parseInt(e.target.value))}
                            defaultValue="">
                            <option value="" disabled>Select a team…</option>
                            {displayTeams
                              .filter(t => t.status !== 'off-duty')
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name} — {t.agency} ({t.members} members) — {t.status}
                                </option>
                              ))}
                          </select>
                        </div>
                        <p className="text-xs text-rs-text-4 mt-1">Only teams you are authorized for and not off-duty are shown.</p>
                      </div>
                    )}

                    {(selectedSOS.status === 'active' || selectedSOS.status === 'acknowledged' || selectedSOS.status === 'responding') && selectedSOS.claimed_by === user?.id && (
                      <div>
                        {resolveConfirm === selectedSOS.id ? (
                          <div className="alert-banner-warning">
                            <div className="flex-1">
                              <span className="font-semibold">Mark this incident as resolved?</span>
                              <span className="text-xs text-amber-400 ml-1">This cannot be undone without backend evidence.</span>
                            </div>
                            <div className="flex gap-2 mt-3">
                              <button onClick={() => executeResolve(selectedSOS)}
                                disabled={actionLoading === selectedSOS.id}
                                className="btn btn-sm bg-red-600 text-white hover:bg-red-700 flex-1">
                                Confirm Resolved
                              </button>
                              <button onClick={cancelResolve} className="btn btn-sm flex-1">
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button onClick={() => handleResolveSOS(selectedSOS)}
                            disabled={actionLoading === selectedSOS.id}
                            className="btn btn-sm bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 w-full">
                            Mark Resolved
                          </button>
                        )}
                      </div>
                    )}

                    {selectedSOS.status === 'resolved' && (
                      <div className="alert-banner-success">
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        This incident has been resolved.
                      </div>
                    )}

                    {selectedSOS.status === 'cancelled' && (
                      <div className="alert-banner-info">
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        This incident was cancelled by the citizen.
                      </div>
                    )}

                    {(selectedSOS.claimed_by && selectedSOS.claimed_by !== user?.id) && (
                      <div className="alert-banner-warning">
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        This incident is claimed by another responder. You cannot take action on it.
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
                  <p className="empty-state-title">No authorized teams</p>
                  <p className="empty-state-desc text-xs">You are not assigned to any rescue teams. Contact an administrator.</p>
                </div>
              </div>
            ) : (
              displayTeams.map((team) => {
                const tcfg = TEAM_STATUS[team.status] || TEAM_STATUS.standby;
                return (
                  <div key={team.id} className="card p-4">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h3 className="font-semibold text-sm text-rs-text">{team.name}</h3>
                      <span className={`badge ${tcfg.cls}`}>{tcfg.label}</span>
                    </div>
                    <p className="text-xs text-rs-text-3">{team.agency} · {team.members} members</p>
                    {team.current_task && <p className="text-xs text-rs-text-2 mt-2 italic">{team.current_task}</p>}
                    {team.lat != null && team.lng != null && isValidLatLng(team.lat, team.lng) && (
                      <p className="text-[11px] font-mono text-rs-text-4 mt-1">
                        {Number(team.lat).toFixed(3)}°N, {Number(team.lng).toFixed(3)}°E
                      </p>
                    )}
                    <div className="mt-3">
                      <label className="label" htmlFor={`team-status-${team.id}`}>Team status</label>
                      <select
                        id={`team-status-${team.id}`}
                        value={team.status}
                        onChange={(e) => handleTeamStatusChange(team, e.target.value)}
                        disabled={actionLoading === `team-${team.id}`}
                        className="select text-xs w-full"
                      >
                        {['standby', 'active', 'en-route', 'off-duty'].map((s) => (
                          <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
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
          <div className="card overflow-hidden" style={{ height: '65vh' }}>
            {mapCenter ? (
              <MapView
                center={mapCenter}
                zoom={10}
                markers={mapMarkers}
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-rs-surface-2">
                <svg className="w-12 h-12 text-rs-text-4 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <p className="text-sm text-rs-text-3">No valid location data available</p>
                <p className="text-xs text-rs-text-4">Incidents or teams with valid coordinates will center the map.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}