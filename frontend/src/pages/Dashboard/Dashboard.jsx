import { useTranslation } from '../../hooks/useTranslation';
import { locate } from '../../utils/location';
import { useUpdates } from '../../hooks/useUpdates';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { t } from '../../utils/languageHelper';
import { fetchMySOS, isOpenSOS } from '../../services/sosService';
import { fetchNearbyShelters } from '../../services/shelterService';
import { fetchWeather, fetchFlood } from '../../services/weatherService';
import { fetchRiskScore } from '../../services/disasterService';
import EarthquakePanel from '../../components/EarthquakePanel/EarthquakePanel';
import RelativeTime from '../../components/RelativeTime/RelativeTime';
import { isValidLatLng } from '../../utils/latlng';
import { forecastLabel } from '../../utils/timestamp';

const WEATHER_REFRESH_MS = 12 * 60 * 1000;

const SOS_STATUS_CONFIG = {
  active:      { label: 'SOS Active',    cls: 'badge-critical', desc: 'Your SOS was recorded. Awaiting acknowledgement.' },
  responding:  { label: 'Responding',    cls: 'badge-warning',  desc: 'A rescue team has been assigned to your request.' },
  acknowledged:{ label: 'Acknowledged',  cls: 'badge-info',     desc: 'Your SOS has been seen by responders.' },
  resolved:    { label: 'Resolved',      cls: 'badge-safe',     desc: 'Your SOS has been marked as resolved.' },
  cancelled:   { label: 'Cancelled',     cls: 'badge-neutral',  desc: 'This SOS was cancelled.' },
};

export default function Dashboard() {
  const tr = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const userLocation = useAppStore((s) => s.userLocation);
  const setUserLocation = useAppStore((s) => s.setUserLocation);
  const language = useAppStore((s) => s.language);

  // Development-only preview: allow inspecting the dashboard without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const setJeevanScore = useAppStore((s) => s.setJeevanScore);
  const backendStatus = useAppStore((s) => s.backendStatus);

  const [mySOS, setMySOS] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [sosLoading, setSosLoading] = useState(false);
  const [locationError, setLocationError] = useState(null);
  const [hasValidLocation, setHasValidLocation] = useState(false);

  // ---- Weather state ----
  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState(null);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const weatherIntervalRef = useRef(null);    // auto-refresh timer
  const weatherSeqRef = useRef(0);            // supersede stale requests
  // ~12 minutes, within the required 10-15 minute refresh window.

  // ---- Risk score & flood state ----
  const [riskData, setRiskData] = useState(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState(null);
  const [flood, setFlood] = useState(null);
  const [floodLoading, setFloodLoading] = useState(false);
  const [floodError, setFloodError] = useState(null);
  const riskSeqRef = useRef(0);
  const floodSeqRef = useRef(0);

  // Load data function
  const dataSeq = useRef(0);
  const loadData = useCallback(async () => {
    const seq = ++dataSeq.current;
    setSosLoading(true);
    setLocationError(null);
    try {
      // Require explicit user location - no hardcoded defaults.
      // Use null checks so valid 0 latitude/longitude are not rejected.
      if (userLocation?.lat == null || userLocation?.lng == null) {
        setLocationError('Location not set. Enable GPS or set location manually for accurate shelter data.');
        setHasValidLocation(false);
        const mine = await fetchMySOS();
        if (seq !== dataSeq.current) return;
        setMySOS(mine);
        setShelters([]);
      } else {
        setHasValidLocation(true);
        const [sosData, shelterData] = await Promise.all([
          fetchMySOS(),
          fetchNearbyShelters(userLocation.lat, userLocation.lng)
        ]);
        if (seq !== dataSeq.current) return;
        setMySOS(sosData);
        setShelters(shelterData);
      }
    } catch {
      if (seq !== dataSeq.current) return;
      setMySOS([]);
      setShelters([]);
    } finally {
      if (seq === dataSeq.current) setSosLoading(false);
    }
  }, [userLocation]);

  // ---- Weather: fetch live data for the selected location ----
  const windDirection = useCallback((deg) => {
    if (deg == null) return '';
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
  }, []);

  const weatherIcon = useCallback((code) => {
    const map = {
      0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️', 45: '🌫️', 48: '🌫️',
      51: '🌧️', 53: '🌧️', 55: '🌧️', 56: '🌧️', 57: '🌧️',
      61: '🌧️', 63: '🌧️', 65: '🌧️', 66: '🌧️', 67: '🌧️',
      71: '🌨️', 73: '🌨️', 75: '🌨️', 77: '🌨️',
      80: '🌦️', 81: '🌦️', 82: '🌦️', 85: '🌨️', 86: '🌨️',
      95: '⛈️', 96: '⛈️', 99: '⛈️',
    };
    return map[code] || '☁️';
  }, []);

  const fetchWeatherData = useCallback(async () => {
    if (userLocation?.lat == null || userLocation?.lng == null) return;
    const seq = ++weatherSeqRef.current;
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const data = await fetchWeather(userLocation.lat, userLocation.lng);
      if (seq !== weatherSeqRef.current) return;
      setWeather(data);
      setWeatherError(null);
    } catch (err) {
      if (seq !== weatherSeqRef.current) return;
      setWeatherError(err?.response?.data?.detail || err.message || 'Unable to load weather data');
      setWeather(null);
    } finally {
      if (seq === weatherSeqRef.current) setWeatherLoading(false);
    }
  }, [userLocation]);

  const fetchRiskData = useCallback(async () => {
    if (userLocation?.lat == null || userLocation?.lng == null) return;
    const seq = ++riskSeqRef.current;
    setRiskLoading(true);
    setRiskError(null);
    try {
      const data = await fetchRiskScore(userLocation.lat, userLocation.lng);
      if (seq !== riskSeqRef.current) return;
      setRiskData(data);
      if (data.available && data.score != null) {
        setJeevanScore({
          score: data.score,
          level: data.level,
          location: data.location,
          updatedAt: data.generated_at,
        });
      } else {
        setJeevanScore(null);
      }
    } catch (err) {
      if (seq !== riskSeqRef.current) return;
      setRiskError(err?.response?.data?.detail || err.message || 'Unable to load risk score');
      setRiskData(null);
      setJeevanScore(null);
    } finally {
      if (seq === riskSeqRef.current) setRiskLoading(false);
    }
  }, [userLocation, setJeevanScore]);

  const fetchFloodData = useCallback(async () => {
    if (userLocation?.lat == null || userLocation?.lng == null) return;
    const seq = ++floodSeqRef.current;
    setFloodLoading(true);
    setFloodError(null);
    try {
      const data = await fetchFlood(userLocation.lat, userLocation.lng);
      if (seq !== floodSeqRef.current) return;
      setFlood(data);
    } catch (err) {
      if (seq !== floodSeqRef.current) return;
      setFloodError(err?.response?.data?.detail || err.message || 'Flood data unavailable');
      setFlood(null);
    } finally {
      if (seq === floodSeqRef.current) setFloodLoading(false);
    }
  }, [userLocation]);

  // Fetch weather, risk score and flood data when a valid location becomes available.
  useEffect(() => {
    if (userLocation?.lat == null || userLocation?.lng == null) {
      setWeather(null);
      setWeatherError(null);
      setWeatherLoading(false);
      setRiskData(null);
      setRiskError(null);
      setRiskLoading(false);
      setFlood(null);
      setFloodError(null);
      setFloodLoading(false);
      return;
    }
    fetchWeatherData();
    fetchRiskData();
    fetchFloodData();
  }, [userLocation, fetchWeatherData, fetchRiskData, fetchFloodData]);

  // Auto-refresh weather roughly every 12 minutes while the dashboard is active,
  // and refresh whenever the selected location changes.
  useEffect(() => {
    if (userLocation?.lat == null || userLocation?.lng == null) {
      if (weatherIntervalRef.current) {
        clearInterval(weatherIntervalRef.current);
        weatherIntervalRef.current = null;
      }
      return;
    }
    if (!weatherIntervalRef.current) {
      weatherIntervalRef.current = setInterval(fetchWeatherData, WEATHER_REFRESH_MS);
    }
    return () => {
      if (weatherIntervalRef.current) {
        clearInterval(weatherIntervalRef.current);
        weatherIntervalRef.current = null;
      }
    };
  }, [userLocation, fetchWeatherData]);

  const handleUseGPS = async () => {
    setWeatherLoading(true);
    try { setUserLocation(await locate()); setWeatherError(null); }
    catch (err) { setWeatherError(err.message); }
    finally { setWeatherLoading(false); }
  };

  const handleSetManualLocation = (e) => {
    e.preventDefault();
    if (manualLat === '' || manualLng === '') {
      setWeatherError('Enter both latitude and longitude.');
      return;
    }
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!isValidLatLng(lat, lng)) {
      setWeatherError('Enter valid coordinates (latitude -90 to 90, longitude -180 to 180).');
      return;
    }
    setUserLocation({ lat, lng, source: 'manual', confirmedAt: new Date().toISOString() });
    setWeatherError(null);
  };

  // Initial load
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) { navigate('/login'); return; }
    loadData();
  }, [isAuthenticated, isAuthLoading, navigate, isPreview, loadData]);

  useUpdates('sos_request shelter', loadData);
  useUpdates('alert', fetchRiskData);

  const activeSOS = mySOS.find(isOpenSOS);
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
            <h1 className="page-title">{tr(greeting())}, {user?.name?.split(' ')[0] || tr('ui.user')}</h1>
            <p className="page-subtitle">
              {criticalAlerts.length > 0
                ? `${criticalAlerts.length} ${tr('ui.criticalWeather')}`
                : tr('ui.noCriticalActiveAlerts')}
            </p>
          </div>
          <Link
            to="/sos"
            className="btn btn-danger no-underline flex-shrink-0 self-start sm:self-auto"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {tr('ui.emergencySos')}
          </Link>
        </div>

        {/* Backend offline notice */}
        {backendStatus === 'offline' && (
          <div className="alert-banner-info mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{tr('ui.backendUnreachableLiveWeatherAlertsAndRisk')}</span>
          </div>
        )}

        {/* Location warning */}
        {locationError && (
          <div className="alert-banner-warning mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{tr(locationError)}</span>
          </div>
        )}

        {/* Active SOS Banner */}
        {activeSOS && (
          <div className="alert-banner-critical mb-4">
            <span className="w-2.5 h-2.5 bg-red-600 rounded-full animate-pulse flex-shrink-0" />
            <div className="flex-1">
              <span className="font-semibold">{tr('ui.yourSosIsActive')}</span>
              <span className="ml-2 text-red-400">
                {tr(SOS_STATUS_CONFIG[activeSOS.status]?.desc)}
              </span>
            </div>
            <Link to="/sos" className="btn btn-sm bg-red-600 text-white hover:bg-red-700 no-underline">{tr('ui.view')}</Link>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main column */}
          <div className="lg:col-span-2 space-y-4">

            {/* Quick actions */}
            <div className="card p-5">
              <h2 className="section-title">{t('quickActions', language)}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { to: '/evacuate', label: 'evacuate', icon: 'M4 20V8h15m-5-5 5 5-5 5', color: 'text-blue-400 bg-blue-900/20 hover:bg-blue-800/30', border: 'border-blue-800/50' },
                  { to: '/sos', label: 'sos', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9', color: 'text-red-400 bg-red-900/20 hover:bg-red-800/30', border: 'border-red-800/50' },
                  { to: '/alerts', label: 'alerts', icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z', color: 'text-amber-400 bg-amber-900/20 hover:bg-amber-800/30', border: 'border-amber-800/50' },
                  { to: '/shelters', label: 'shelters', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6', color: 'text-blue-400 bg-blue-900/20 hover:bg-blue-800/30', border: 'border-blue-800/50' },
                  { to: '/family', label: 'family', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z', color: 'text-emerald-400 bg-emerald-900/20 hover:bg-emerald-800/30', border: 'border-emerald-800/50' },
                ].map((action) => (
                  <Link
                    key={action.to}
                    to={action.to}
                    className={`flex flex-col items-center gap-2 p-4 rounded-lg border ${action.border} ${action.color} transition-colors no-underline`}
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d={action.icon} />
                    </svg>
                    <span className="text-xs text-center break-words max-w-full font-semibold">{t(action.label, language)}</span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Active Alerts */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="section-title mb-0">{t('activeAlerts', language)}</h2>
                <Link to="/alerts" className="text-xs font-semibold text-rs-blue hover:text-rs-blue-dark no-underline">{tr('ui.viewAll')}</Link>
              </div>
              {activeAlerts.length === 0 ? (
                <div className="empty-state py-6">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="empty-state-title">{tr('ui.noActiveAlerts')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.yourAreaAppearsClearStayPrepared')}</p>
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
                          }`}>{tr(alert.severity)}</span>
                        </div>
                        <p className="text-xs text-rs-text-3 mt-0.5">{alert.location}</p>
                      </div>
                      <span className="text-xs text-rs-text-4 flex-shrink-0">
                        <RelativeTime timestamp={alert.onsetTime} />
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* My SOS History */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="section-title mb-0">{t('mySosRequests', language)}</h2>
                <Link to="/sos" className="text-xs font-semibold text-rs-blue hover:text-rs-blue-dark no-underline">{tr('ui.newSos')}</Link>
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
                  <p className="empty-state-title">{tr('ui.noSosRequests')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.useSosOnlyInAGenuineEmergency')}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {mySOS.slice(0, 3).map((sos) => (
                    <div key={sos.id} className="flex items-center gap-3 p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm text-rs-text">SOS #{sos.id?.slice(-6) || 'N/A'}</span>
                          <span className={`badge ${SOS_STATUS_CONFIG[sos.status]?.cls || 'badge-neutral'}`}>
                            {tr(SOS_STATUS_CONFIG[sos.status]?.label || sos.status)}
                          </span>
                        </div>
                        <p className="text-xs text-rs-text-3 mt-0.5 truncate">{sos.message || tr('ui.emergencySos')}</p>
                      </div>
                      <span className="text-xs text-rs-text-4 flex-shrink-0">
                        <RelativeTime timestamp={sos.created_at} />
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-4">

            {/* Live Risk Score (Jeevan) */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-2">
                <h2 className="section-title mb-0">{t('jeevanRiskScore', language)}</h2>
                {riskData?.available && (
                  <span className="badge bg-blue-900/30 text-blue-400 text-xs">{tr('ui.liveRuleBased')}</span>
                )}
              </div>
              {userLocation?.lat == null || userLocation?.lng == null ? (
                <p className="text-xs text-rs-text-3">{tr('ui.setYourLocationToCalculateALive')}</p>
              ) : riskLoading ? (
                <div className="text-center py-4">
                  <div className="skeleton h-20 w-20 rounded-full mx-auto mb-2" />
                  <div className="skeleton h-3 w-24 rounded mx-auto" />
                </div>
              ) : riskError ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-rs-text">{tr('ui.riskScoreUnavailable')}</p>
                  <p className="text-[11px] text-rs-text-3">{tr(riskError)}</p>
                  <button onClick={fetchRiskData} className="text-xs text-rs-blue no-underline font-medium">{tr('ui.retry')}</button>
                </div>
              ) : riskData?.available && riskData.score != null ? (
                <>
                  <div className="text-center py-2">
                    <div className="relative inline-flex items-center justify-center">
                      <svg className="w-20 h-20 -rotate-90" viewBox="0 0 36 36">
                        <circle cx="18" cy="18" r="15.9" fill="none" stroke="#E2E6ED" strokeWidth="3" />
                        <circle cx="18" cy="18" r="15.9" fill="none"
                          stroke={riskData.score <= 20 ? '#16A34A' : riskData.score <= 40 ? '#D97706' : riskData.score <= 60 ? '#F97316' : '#DC2626'}
                          strokeWidth="3"
                          strokeDasharray={`${riskData.score} 100`}
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="absolute font-rajdhani font-bold text-xl text-rs-text">
                        {riskData.score}
                      </span>
                    </div>
                    <p className="font-semibold text-sm text-rs-text mt-2">{tr(riskData.level)} {tr('ui.risk')}</p>
                    <p className="text-xs text-rs-text-3 mt-1">{riskData.location}</p>
                    <p className="text-[10px] text-rs-text-4 mt-0.5">{tr('ui.n0100ScaleHigherMoreRisk')}</p>
                  </div>
                  <p className="text-xs text-rs-text-2 mt-2">{tr(riskData.recommendation)}</p>
                  {Array.isArray(riskData.factors) && riskData.factors.filter((f) => f.points > 0).length > 0 && (
                    <div className="mt-3 pt-3 border-t border-rs-border space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-rs-text-4">{tr('ui.contributingFactors')}</p>
                      {riskData.factors.filter((f) => f.points > 0).map((f) => (
                        <div key={f.key} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-rs-text-3 truncate">
                            {tr(f.label)}
                            {f.value != null ? `: ${f.value}${f.unit ? ' ' + f.unit : ''}` : ''}
                          </span>
                          <span className="text-rs-text-2 font-medium flex-shrink-0">+{f.points}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {Array.isArray(riskData.missing_inputs) && riskData.missing_inputs.length > 0 && (
                    <p className="text-[10px] text-amber-500 mt-2">
                      {tr('ui.unavailableInputs')} {riskData.missing_inputs.map(tr).join(', ')}
                    </p>
                  )}
                  <p className="text-[10px] text-rs-text-4 mt-2">
                    {tr('ui.sources')} {(riskData.sources || []).join(', ') || 'none'} ·{' '}
                    {riskData.generated_at ? (
                      <RelativeTime timestamp={riskData.generated_at} />
                    ) : ''}
                  </p>
                </>
              ) : (
                <p className="text-xs text-rs-text-3">
                  {tr(riskData?.recommendation || 'Live inputs are unavailable; no risk score can be calculated right now.')}
                </p>
              )}
            </div>

            {/* River Flood */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="section-title mb-0">{t('riverFlood', language)}</h2>
                {flood && (
                  <span className={`badge text-xs ${flood.stale ? 'bg-amber-900/30 text-amber-400' : 'bg-blue-900/30 text-blue-400'}`}>
                    {flood.stale ? tr('ui.cachedStale') : 'Open-Meteo Flood'}
                  </span>
                )}
              </div>
              {userLocation?.lat == null || userLocation?.lng == null ? (
                <p className="text-xs text-rs-text-3">{tr('ui.setYourLocationToSeeRiverDischarge')}</p>
              ) : floodLoading ? (
                <div className="space-y-2">
                  <div className="skeleton h-8 rounded-lg" />
                  <div className="skeleton h-4 w-2/3 rounded" />
                </div>
              ) : floodError ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-rs-text">{tr('ui.floodDataUnavailable')}</p>
                  <p className="text-[11px] text-rs-text-3">{tr(floodError)}</p>
                  <button onClick={fetchFloodData} className="text-xs text-rs-blue no-underline font-medium">{tr('ui.retry')}</button>
                </div>
              ) : flood ? (
                <>
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-2xl font-bold text-rs-text">
                        {flood.current_discharge ?? '--'}
                        <span className="text-xs font-normal text-rs-text-3 ml-1">m³/s</span>
                      </p>
                      <p className="text-[11px] text-rs-text-3 mt-0.5">
                        {tr('ui.trend')} <span className="font-medium capitalize">{tr(flood.trend || 'unknown')}</span>
                        {flood.max_discharge != null ? ` ${tr('ui.forecastMax')} ${flood.max_discharge} m³/s` : ''}
                      </p>
                    </div>
                  </div>
                  {Array.isArray(flood.forecast) && flood.forecast.length > 0 && (
                    <div className="mt-3 space-y-1">
                      {flood.forecast.slice(0, 4).map((day) => (
                        <div key={day.date} className="flex justify-between text-[11px]">
                          <span className="text-rs-text-3">{day.date}</span>
                          <span className="text-rs-text-2">{day.discharge == null ? '--' : day.discharge} m³/s</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-rs-text-4 mt-2">
                    {flood.provider || 'Open-Meteo Flood'} ·{' '}
                    {flood.fetch_time ? (
                      <RelativeTime timestamp={flood.fetch_time} />
                    ) : ''}
                  </p>
                  <p className="text-[10px] text-rs-text-4 mt-1">
                    {tr('ui.modelBasedRiverDischargeEstimateNotAn')}
                  </p>
                </>
              ) : (
                <p className="text-xs text-rs-text-3">{tr('ui.noFloodForecastDataAvailableForThis')}</p>
              )}
            </div>
          {/* Weather */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="section-title mb-0">{t('weatherCard', language)}</h2>
              {weather && (
                <span className={`badge text-xs ${
                  weather.source === 'open-meteo' ? 'bg-emerald-900/30 text-emerald-400' :
                  'bg-amber-900/30 text-amber-400'
                }`}>
                  Open-Meteo {weather.cached ? tr('ui.cached') : '· ' + tr('ui.live')}
                </span>
              )}
            </div>

            {userLocation?.lat == null || userLocation?.lng == null ? (
              <div className="space-y-3">
                <p className="text-xs text-rs-text-3">{tr('ui.setYourLocationToSeeLiveWeather')}</p>
                <button
                  onClick={handleUseGPS}
                  disabled={weatherLoading}
                  className="w-full btn btn-secondary no-underline text-xs"
                >
                  {weatherLoading ? tr('ui.locating') : tr('ui.useGpsLocation')}
                </button>
                <form onSubmit={handleSetManualLocation} className="flex gap-2">
                  <input
                    type="text"
                    value={manualLat}
                    onChange={(e) => setManualLat(e.target.value)}
                    placeholder={tr('ui.latitude')}
                    className="input text-xs flex-1"
                  />
                  <input
                    type="text"
                    value={manualLng}
                    onChange={(e) => setManualLng(e.target.value)}
                    placeholder={tr('ui.longitude')}
                    className="input text-xs flex-1"
                  />
                  <button type="submit" className="btn btn-sm btn-secondary no-underline text-xs">{tr('ui.set')}</button>
                </form>
                <p className="text-[10px] text-rs-text-4">
                  {tr('ui.gpsManuallySetOrPreviouslyConfirmedLocation')}
                </p>
              </div>
            ) : weatherError ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-rs-text-3">
                  <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse flex-shrink-0" />
                  <span>{tr('ui.weatherUnavailable')}</span>
                </div>
                <p className="text-[11px] text-rs-text-3">{tr(weatherError)}</p>
                <button
                  onClick={fetchWeatherData}
                  className="text-xs text-rs-blue no-underline font-medium"
                >
                  {tr('ui.retry')}
                </button>
              </div>
            ) : weatherLoading ? (
              <div className="text-center py-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="skeleton h-10 w-24 rounded-lg mx-auto mb-2" />
                ))}
              </div>
            ) : weather ? (
              <>
                <div className="flex items-start gap-3 mb-3">
                  <span className="text-3xl flex-shrink-0">{weather.weather_icon || weatherIcon(weather.weather_code)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-rs-text capitalize">
                      {tr(weather.description || 'Conditions unavailable')}
                    </p>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="text-2xl font-bold text-rs-text">
                        {weather.temperature == null ? '--' : weather.temperature}°C
                      </span>
                      {weather.apparent_temperature != null && (
                        <span className="text-xs text-rs-text-3">
                          {tr('ui.feelsLike')} {weather.apparent_temperature}°C
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex justify-between gap-4 mb-3">
                  <div className="text-center flex-1">
                    <p className="text-[10px] text-rs-text-4">{tr('ui.humidity')}</p>
                    <p className="text-xs font-semibold text-rs-text">
                      {weather.relative_humidity == null ? '--' : weather.relative_humidity}%
                    </p>
                  </div>
                  <div className="text-center flex-1">
                    <p className="text-[10px] text-rs-text-4">{tr('ui.rainfall')}</p>
                    <p className="text-xs font-semibold text-rs-text">
                      {weather.rain == null ? '--' : weather.rain} mm
                    </p>
                  </div>
                  <div className="text-center flex-1">
                    <p className="text-[10px] text-rs-text-4">{tr('ui.wind')}</p>
                    <p className="text-xs font-semibold text-rs-text">
                      {weather.wind_speed == null ? '--' : weather.wind_speed} km/h
                      {weather.wind_direction != null ? `(${windDirection(weather.wind_direction)})` : ''}
                    </p>
                  </div>
                </div>
                <div className="mb-2">
                  <p className="text-[10px] text-rs-text-4 mb-1">{tr('core.location')}</p>
                  <p className="text-xs text-rs-text-3 truncate">
                    {userLocation.source === 'gps' ? tr('ui.gpsLive') :
                      userLocation.source === 'manual' ? tr('ui.manuallySet') : tr('ui.previouslyConfirmed2')}
                    · {weather.location_name}
                  </p>
                  <button
                    onClick={() => {
                      setUserLocation(null);
                      setWeather(null);
                      setWeatherError(null);
                      setManualLat('');
                      setManualLng('');
                    }}
                    className="text-[10px] text-rs-blue no-underline font-medium mt-1 inline-block"
                  >
                    {tr('ui.changeLocation')}
                  </button>
                </div>
                <div className="mb-3">
                  <p className="text-[10px] text-rs-text-4 mb-1">{tr('ui.sourceLastUpdated')}</p>
                  <p className="text-xs text-rs-text-3">
                    Open-Meteo {weather.cached ? tr('ui.cached') : tr('ui.live')}{' · '}
                    {weather.fetch_time ? (
                      <RelativeTime timestamp={weather.fetch_time} />
                    ) : 'just now'}
                  </p>
                </div>
                <div className="mb-3">
                  <h3 className="text-xs font-bold text-rs-text-2 mb-2">{tr('ui.hourlyForecastNext24h')}</h3>
                  <div className="flex overflow-x-auto scroll-smooth gap-3 no-scrollbar pb-1">
                    {(weather.hourly || []).slice(0, 12).map((h) => (
                      <div
                        key={h.time}
                        className="flex flex-col items-center gap-1 min-w-[60px] shrink-0"
                      >
                        <p className="text-[10px] text-rs-text-3">
                          {forecastLabel(h.time, { hour: '2-digit' }, language)}
                        </p>
                        <span className="text-xs">{weatherIcon(h.weather_code)}</span>
                        <p className="text-[10px] text-rs-text-4">
                          {h.temperature == null ? '--' : h.temperature}°C
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-rs-text-2 mb-2">{tr('ui.dailyForecastNext7Days')}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                    {(weather.daily || []).map((d) => (
                      <div
                        key={d.date}
                        className="flex flex-col items-center gap-1 text-xs shrink-0"
                      >
                        <span className="text-[10px] text-rs-text-3 leading-none">
                          {forecastLabel(d.date, { weekday: 'short' }, language)}
                        </span>
                        <span className="text-[10px] text-rs-text-3 leading-none">
                          {forecastLabel(d.date, { month: 'short', day: 'numeric' }, language)}
                        </span>
                        <span className="text-xs flex-shrink-0">{weatherIcon(d.weather_code)}</span>
                        <span className="text-[10px] text-rs-text leading-none">
                          {d.temperature_max == null ? '--' : d.temperature_max}°/
                          {d.temperature_min == null ? '--' : d.temperature_min}°
                        </span>
                        {d.precipitation_sum != null && (
                          <span className="text-[10px] text-rs-text-3 leading-none">
                            {d.precipitation_sum} mm
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-rs-text-3">{tr('ui.noWeatherDataAvailable')}</p>
            )}
          </div>

            {/* Recent Earthquakes (USGS) */}
            <EarthquakePanel
              lat={userLocation?.lat ?? null}
              lng={userLocation?.lng ?? null}
            />

            {/* Nearby Shelters */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="section-title mb-0">{t('nearbyShelters', language)}</h2>
                <Link to="/shelters" className="text-xs font-semibold text-rs-blue no-underline hover:text-rs-blue-dark">{tr('ui.viewMap')}</Link>
              </div>
              {!hasValidLocation ? (
                <div className="text-center py-4">
                  <p className="text-xs text-rs-text-3">{tr('ui.setYourLocationToSeeNearbyShelters')}</p>
                  <Link to="/shelters" className="text-xs text-rs-blue no-underline font-medium mt-1 inline-block">{tr('ui.setLocation')}</Link>
                </div>
              ) : shelters.length === 0 ? (
                <div className="text-center py-4">
                  <p className="text-xs text-rs-text-3">{tr('ui.noShelterDataAvailable')}</p>
                  <Link to="/shelters" className="text-xs text-rs-blue no-underline font-medium mt-1 inline-block">{tr('ui.searchShelters')}</Link>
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
                        <p className="text-[11px] text-rs-text-3">{shelter.distance_km != null ? `${shelter.distance_km} ${tr('ui.kmAway')}` : (shelter.distance || tr('ui.distanceUnavailable'))}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Emergency Contacts */}
            <div className="card p-5">
              <h2 className="section-title">{t('emergencyContacts', language)}</h2>
              <div className="space-y-2">
                {[
                  { name: 'National Emergency', num: '112', color: 'text-red-600' },
                  { name: 'NDMA Helpline', num: '1078', color: 'text-blue-600' },
                  { name: 'Ambulance', num: '108', color: 'text-green-600' },
                  { name: 'Fire & Rescue', num: '101', color: 'text-orange-600' },
                ].map((c) => (
                  <a key={c.num} href={`tel:${c.num}`}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-rs-surface-2 hover:bg-rs-border/30 transition-colors no-underline group">
                    <span className="text-xs font-medium text-rs-text-2 group-hover:text-rs-text">{tr(c.name)}</span>
                    <span className={`font-bold text-sm ${c.color} font-mono`}>{c.num}</span>
                  </a>
                ))}
              </div>
            </div>

            {/* VANI AI */}
            <div className="card p-5 border-rs-blue/30 bg-rs-blue-light">
              <h2 className="text-xs font-bold uppercase tracking-widest text-rs-blue mb-3">{t('vaniAssistant', language)}</h2>
              <p className="text-xs text-rs-text-3 mb-3">{tr('ui.askAboutShelterLocationsEvacuationGuidanceOr')}</p>
              <Link to="/vani" className="btn btn-primary w-full no-underline text-sm">{tr('ui.talkToVani')}</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
