import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { sendSOS, fetchMySOS, resolveSOS } from '../../services/sosService';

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
  { key: 'assigned',     label: 'Team Assigned',    desc: 'A rescue team is on the way.' },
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
  const navigate = useNavigate();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const setSosStatus = useAppStore((s) => s.setSosStatus);
  const setActiveSOS = useAppStore((s) => s.setActiveSOS);

  const [situation, setSituation] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | confirm | sending | active | error
  const [sosData, setSosData] = useState(null);
  const [error, setError] = useState(null);
  const [mySOS, setMySOS] = useState([]);
  const [sosLoading, setSosLoading] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [holdTimer, setHoldTimer] = useState(null);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated) { navigate('/login'); return; }
    setSosLoading(true);
    fetchMySOS()
      .then(setMySOS)
      .catch(() => setMySOS([]))
      .finally(() => setSosLoading(false));
  }, [isAuthenticated, isAuthLoading, navigate]);

  // Cleanup hold timer
  useEffect(() => () => { if (holdTimer) clearInterval(holdTimer); }, [holdTimer]);

  const startHold = () => {
    if (phase !== 'idle') return;
    setHolding(true);
    setHoldProgress(0);
    const start = Date.now();
    const duration = 2000;
    const t = setInterval(() => {
      const p = Math.min(100, ((Date.now() - start) / duration) * 100);
      setHoldProgress(p);
      if (p >= 100) {
        clearInterval(t);
        setHolding(false);
        setHoldProgress(0);
        setPhase('confirm');
      }
    }, 50);
    setHoldTimer(t);
  };

  const cancelHold = () => {
    if (holdTimer) { clearInterval(holdTimer); setHoldTimer(null); }
    setHolding(false);
    setHoldProgress(0);
  };

  const handleConfirm = async () => {
    setPhase('sending');
    setSosStatus('sending');
    setError(null);

    let lat = 26.1445, lng = 91.7362;
    if (navigator.geolocation) {
      try {
        const pos = await new Promise((res, rej) =>
          navigator.geolocation.getCurrentPosition(res, rej, { timeout: 8000 })
        );
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } catch { /* use defaults */ }
    }

    try {
      const result = await sendSOS({ lat, lng, message: situation || 'Emergency SOS triggered via Raksha AI' });
      setSosData(result);
      setActiveSOS(result);
      setSosStatus('active');
      setPhase('active');
      fetchMySOS().then(setMySOS).catch(() => {});
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || 'SOS submission failed. Please try again.';
      setError(typeof msg === 'object' ? msg.message || 'SOS submission failed.' : msg);
      setPhase('error');
      setSosStatus(null);
    }
  };

  const handleCancel = async () => {
    if (sosData?.id) {
      try { await resolveSOS(sosData.id); } catch { /* ignore */ }
    }
    setPhase('idle');
    setSosStatus(null);
    setActiveSOS(null);
    setSosData(null);
    setError(null);
    fetchMySOS().then(setMySOS).catch(() => {});
  };

  const existingActive = mySOS.find((s) => s.status === 'active' || s.status === 'responding' || s.status === 'acknowledged');
  const stepIndex = getStepIndex(sosData?.status || (phase === 'active' ? 'active' : null));

  return (
    <div className="page-container bg-rs-bg">
      {/* Emergency header */}
      <div className="bg-red-600 text-white px-4 py-2.5 flex items-center justify-center gap-3">
        <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
        <span className="text-sm font-semibold">Emergency SOS — Help is available 24/7 — Call 112 for immediate assistance</span>
      </div>

      <div className="page-inner-sm">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

          {/* Left — SOS Panel */}
          <div className="lg:col-span-3 space-y-4">
            <div>
              <h1 className="page-title">Emergency SOS</h1>
              <p className="page-subtitle">Press and hold the button below to send an emergency alert to rescue teams.</p>
            </div>

            {/* Existing active SOS warning */}
            {existingActive && phase === 'idle' && (
              <div className="alert-banner-warning">
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div className="flex-1">
                  <span className="font-semibold">You have an active SOS request.</span>
                  <span className="text-amber-400 ml-1">Please do not send a duplicate.</span>
                </div>
              </div>
            )}

            {/* Error state */}
            {phase === 'error' && error && (
              <div className="alert-banner-critical">
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                <div className="flex-1">
                  <p className="font-semibold">SOS Failed</p>
                  <p className="text-sm text-red-400 mt-0.5">{error}</p>
                </div>
                <button onClick={() => setPhase('idle')} className="btn btn-sm bg-red-600 text-white hover:bg-red-700">Retry</button>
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
                        onMouseLeave={cancelHold}
                        onTouchStart={startHold}
                        onTouchEnd={cancelHold}
                        disabled={phase === 'confirm'}
                        aria-label="Hold to send emergency SOS"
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
                          {holding ? 'HOLD...' : 'SOS'}
                        </span>
                      </button>
                    </div>
                    <p className="text-xs text-rs-text-3 text-center">
                      {holding ? `Hold for ${Math.ceil((100 - holdProgress) / 50)}s more…` : 'Press and hold for 2 seconds'}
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
                      <p className="font-semibold text-rs-text">Sending SOS…</p>
                      <p className="text-xs text-rs-text-3">Getting your location and contacting responders</p>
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
                      <p className="font-rajdhani font-bold text-lg text-red-600">SOS Signal Active</p>
                      <p className="text-xs text-rs-text-3">Rescue teams have been notified with your location</p>
                    </div>
                  </div>
                ) : null}

                {/* Confirm Dialog */}
                {phase === 'confirm' && (
                  <div className="w-full border border-red-800/50 bg-red-900/20 rounded-lg p-4 animate-fade-in">
                    <p className="font-semibold text-rs-text text-sm mb-1">Confirm Emergency SOS?</p>
                    <p className="text-xs text-rs-text-3 mb-4">Your GPS location will be shared with rescue teams. Only send if you are in a genuine emergency.</p>
                    <div className="flex gap-3">
                      <button onClick={handleConfirm} className="btn btn-danger flex-1">
                        Send SOS Now
                      </button>
                      <button onClick={() => setPhase('idle')} className="btn btn-secondary flex-1">
                        Cancel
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
                            <p className={`text-sm font-semibold ${i <= stepIndex ? 'text-rs-text' : 'text-rs-text-4'}`}>{step.label}</p>
                            {i === stepIndex && <p className="text-xs text-rs-text-3">{step.desc}</p>}
                          </div>
                        </div>
                      ))}
                    </div>

                      <button onClick={handleCancel}
                        className="btn w-full mt-4 bg-emerald-900/20 text-emerald-400 border border-emerald-800/50 hover:bg-emerald-800/30 text-sm">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      I am safe — Cancel SOS
                    </button>
                  </div>
                )}
              </div>

              {/* Situation input */}
              {(phase === 'idle' || phase === 'error') && (
                <div className="mt-5 pt-4 border-t border-rs-border">
                  <label className="label" htmlFor="situation">Describe your situation (optional)</label>
                  <textarea
                    id="situation"
                    value={situation}
                    onChange={(e) => setSituation(e.target.value)}
                    placeholder="e.g. Flood water entered our house. We are on second floor. 3 people including elderly person."
                    rows={3}
                    className="input resize-none text-sm"
                    maxLength={500}
                  />
                  <p className="text-xs text-rs-text-4 mt-1">{situation.length}/500 characters</p>
                </div>
              )}
            </div>

            {/* SMS Fallback */}
            <div className="card p-4 border-amber-800/50 bg-amber-900/20">
              <h3 className="text-xs font-bold uppercase tracking-wide text-amber-400 mb-2">Offline / No Internet?</h3>
              <p className="text-xs text-amber-400 mb-3">
                If you cannot send SOS online, you can share your coordinates via SMS or call 112 directly.
              </p>
              <a href="tel:112" className="btn btn-sm bg-amber-600 text-white hover:bg-amber-700 no-underline w-full">
                Call 112 — National Emergency
              </a>
            </div>
          </div>

          {/* Right — Emergency Contacts & Past SOS */}
          <div className="lg:col-span-2 space-y-4">
            <div className="card p-5">
              <h2 className="section-title">Emergency Helplines</h2>
              <div className="space-y-2">
                {EMERGENCY_CONTACTS.map((c) => (
                  <a key={c.number} href={`tel:${c.number}`}
                    className="flex items-center justify-between p-3 rounded-lg bg-rs-surface-2 hover:bg-rs-border/40 transition-colors no-underline group">
                    <span className="text-sm font-medium text-rs-text-2 group-hover:text-rs-text">{c.name}</span>
                    <span className="font-bold text-rs-blue font-mono text-sm">{c.number}</span>
                  </a>
                ))}
              </div>
            </div>

            {/* Past SOS */}
            <div className="card p-5">
              <h2 className="section-title">My SOS History</h2>
              {sosLoading ? (
                <div className="space-y-2">{[1,2].map(i => <div key={i} className="skeleton h-16 rounded-lg" />)}</div>
              ) : mySOS.length === 0 ? (
                <div className="empty-state py-4">
                  <p className="empty-state-title text-sm">No SOS history</p>
                  <p className="empty-state-desc text-xs">Use SOS only in genuine emergencies.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {mySOS.slice(0, 5).map((s) => (
                    <div key={s.id} className="p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-rs-text">SOS #{s.id?.slice(-6)}</span>
                        <span className={`badge text-[10px] ${
                          s.status === 'active' ? 'badge-critical' :
                          s.status === 'responding' || s.status === 'acknowledged' ? 'badge-warning' :
                          s.status === 'resolved' ? 'badge-safe' : 'badge-neutral'
                        }`}>{s.status}</span>
                      </div>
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
