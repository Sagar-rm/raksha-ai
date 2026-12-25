import { useTranslation } from '../../hooks/useTranslation';
import LocationPicker from '../../components/LocationPicker';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { sendSOS, fetchMySOS, cancelSOS, fetchSOSTeam, sosPath, isOpenSOS } from '../../services/sosService';
import { isStale, useRescueRoute } from '../../hooks/useRescueRoute';
import { useSSE } from '../../hooks/useSSE';
import { isValidLatLng } from '../../utils/latlng';
import { formatAbsoluteTime, parseTimestamp } from '../../utils/timestamp';
import MapView from '../../components/MapView/MapView';

const EMERGENCY_CONTACTS = [
  { name: 'National Emergency', number: '112' },
  { name: 'NDMA Helpline',      number: '1078' },
  { name: 'Ambulance',          number: '108' },
  { name: 'Fire & Rescue',      number: '101' },
  { name: 'Police',             number: '100' },
  { name: 'Flood Relief',       number: '1800-180-5999' },
];

const STATUS_STEPS = [
  { key: 'submitted',    label: 'SOS Submitted',    desc: 'Your emergency signal has been sent.' },
  { key: 'acknowledged', label: 'Acknowledged',     desc: 'A responder has seen your request.' },
  { key: 'assigned',     label: 'Team Assigned',    desc: 'A rescue team has been assigned. Travel status is not confirmed.' },
  { key: 'resolved',     label: 'Resolved',         desc: 'Your SOS has been resolved.' },
];

function getStepIndex(status) {
  if (!status) return -1;
  if (status === 'active') return 0;
  if (status === 'acknowledged') return 1;
  if (status === 'responding' || status === 'assigned') return 2;
  if (status === 'resolved') return 3;
  return 0;
}

export default function SOS() {
  const tr = useTranslation();
  const navigate = useNavigate();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const setSosStatus = useAppStore((s) => s.setSosStatus);
  const setActiveSOS = useAppStore((s) => s.setActiveSOS);
  const [location, setLocation] = useState(null);

  // Development-only preview: allow inspecting the SOS page without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  const [situation, setSituation] = useState('');
  const [emergencyType, setEmergencyType] = useState('');
  const [priority, setPriority] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | confirm | sending | active | error
  const [sosData, setSosData] = useState(null);
  const [error, setError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);
  const [historyError, setHistoryError] = useState(false);
  const [teamError, setTeamError] = useState(false);
  const historyRequest = useRef(null);
  const [mySOS, setMySOS] = useState([]);
  const [sosLoading, setSosLoading] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const holdTimer = useRef(null);
  const holdStart = useRef(0);
  const [teamDetails, setTeamDetails] = useState(null);
  const [teamLoading, setTeamLoading] = useState(false);
  const [, tick] = useState(0);
  const [routeAttempt, retryRoute] = useState(0);
  const team = teamDetails?.team;
  const stale = team?.stale || (team?.updated_at && isStale(team.updated_at));
  const hasFix = team?.id === sosData?.assigned_team_id && sosData?.status === 'responding' &&
    team?.is_tracking && team.updated_at && !stale && !historyError && isValidLatLng(team.lat, team.lng);
  const { route: teamRoute, loading: teamRouteLoading, error: routeError } =
    useRescueRoute(hasFix ? team : null, sosData, routeAttempt);
  const showIncident = useCallback((incident) => {
    setSosData(incident);
    setActiveSOS(incident);
    setSosStatus(incident?.status ?? null);
    setPhase(incident ? 'active' : 'idle');
    if (!incident) {
      setCancelError(null);
      setError(null);
    }
  }, [setActiveSOS, setSosStatus]);

  // A late pre-mutation poll must not restore a cancelled incident.
  const loadMySOS = useCallback(async () => {
    const request = fetchMySOS();
    historyRequest.current = request;
    setSosLoading(true);
    try {
      const history = await request;
      if (!Array.isArray(history)) throw new Error('Invalid SOS history');
      if (request === historyRequest.current) {
        setMySOS(history);
        setHistoryError(false);
      }
    } catch {
      if (request === historyRequest.current) setHistoryError(true);
      // A failed read does not confirm cancellation. Keep the last known state.
    } finally {
      if (request === historyRequest.current) setSosLoading(false);
    }
  }, []);

  const closeIncident = useCallback((id, status) => {
    setMySOS((items) => items.map((item) => item.id === id ? { ...item, status } : item));
    showIncident(null);
  }, [showIncident]);

  // Restore on reload and reconcile the selected incident on each successful read.
  const incidentId = sosData?.id;
  useEffect(() => {
    if (phase === 'idle') {
      const open = mySOS.find(isOpenSOS);
      if (mySOS.length) showIncident(open ?? null);
    } else if (phase === 'active') {
      const current = mySOS.find((item) => item.id === incidentId);
      if (current && isOpenSOS(current)) showIncident(current);
      if (current && ['resolved', 'cancelled', 'failed'].includes(current.status)) showIncident(null);
    }
  }, [mySOS, phase, incidentId, showIncident]);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) { navigate('/login'); return; }
    loadMySOS();
    const interval = setInterval(loadMySOS, 20000);
    return () => {
      clearInterval(interval);
      historyRequest.current = null;
    };
  }, [isAuthenticated, isAuthLoading, navigate, isPreview, loadMySOS]);

  // Cleanup hold timer
  useEffect(() => () => { if (holdTimer.current) clearInterval(holdTimer.current); }, []);

  // Refresh assignment data alongside the selected incident. Ignore superseded reads.
  useEffect(() => {
    let current = true;
    setTeamError(false);
    if (!sosData?.assigned_team_id) {
      setTeamDetails(null);
      setTeamLoading(false);
      return;
    }
    setTeamLoading(true);
    fetchSOSTeam(sosData.id)
      .then((data) => {
        if (!current) return;
        if (data?.team?.id !== sosData.assigned_team_id) throw new Error('Assignment changed');
        setTeamDetails(data);
      })
      .catch(() => {
        if (current) {
          setTeamDetails(null);
          setTeamError(true);
        }
      })
      .finally(() => { if (current) setTeamLoading(false); });
    return () => { current = false; };
  }, [sosData]);

  useEffect(() => {
    if (!team?.updated_at || stale) return;
    const timer = setTimeout(() => tick(n => n + 1), Math.max(0, parseTimestamp(team.updated_at).getTime() + 300001 - Date.now()));
    return () => clearTimeout(timer);
  }, [team?.updated_at, stale]);

  // Events are refresh hints only. Polling remains available without a stream.
  const handleSSEMessage = useCallback((event) => {
    if (event.type !== 'heartbeat' && event.sos_id === incidentId) loadMySOS();
  }, [incidentId, loadMySOS]);

  const { isConnected: sseConnected } = useSSE(
    incidentId ? `${sosPath(incidentId)}/events` : '',
    { enabled: phase === 'active' && !!incidentId, onMessage: handleSSEMessage }
  );

  const cancelHold = useCallback(() => {
    if (holdTimer.current) { clearInterval(holdTimer.current); holdTimer.current = null; }
    // Background tabs can throttle interval callbacks. Decide completion from
    // the actual elapsed hold time so a full 2-second press still advances.
    const elapsed = holdStart.current ? Date.now() - holdStart.current : 0;
    holdStart.current = 0;
    setHolding(false);
    setHoldProgress(0);
    if (elapsed >= 2000) setPhase('confirm');
  }, []);

  const startHold = () => {
    if (phase !== 'idle') return;
    setHolding(true);
    setHoldProgress(0);
    holdStart.current = Date.now();
    const duration = 2000;
    if (holdTimer.current) clearInterval(holdTimer.current);
    holdTimer.current = setInterval(() => {
      const elapsed = Date.now() - holdStart.current;
      const p = Math.min(100, (elapsed / duration) * 100);
      setHoldProgress(p);
      if (elapsed >= duration) {
        clearInterval(holdTimer.current);
        holdTimer.current = null;
        holdStart.current = 0;
        setHolding(false);
        setHoldProgress(0);
        setPhase('confirm');
      }
    }, 50);
  };

  // A release outside the button still ends the hold. This relies on window
  // events rather than onMouseLeave so a status update shifting the button
  // under the pointer cannot cancel an intentional emergency hold.
  useEffect(() => {
    if (!holding) return undefined;
    window.addEventListener('mouseup', cancelHold);
    window.addEventListener('touchend', cancelHold);
    return () => {
      window.removeEventListener('mouseup', cancelHold);
      window.removeEventListener('touchend', cancelHold);
    };
  }, [holding, cancelHold]);

  const handleConfirm = async () => {
    if (phase !== 'confirm' || !isValidLatLng(location?.lat, location?.lng)) return;
    const {lat, lng} = location;
    setPhase('sending');
    setError(null);
    setSosStatus('sending');
    try {
      const result = await sendSOS({ 
        lat, 
        lng, 
        message: situation || 'Emergency SOS triggered via Raksha AI',
        emergency_type: emergencyType || undefined,
        priority: priority ? parseInt(priority) : undefined,
      });
      setLocation(null);
      showIncident(result);
      loadMySOS();
    } catch (err) {
      if (err.response?.status === 409) {
        setError('An open SOS already exists nearby. No duplicate was created.');
        setPhase('idle');
        setSosStatus(null);
        await loadMySOS();
        return;
      }
      const msg = err.response?.data?.detail || err.message || 'SOS submission failed. Please try again.';
      setError(typeof msg === 'object' ? msg.message || 'SOS submission failed.' : msg);
      setPhase('error');
      setSosStatus(null);
    }
  };

  const handleCancel = async () => {
    if (cancelling || !incidentId) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const result = await cancelSOS(incidentId, sosData.status);
      if (result?.success !== true || result.status !== 'cancelled') {
        throw new Error('Unconfirmed cancellation');
      }
      closeIncident(incidentId, result.status);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setCancelError(typeof detail === 'string'
        ? `${tr('ui.cancellationWasNotConfirmed')} ${tr(detail)}`
        : 'Cancellation was not confirmed. Check your connection and retry.');
    } finally {
      // A lost response can still mean the server committed the cancellation.
      await loadMySOS();
      setCancelling(false);
    }
  };

  const latest = mySOS[0];
  const stepIndex = getStepIndex(sosData?.status || (phase === 'active' ? 'active' : null));

  return (
    <div className="page-container bg-rs-bg">
      {/* Emergency header */}
      <div className="bg-red-600 text-white px-4 py-2.5 flex items-center justify-center gap-3">
        <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
        <span className="text-sm font-semibold">{tr('ui.emergencyInstructions')}</span>
      </div>

      <div className="page-inner-sm">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

          {/* Left — SOS Panel */}
          <div className="lg:col-span-3 space-y-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h1 className="page-title mb-0">{tr('ui.emergencySos')}</h1>
                {phase === 'active' && sosData?.id && (
                  <span className={`badge ${sseConnected ? 'badge-safe bg-emerald-100 text-emerald-700 border-emerald-200' : 'badge-warning bg-amber-100 text-amber-700 border-amber-200'} flex items-center gap-1`}>
                    {sseConnected ? (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        {tr('ui.live')}
                      </>
                    ) : (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        {tr('ui.polling')}
                      </>
                    )}
                  </span>
                )}
              </div>
              <p className="page-subtitle">{tr('ui.sosStatusRefreshesEvery20Seconds')}</p>
              <button className="btn btn-secondary btn-sm mt-2" onClick={loadMySOS} disabled={sosLoading || cancelling}>{tr('ui.refreshStatus')}</button>
            </div>

            {error && phase !== 'error' && <p role="status" className="alert-banner-info">{tr(error)}</p>}
            {historyError && (
              <p role="status" className="alert-banner-warning">{tr('ui.statusRefreshFailedAnyDisplayedIncidentInformation')}</p>
            )}
            {phase === 'idle' && latest && !isOpenSOS(latest) && (
              <p role="status" className={latest.status === 'resolved' ? 'alert-banner-success' : 'alert-banner-info'}>
                {tr('ui.request')} {latest.id} · {tr(latest.status === 'resolved' ? 'Resolution confirmed' : latest.status)}
              </p>
            )}

            {phase !== 'active' && phase !== 'sending' && (
              <LocationPicker value={location} onChange={setLocation} autoLocate={phase === 'confirm'} />
            )}
            {phase === 'active' && sosData && (
              <p className="text-sm text-rs-text-2 mb-3">{tr('ui.sosLocation')} {sosData.lat}, {sosData.lng}</p>
            )}

            {/* Error state */}
            {phase === 'error' && error && (
              <div className="alert-banner-critical">
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                <div className="flex-1">
                  <p className="font-semibold">{tr('ui.sosFailed')}</p>
                  <p className="text-sm text-red-400 mt-0.5">{tr(error)}</p>
                </div>
                <button onClick={() => setPhase('idle')} className="btn btn-sm bg-red-600 text-white hover:bg-red-700">{tr('ui.retry')}</button>
              </div>
            )}

            {/* Main SOS card */}
            <div className="card p-6">
              {/* SOS Button */}
              <div className="flex flex-col items-center gap-5">
                {phase === 'idle' || phase === 'confirm' || phase === 'error' ? (
                  <div className="relative flex flex-col items-center gap-4">
                    {/* Hold button */}
                    <div className="relative">
                      <button
                        onMouseDown={startHold}
                        onMouseUp={cancelHold}
                        onTouchStart={startHold}
                        onTouchEnd={cancelHold}
                        disabled={phase === 'confirm'}
                        aria-label={tr('ui.holdToSendEmergencySos')}
                        className={`relative w-32 h-32 rounded-full font-rajdhani font-bold text-white flex flex-col items-center justify-center select-none transition-transform
                          ${holding ? 'scale-95' : 'hover:scale-105'}
                          ${phase === 'confirm' ? 'bg-red-700' : 'bg-red-600 hover:bg-red-700'}
                        `}
                        style={{
                          animation: phase === 'idle' && !holding ? 'sosRing 2s ease-in-out infinite' : 'none',
                          boxShadow: '0 4px 20px rgba(220,38,38,0.4)',
                        }}
                      >
                        {/* Progress ring */}
                        {holding && (
                          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
                            <circle cx="50" cy="50" r="47" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="4" />
                            <circle cx="50" cy="50" r="47" fill="none" stroke="white" strokeWidth="4"
                              strokeDasharray={`${holdProgress * 2.95} 295`} strokeLinecap="round" />
                          </svg>
                        )}
                        <svg className="w-8 h-8 mb-1 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                        </svg>
                        <span className="text-sm font-bold relative z-10 tracking-widest">
                          {holding ? tr('ui.hold') : 'SOS'}
                        </span>
                      </button>
                    </div>
                    <p className="text-xs text-rs-text-3 text-center">
                      {holding ? `${tr('ui.sMore')}: ${Math.ceil((100 - holdProgress) / 50)}` : tr('ui.pressAndHoldFor2Seconds')}
                    </p>
                  </div>
                ) : phase === 'sending' ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-20 h-20 rounded-full bg-red-900/30 border-4 border-red-800 flex items-center justify-center">
                      <svg className="w-8 h-8 text-red-500 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                      </svg>
                    </div>
                    <div className="text-center">
                      <p className="font-semibold text-rs-text">{tr('ui.sendingSos')}</p>
                      <p className="text-xs text-rs-text-3">{tr('ui.sendingYourConfirmedLocationToResponders')}</p>
                    </div>
                  </div>
                ) : phase === 'active' ? (
                  <div className="flex flex-col items-center gap-3 w-full">
                    <div className="w-20 h-20 rounded-full bg-red-600 flex items-center justify-center"
                      style={{ animation: 'sosRing 1.8s ease-in-out infinite', boxShadow: '0 4px 20px rgba(220,38,38,0.5)' }}>
                      <svg className="w-9 h-9 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                    <div className="text-center">
                      <p className="font-rajdhani font-bold text-lg text-red-600">{tr('ui.sosSignalActive')}</p>
                      <p className="text-xs text-rs-text-3">{tr('ui.request')} {incidentId} · {tr(sosData?.status)}</p>
                    </div>
                  </div>
                ) : null}

                {/* Confirm Dialog */}
                {phase === 'confirm' && (
                  <div className="w-full border border-red-800/50 bg-red-900/20 rounded-lg p-4 animate-fade-in">
                    <p className="font-semibold text-rs-text text-sm mb-1">{tr('ui.confirmEmergencySos')}</p>
                    <p className="text-xs text-rs-text-3 mb-4">{tr('ui.rescueTeamsReceiveYourSosLocationRouting')}</p>
                    <div className="flex gap-3">
                      <button disabled={!location} onClick={handleConfirm} className="btn btn-danger flex-1">
                        {tr('ui.sendSosNow')}
                      </button>
                      <button onClick={() => setPhase('idle')} className="btn btn-secondary flex-1">
                        {tr('core.cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {/* SOS Status Timeline */}
                {phase === 'active' && (
                  <div className="w-full">
                    <div className="space-y-3">
                      {STATUS_STEPS.map((step, i) => (
                        <div key={step.key} className="flex items-start gap-3">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                            i <= stepIndex ? 'bg-red-600 text-white' : 'bg-rs-surface-2 border border-rs-border text-rs-text-4'
                          }`}>
                            {i < stepIndex ? (
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                            ) : i === stepIndex ? (
                              <span className="w-2 h-2 rounded-full bg-white" />
                            ) : (
                              <span className="text-xs font-bold">{i + 1}</span>
                            )}
                          </div>
                          <div>
                            <p className={`text-sm font-semibold ${i <= stepIndex ? 'text-rs-text' : 'text-rs-text-4'}`}>{tr(step.label)}</p>
                            {i === stepIndex && <p className="text-xs text-rs-text-3">{tr(step.desc)}</p>}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Assigned Team Details */}
                    {sosData?.acknowledged_at && (
                      <p className="mt-3 text-sm text-rs-text-2">
                        {tr('ui.acknowledgedByResponder')} {sosData.claimed_by ?? ''} · {formatAbsoluteTime(sosData.acknowledged_at)}
                      </p>
                    )}
                    {teamError && <p className="alert-banner-warning">{tr('ui.team2')}{sosData?.assigned_team_id} {tr('ui.assignedTeamDetailsUnavailable')}</p>}
                    {teamDetails?.team && teamDetails.team.id === sosData?.assigned_team_id && (
                      <div className="mt-4 p-4 bg-emerald-900/20 border border-emerald-800/50 rounded-lg animate-fade-in">
                        <div className="flex items-center gap-2 mb-2">
                          <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <span className="font-semibold text-emerald-400">{tr('ui.rescueTeamAssigned')}</span>
                        </div>
                        <div className="space-y-1 text-sm">
                          <p><span className="font-medium text-rs-text">{tr('ui.team4')}</span> <span className="text-rs-text-2">{teamDetails.team.name}</span></p>
                          <p><span className="font-medium text-rs-text">{tr('ui.agency2')}</span> <span className="text-rs-text-2">{teamDetails.team.agency}</span></p>
                          <p><span className="font-medium text-rs-text">{tr('ui.members3')}</span> <span className="text-rs-text-2">{teamDetails.team.members}</span></p>
                          <p><span className="font-medium text-rs-text">{tr('ui.status')}</span> <span className={`badge ${teamDetails.team.status === 'active' ? 'badge-safe' : teamDetails.team.status === 'responding' ? 'badge-warning' : 'badge-neutral'}`}>{tr(teamDetails.team.status)}</span></p>
                          {teamDetails.team.current_task && (
                            <p><span className="font-medium text-rs-text">{tr('ui.task')}</span> <span className="text-rs-text-2">{teamDetails.team.current_task}</span></p>
                          )}
                          {hasFix ? (
                            <>
                              <p className="text-xs text-rs-text-2">{tr('ui.teamMemberGps')} {team.lat.toFixed(6)}, {team.lng.toFixed(6)}
                                {team.accuracy != null && ` · ±${Math.round(team.accuracy)} m`} {tr('ui.updated4')} {formatAbsoluteTime(team.updated_at)}</p>
                              {teamRoute && <p className="text-xs text-rs-text-2 mt-1">
                                {teamRoute.distance_km} {tr('ui.kmToSosOsrmRoadRoute')}
                                {teamRoute.vehicle_time_min != null && ` ${tr('ui.estimatedDrive2')} ${teamRoute.vehicle_time_min} min`}
                              </p>}
                              {teamRouteLoading && <p className="text-xs text-rs-text-3">{tr('ui.calculatingRoute')}</p>}
                              {routeError && <p className="text-xs text-amber-400">{tr(routeError)}{' '}
                                <button className="btn btn-ghost btn-sm" onClick={() => retryRoute(n => n + 1)}>{tr('ui.retryRoute')}</button>
                              </p>}
                            </>
                          ) : <p className="text-xs text-amber-400">{stale ? tr('ui.staleTeamLocationNoRecentGpsFix') : tr('ui.teamLocationUnavailable')}</p>}
                        </div>

                        {hasFix && isValidLatLng(sosData.lat, sosData.lng) && (
                          <div className="mt-3" style={{ height: '200px' }}>
                            <MapView
                              center={[sosData.lat, sosData.lng]}
                              zoom={14}
                              markers={[
                                {
                                  lat: sosData.lat,
                                  lng: sosData.lng,
                                  id: 'citizen',
                                  color: 'red',
                                  popup: (
                                    <div className="text-xs">
                                      <p className="font-bold text-red-500 mb-1">{tr('ui.sosLocation2')}</p>
                                      <p>{tr('ui.sosIncidentSite')}</p>
                                    </div>
                                  ),
                                },
                                {
                                  lat: teamDetails.team.lat,
                                  lng: teamDetails.team.lng,
                                  id: 'team',
                                  color: 'team',
                                  popup: (
                                    <div className="text-xs">
                                      <p className="font-bold text-emerald-600 mb-1">{tr('ui.rescueTeam')}</p>
                                      <p>{teamDetails.team.name}</p>
                                    </div>
                                  ),
                                },
                              ]}
                              evacuationRoute={teamRoute?.path ?? null}
                              fitPoints={[[sosData.lat, sosData.lng], [team.lat, team.lng]]}
                              showLayers={[]}
                              height="100%"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {!sosData?.assigned_team_id && (
                      <div className="mt-4 p-4 bg-amber-900/20 border border-amber-800/50 rounded-lg animate-fade-in">
                        <div className="flex items-center gap-2 mb-2">
                          <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span className="font-semibold text-amber-400">{tr('ui.awaitingTeamAssignment')}</span>
                        </div>
                        <p className="text-sm text-rs-text-3">{sosData?.status === 'active' ? tr('ui.waitingForAResponderToAcknowledgeYour') : tr('ui.noTeamAssignmentConfirmedYet')}</p>
                      </div>
                    )}

                    {teamLoading && !teamDetails && (
                      <div className="mt-4 p-4 bg-rs-surface-2 border border-rs-border rounded-lg animate-fade-in">
                        <div className="flex items-center gap-2 text-rs-text-3">
                          <svg className="w-4 h-4 animate-spin text-rs-blue" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                          </svg>
                          <span>{tr('ui.loadingTeamDetails')}</span>
                        </div>
                      </div>
                    )}

                    {cancelError && (
                      <p role="alert" className="alert-banner-critical mt-4">{tr(cancelError)}</p>
                    )}
                    <button onClick={handleCancel} disabled={cancelling}
                        className="btn w-full mt-4 bg-emerald-900/20 text-emerald-400 border border-emerald-800/50 hover:bg-emerald-800/30 text-sm">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      {cancelling ? tr('ui.cancelling') : cancelError ? tr('ui.retryCancellation') : tr('ui.iAmSafeCancelSos')}
                    </button>
                  </div>
                )}
              </div>

              {/* Emergency Type & Priority */}
              {(phase === 'idle' || phase === 'error') && (
                <div className="mt-5 pt-4 border-t border-rs-border">
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="label" htmlFor="emergency_type">{tr('ui.emergencyType')}</label>
                      <select
                        id="emergency_type"
                        value={emergencyType}
                        onChange={(e) => setEmergencyType(e.target.value)}
                        className="select"
                      >
                        <option value="">{tr('ui.selectTypeOptional')}</option>
                        <option value="medical">{tr('ui.medical')}</option>
                        <option value="fire">{tr('ui.fire')}</option>
                        <option value="flood">{tr('core.flood')}</option>
                        <option value="earthquake">{tr('core.earthquake')}</option>
                        <option value="crime">{tr('ui.crimeSafety')}</option>
                        <option value="other">{tr('ui.other')}</option>
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor="priority">{tr('ui.priority')}</label>
                      <select
                        id="priority"
                        value={priority}
                        onChange={(e) => setPriority(e.target.value ? parseInt(e.target.value) : '')}
                        className="select"
                      >
                        <option value="">{tr('ui.selectPriorityOptional')}</option>
                        <option value="1">{tr('ui.n1CriticalLifeThreatening')}</option>
                        <option value="2">{tr('ui.n2HighUrgent')}</option>
                        <option value="3">{tr('ui.n3MediumSoon')}</option>
                        <option value="4">{tr('ui.n4LowMonitoring')}</option>
                      </select>
                    </div>
                  </div>

                  {/* Situation input */}
                  <label className="label" htmlFor="situation">{tr('ui.describeYourSituationOptional')}</label>
                  <textarea
                    id="situation"
                    value={situation}
                    onChange={(e) => setSituation(e.target.value)}
                    placeholder={tr('ui.eGFloodWaterEnteredOurHouse')}
                    rows={3}
                    className="input resize-none text-sm"
                    maxLength={500}
                  />
                  <p className="text-xs text-rs-text-4 mt-1">{situation.length}/500 {tr('ui.n500Characters')}</p>
                </div>
              )}
            </div>

            {/* SMS Fallback */}
            <div className="card p-4 border-amber-800/50 bg-amber-900/20">
              <h3 className="text-xs font-bold uppercase tracking-wide text-amber-400 mb-2">{tr('ui.offlineNoInternet')}</h3>
              <p className="text-xs text-amber-400 mb-3">
                {tr('ui.ifYouCannotSendSosOnlineYou')}
              </p>
              <a href="tel:112" className="btn btn-sm bg-amber-600 text-white hover:bg-amber-700 no-underline w-full">
                {tr('ui.call112NationalEmergency')}
              </a>
            </div>
          </div>

          {/* Right — Emergency Contacts & Past SOS */}
          <div className="lg:col-span-2 space-y-4">
            <div className="card p-5">
              <h2 className="section-title">{tr('ui.emergencyHelplines')}</h2>
              <div className="space-y-2">
                {EMERGENCY_CONTACTS.map((c) => (
                  <a key={c.number} href={`tel:${c.number}`}
                    className="flex items-center justify-between p-3 rounded-lg bg-rs-surface-2 hover:bg-rs-border/40 transition-colors no-underline group">
                    <span className="text-sm font-medium text-rs-text-2 group-hover:text-rs-text">{tr(c.name)}</span>
                    <span className="font-bold text-rs-blue font-mono text-sm">{c.number}</span>
                  </a>
                ))}
              </div>
            </div>

            {/* Past SOS */}
            <div className="card p-5">
              <h2 className="section-title">{tr('ui.mySosHistory')}</h2>
              {sosLoading ? (
                <div className="space-y-2">{[1,2].map(i => <div key={i} className="skeleton h-16 rounded-lg" />)}</div>
              ) : historyError && !mySOS.length ? <p>{tr('ui.historyUnavailable')}</p> : mySOS.length === 0 ? (
                <div className="empty-state py-4">
                  <p className="empty-state-title text-sm">{tr('ui.noSosHistory')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.useSosOnlyInGenuineEmergencies')}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {mySOS.map((s) => (
                    <div key={s.id} className="p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-rs-text">SOS #{s.id}</span>
                        <span className={`badge text-[10px] ${
                          s.status === 'active' ? 'badge-critical' :
                          s.status === 'responding' || s.status === 'acknowledged' ? 'badge-warning' :
                          s.status === 'resolved' ? 'badge-safe' : 'badge-neutral'
                        }`}>{tr(s.status)}</span>
                      </div>
                      {s.created_at && <p className="text-xs text-rs-text-3">{formatAbsoluteTime(s.created_at)}</p>}
                      {s.assigned_team_id && <p className="text-xs text-rs-text-2">{tr('ui.team2')}{s.assigned_team_id}</p>}
                      {s.failure_reason && <p className="text-xs text-rs-text-2">{tr(s.failure_reason)}</p>}
                      {s.message && <p className="text-xs text-rs-text-3 mt-1 truncate">{s.message}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
