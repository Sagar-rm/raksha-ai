import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { fetchMySOS } from '../../services/sosService';
import { fetchNearbyShelters } from '../../services/shelterService';

const getTimeAgo = (iso) => {
  if (!iso) return '';
  const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (diff < 1) return 'just now';
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
};

const SOS_STATUS_CONFIG = {
  active:      { label: 'SOS Active',    cls: 'badge-critical', desc: 'Your SOS is live. Responders have been notified.' },
  responding:  { label: 'Responding',    cls: 'badge-warning',  desc: 'A rescue team has been assigned to your request.' },
  acknowledged:{ label: 'Acknowledged',  cls: 'badge-info',     desc: 'Your SOS has been seen by responders.' },
  resolved:    { label: 'Resolved',      cls: 'badge-safe',     desc: 'Your SOS has been marked as resolved.' },
  cancelled:   { label: 'Cancelled',     cls: 'badge-neutral',  desc: 'This SOS was cancelled.' },
};

export default function Dashboard() {
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const userLocation = useAppStore((s) => s.userLocation);

  // Development-only preview: allow inspecting the dashboard without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const jeevanScore = useAppStore((s) => s.jeevanScore);
  const backendStatus = useAppStore((s) => s.backendStatus);

  const [mySOS, setMySOS] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [sosLoading, setSosLoading] = useState(false);
  const [locationError, setLocationError] = useState(null);

  // Load data function
  const loadData = useCallback(async () => {
    setSosLoading(true);
    setLocationError(null);
    try {
      // Use actual user location or fallback to default with warning
      const lat = userLocation?.lat ?? 26.1445;
      const lng = userLocation?.lng ?? 91.7362;
      if (!userLocation?.lat || !userLocation?.lng) {
        setLocationError('Using default location. Enable location access for accurate shelter data.');
      }
      const [sosData, shelterData] = await Promise.all([
        fetchMySOS(),
        fetchNearbyShelters(lat, lng)
      ]);
      setMySOS(sosData);
      setShelters(shelterData);
    } catch {
      setMySOS([]);
      setShelters([]);
    } finally {
      setSosLoading(false);
    }
  }, [userLocation]);

  // Initial load
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) { navigate('/login'); return; }
    loadData();
  }, [isAuthenticated, isAuthLoading, navigate, isPreview, loadData]);

  // Real-time polling for live citizen dashboard updates (every 20 seconds)
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) return;
    const interval = setInterval(loadData, 20000);
    return () => clearInterval(interval);
  }, [isAuthenticated, isAuthLoading, loadData, isPreview]);

  const activeSOS = mySOS.find((s) => s.status === 'active' || s.status === 'responding' || s.status === 'acknowledged');
  const criticalAlerts = activeAlerts.filter((a) => a.severity === 'critical');

  if (isAuthLoading) return null;

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="page-title">{greeting()}, {user?.name?.split(' ')[0] || 'User'}</h1>
            <p className="page-subtitle">
              {criticalAlerts.length > 0
                ? `${criticalAlerts.length} critical alert${criticalAlerts.length > 1 ? 's' : ''} in your area`
                : 'No critical alerts in your area'}
            </p>
          </div>
          <Link
            to="/sos"
            className="btn btn-danger no-underline flex-shrink-0 self-start sm:self-auto"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            Emergency SOS
          </Link>
        </div>

        {/* Backend demo notice */}
        {backendStatus === 'offline' && (
          <div className="alert-banner-info mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>Showing sample data. Connect to backend for live information.</span>
          </div>
        )}

        {/* Location warning */}
        {locationError && (
          <div className="alert-banner-warning mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{locationError}</span>
          </div>
        )}

        {/* Active SOS Banner */}
        {activeSOS && (
          <div className="alert-banner-critical mb-4">
            <span className="w-2.5 h-2.5 bg-red-600 rounded-full animate-pulse flex-shrink-0" />
            <div className="flex-1">
              <span className="font-semibold">Your SOS is active</span>
              <span className="ml-2 text-red-400">
                {SOS_STATUS_CONFIG[activeSOS.status]?.desc}
              </span>
            </div>
            <Link to="/sos" className="btn btn-sm bg-red-600 text-white hover:bg-red-700 no-underline">View</Link>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main column */}
          <div className="lg:col-span-2 space-y-4">

            {/* Quick actions */}
            <div className="card p-5">
              <h2 className="section-title">Quick Actions</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { to: '/sos', label: 'SOS', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9', color: 'text-red-400 bg-red-900/20 hover:bg-red-800/30', border: 'border-red-800/50' },
                  { to: '/alerts', label: 'Alerts', icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z', color: 'text-amber-400 bg-amber-900/20 hover:bg-amber-800/30', border: 'border-amber-800/50' },
                  { to: '/shelters', label: 'Shelters', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6', color: 'text-blue-400 bg-blue-900/20 hover:bg-blue-800/30', border: 'border-blue-800/50' },
                  { to: '/family', label: 'Family', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z', color: 'text-emerald-400 bg-emerald-900/20 hover:bg-emerald-800/30', border: 'border-emerald-800/50' },
                ].map((action) => (
                  <Link
                    key={action.to}
                    to={action.to}
                    className={`flex flex-col items-center gap-2 p-4 rounded-lg border ${action.border} ${action.color} transition-colors no-underline`}
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d={action.icon} />
                    </svg>
                    <span className="text-xs font-semibold">{action.label}</span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Active Alerts */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="section-title mb-0">Active Alerts</h2>
                <Link to="/alerts" className="text-xs font-semibold text-rs-blue hover:text-rs-blue-dark no-underline">View all</Link>
              </div>
              {activeAlerts.length === 0 ? (
                <div className="empty-state py-6">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No active alerts</p>
                  <p className="empty-state-desc text-xs">Your area appears clear. Stay prepared.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {activeAlerts.slice(0, 4).map((alert) => (
                    <div key={alert.id} className="flex items-start gap-3 p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                      <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                        alert.severity === 'critical' ? 'bg-red-600 animate-pulse' :
                        alert.severity === 'high' ? 'bg-amber-500' : 'bg-orange-400'
                      }`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-rs-text">{alert.name}</span>
                          <span className={`badge ${
                            alert.severity === 'critical' ? 'badge-critical' :
                            alert.severity === 'high' ? 'badge-high' : 'badge-moderate'
                          }`}>{alert.severity}</span>
                        </div>
                        <p className="text-xs text-rs-text-3 mt-0.5">{alert.location}</p>
                      </div>
                      <span className="text-xs text-rs-text-4 flex-shrink-0">{getTimeAgo(alert.onsetTime)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* My SOS History */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="section-title mb-0">My SOS Requests</h2>
                <Link to="/sos" className="text-xs font-semibold text-rs-blue hover:text-rs-blue-dark no-underline">New SOS</Link>
              </div>
              {sosLoading ? (
                <div className="space-y-2">
                  {[1, 2].map((i) => <div key={i} className="skeleton h-16 rounded-lg" />)}
                </div>
              ) : mySOS.length === 0 ? (
                <div className="empty-state py-6">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No SOS requests</p>
                  <p className="empty-state-desc text-xs">Use SOS only in a genuine emergency.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {mySOS.slice(0, 3).map((sos) => (
                    <div key={sos.id} className="flex items-center gap-3 p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm text-rs-text">SOS #{sos.id?.slice(-6) || 'N/A'}</span>
                          <span className={`badge ${SOS_STATUS_CONFIG[sos.status]?.cls || 'badge-neutral'}`}>
                            {SOS_STATUS_CONFIG[sos.status]?.label || sos.status}
                          </span>
                        </div>
                        <p className="text-xs text-rs-text-3 mt-0.5 truncate">{sos.message || 'Emergency SOS'}</p>
                      </div>
                      <span className="text-xs text-rs-text-4 flex-shrink-0">{getTimeAgo(sos.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-4">

            {/* Safety Score */}
            {jeevanScore && (
              <div className="card p-5">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="section-title mb-0">Safety Score</h2>
                  <span className="badge bg-amber-900/30 text-amber-400 text-xs">Demo Data</span>
                </div>
                <div className="text-center py-2">
                  <div className="relative inline-flex items-center justify-center">
                    <svg className="w-20 h-20 -rotate-90" viewBox="0 0 36 36">
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#E2E6ED" strokeWidth="3" />
                      <circle cx="18" cy="18" r="15.9" fill="none"
                        stroke={jeevanScore.score >= 70 ? '#16A34A' : jeevanScore.score >= 40 ? '#D97706' : '#DC2626'}
                        strokeWidth="3"
                        strokeDasharray={`${jeevanScore.score} 100`}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="absolute font-rajdhani font-bold text-xl text-rs-text">
                      {jeevanScore.score}
                    </span>
                  </div>
                  <p className="font-semibold text-sm text-rs-text mt-2">
                    {jeevanScore.score >= 70 ? 'Good Preparedness' : jeevanScore.score >= 40 ? 'Moderate Risk' : 'High Risk'}
                  </p>
                  <p className="text-xs text-rs-text-3 mt-1">{jeevanScore.location}</p>
                </div>
                <p className="text-[10px] text-rs-text-4 mt-2 text-center">Score is simulated. Connect live weather/risk models for real assessment.</p>
              </div>
            )}

            {/* Nearby Shelters */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="section-title mb-0">Nearby Shelters</h2>
                <Link to="/shelters" className="text-xs font-semibold text-rs-blue no-underline hover:text-rs-blue-dark">View map</Link>
              </div>
              {shelters.length === 0 ? (
                <div className="text-center py-4">
                  <p className="text-xs text-rs-text-3">No shelter data available</p>
                  <Link to="/shelters" className="text-xs text-rs-blue no-underline font-medium mt-1 inline-block">Search shelters →</Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {shelters.slice(0, 3).map((shelter, i) => (
                    <div key={shelter.id || i} className="flex items-center gap-3 p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                      <div className="w-8 h-8 rounded-lg bg-blue-900/20 text-rs-blue flex items-center justify-center flex-shrink-0">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                        </svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-xs text-rs-text truncate">{shelter.name}</p>
                        <p className="text-[11px] text-rs-text-3">{shelter.distance || 'Distance unavailable'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Emergency Contacts */}
            <div className="card p-5">
              <h2 className="section-title">Emergency Contacts</h2>
              <div className="space-y-2">
                {[
                  { name: 'National Emergency', num: '112', color: 'text-red-600' },
                  { name: 'NDMA Helpline', num: '1078', color: 'text-blue-600' },
                  { name: 'Ambulance', num: '108', color: 'text-green-600' },
                  { name: 'Fire & Rescue', num: '101', color: 'text-orange-600' },
                ].map((c) => (
                  <a key={c.num} href={`tel:${c.num}`}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-rs-surface-2 hover:bg-rs-border/30 transition-colors no-underline group">
                    <span className="text-xs font-medium text-rs-text-2 group-hover:text-rs-text">{c.name}</span>
                    <span className={`font-bold text-sm ${c.color} font-mono`}>{c.num}</span>
                  </a>
                ))}
              </div>
            </div>

            {/* VANI AI */}
            <div className="card p-5 border-rs-blue/30 bg-rs-blue-light">
              <h2 className="text-xs font-bold uppercase tracking-widest text-rs-blue mb-3">VANI AI Assistant</h2>
              <p className="text-xs text-rs-text-3 mb-3">Ask anything in 14 Indian languages — shelter locations, evacuation guidance, risk information.</p>
              <Link to="/vani" className="btn btn-primary w-full no-underline text-sm">Talk to VANI</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
