import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import authService from '../../services/authService';
import { fetchPreferences, updatePreferences } from '../../services/notificationService';

const PREF_ITEMS = [
  { key: 'sos_alerts', label: 'SOS & Emergency Updates', desc: 'Status updates when your SOS is acknowledged or assigned.' },
  { key: 'disaster_alerts', label: 'Disaster Alerts', desc: 'Regional flood, cyclone, earthquake, and severe weather warnings.' },
  { key: 'family_checkins', label: 'Family Safety Check-ins', desc: 'Notifications when family group members update their safety status.' },
  { key: 'push_enabled', label: 'Push Notifications', desc: 'In-app and browser push notifications when available.' },
  { key: 'sms_enabled', label: 'SMS Alerts', desc: 'Fallback text alerts when mobile data is limited.' },
  { key: 'email_enabled', label: 'Email Notifications', desc: 'Summary and account notifications sent to your email.' },
];

export default function Profile() {
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const logout = useAppStore((s) => s.logout);
  const backendStatus = useAppStore((s) => s.backendStatus);

  // Development-only preview: allow inspecting the profile without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  const [prefs, setPrefs] = useState(null);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingKey, setSavingKey] = useState(null);
  const [prefsError, setPrefsError] = useState(null);
  const [saveNotice, setSaveNotice] = useState(null);
  const [geoStatus, setGeoStatus] = useState('unknown');

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) {
      navigate('/login');
      return;
    }

    let mounted = true;
    const load = async () => {
      setLoadingPrefs(true);
      setPrefsError(null);
      try {
        const data = await fetchPreferences();
        if (mounted) setPrefs(data);
      } catch (err) {
        if (mounted) {
          setPrefsError(
            err.response?.data?.detail ||
              'Could not load notification preferences from the server.'
          );
        }
      } finally {
        if (mounted) setLoadingPrefs(false);
      }
    };
    load();

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (mounted) setGeoStatus(res.state);
        })
        .catch(() => {});
    }

    return () => {
      mounted = false;
    };
  }, [isAuthenticated, isAuthLoading, navigate, isPreview]);

  const handleToggle = async (key) => {
    if (!prefs || savingKey) return;
    const nextValue = !prefs[key];
    setSavingKey(key);
    setPrefsError(null);
    setSaveNotice(null);

    try {
      const updated = await updatePreferences({ [key]: nextValue });
      setPrefs(updated);
      setSaveNotice('Preferences updated.');
      setTimeout(() => setSaveNotice(null), 2500);
    } catch (err) {
      setPrefsError(
        err.response?.data?.detail ||
          'Failed to save preference. Please check your connection and try again.'
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleLogout = () => {
    authService.logout();
    logout();
    navigate('/login');
  };

  if (isAuthLoading || !isAuthenticated) {
    return (
      <div className="page-container bg-rs-bg">
        <div className="page-inner max-w-3xl space-y-4">
          <div className="skeleton h-28 w-full" />
          <div className="skeleton h-64 w-full" />
        </div>
      </div>
    );
  }

  const role = user?.role || 'citizen';

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner max-w-3xl space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="page-title">Profile & Settings</h1>
            <p className="page-subtitle">Manage your account details, alert channels, and privacy preferences</p>
          </div>
          <Link to="/dashboard" className="btn btn-secondary btn-sm no-underline self-start sm:self-auto">
            Back to Dashboard
          </Link>
        </div>

        {/* Account Details */}
        <div className="card p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-rs-border">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-rs-blue text-white text-xl font-bold flex items-center justify-center uppercase flex-shrink-0">
                {user?.name?.[0] || 'U'}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-rajdhani font-bold text-xl text-rs-text">{user?.name || 'User'}</h2>
                  <span className={`badge capitalize ${
                    role === 'admin' ? 'badge-info' :
                    role === 'responder' ? 'badge-high' :
                    'badge-safe'
                  }`}>
                    {role}
                  </span>
                </div>
                <p className="text-sm text-rs-text-3">{user?.email || 'No email on file'}</p>
              </div>
            </div>
            <button onClick={handleLogout} className="btn btn-ghost btn-sm text-red-500 hover:bg-red-900/20 self-start sm:self-auto">
              Sign out
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 text-sm">
            <div>
              <p className="text-xs text-rs-text-3 mb-0.5">Account ID</p>
              <p className="font-mono text-rs-text">{user?.id ? `#${user.id}` : '—'}</p>
            </div>
            <div>
              <p className="text-xs text-rs-text-3 mb-0.5">Phone</p>
              <p className="text-rs-text">{user?.phone || 'Not provided'}</p>
            </div>
            <div>
              <p className="text-xs text-rs-text-3 mb-0.5">Connection Status</p>
              <p className="text-rs-text capitalize">{backendStatus === 'online' ? 'Connected (Live)' : 'Demo / Offline'}</p>
            </div>
          </div>
        </div>

        {/* Notification Preferences */}
        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="section-title mb-0">Notification Preferences</h2>
              <p className="text-xs text-rs-text-3 mt-0.5">Changes are saved directly to your account</p>
            </div>
            {saveNotice && (
              <span className="text-xs font-medium text-emerald-400 bg-emerald-900/20 border border-emerald-800/50 px-2.5 py-1 rounded-full">
                {saveNotice}
              </span>
            )}
          </div>

          {prefsError && (
            <div className="p-3 rounded-lg bg-amber-900/20 border border-amber-800/50 text-xs text-amber-400">
              {prefsError}
            </div>
          )}

          {loadingPrefs ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton h-14 w-full" />
              ))}
            </div>
          ) : prefs ? (
            <div className="divide-y divide-rs-border">
              {PREF_ITEMS.map((item) => {
                const enabled = Boolean(prefs[item.key]);
                const isSaving = savingKey === item.key;
                return (
                  <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-rs-text">{item.label}</p>
                      <p className="text-xs text-rs-text-3">{item.desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      disabled={isSaving}
                      onClick={() => handleToggle(item.key)}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
                        enabled ? 'bg-rs-blue' : 'bg-gray-300'
                      } ${isSaving ? 'opacity-60 cursor-wait' : ''}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                          enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-rs-text-3">
              Notification preferences are unavailable while offline or in demo mode.
            </p>
          )}
        </div>

        {/* Location & Safety Preferences */}
        <div className="card p-6 space-y-3">
          <h2 className="section-title mb-0">Location & Privacy</h2>
          <p className="text-xs text-rs-text-3">
            Your GPS location is only shared when you explicitly submit an SOS or check in with your family group with consent.
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-rs-surface-2 border border-rs-border">
            <div>
              <p className="text-sm font-medium text-rs-text">Browser Location Permission</p>
              <p className="text-xs text-rs-text-3 capitalize">Current browser status: {geoStatus}</p>
            </div>
            <Link to="/family" className="btn btn-secondary btn-sm no-underline self-start sm:self-auto">
              Manage Family Check-in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
