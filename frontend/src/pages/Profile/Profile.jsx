import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import authService from '../../services/authService';
import { LANGUAGES } from '../../constants/languages';
import { isValidLatLng } from '../../utils/latlng';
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
  const tr = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const logout = useAppStore((s) => s.logout);
  const backendStatus = useAppStore((s) => s.backendStatus);
  const setUser = useAppStore((s) => s.setUser);
  const preferredLanguage = useAppStore(s => s.language);
  const setLanguage = useAppStore(s => s.setLanguage);

  // Development-only preview: allow inspecting the profile without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  const [prefs, setPrefs] = useState(null);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingKey, setSavingKey] = useState(null);
  const [prefsError, setPrefsError] = useState(null);
  const [saveNotice, setSaveNotice] = useState(null);
  const [geoStatus, setGeoStatus] = useState('unknown');
   
  // Profile editing state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: '',
    language: '',
    lat: '',
    lng: '',
  });
  const [profileError, setProfileError] = useState(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(null);

  // Password change state
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [passwordError, setPasswordError] = useState(null);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(null);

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

  const handleProfileEdit = () => {
    setEditingProfile(true);
    setProfileForm({
      name: user?.name || '',
      language: preferredLanguage,
      lat: user?.lat ?? '',
      lng: user?.lng ?? '',
    });
    setProfileError(null);
    setProfileSuccess(null);
  };

  const handleProfileSave = async () => {
    if (user.role !== 'responder' && (profileForm.lat !== '' || profileForm.lng !== '') && !isValidLatLng(profileForm.lat, profileForm.lng)) {
      setProfileError('Please enter valid coordinates.');
      return;
    }
    setProfileSaving(true);
    setProfileError(null);
    setProfileSuccess(null);
    try {
      const data = {};
      if (profileForm.name) data.name = profileForm.name;
      if (profileForm.language) data.language = profileForm.language;
      if (user.role !== 'responder') {
        data.lat = profileForm.lat === '' ? null : Number(profileForm.lat);
        data.lng = profileForm.lng === '' ? null : Number(profileForm.lng);
      }
      const updatedUser = await authService.updateProfile(data);
      setUser(updatedUser);
      setLanguage(updatedUser.language || preferredLanguage);
      setEditingProfile(false);
      setProfileSuccess('Profile updated successfully.');
      setTimeout(() => setProfileSuccess(null), 3000);
    } catch (err) {
      setProfileError(err.response?.data?.detail || 'Failed to update profile. Please try again.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleProfileCancel = () => {
    setEditingProfile(false);
    setProfileError(null);
    setProfileSuccess(null);
  };

  const handlePasswordChange = () => {
    setChangingPassword(true);
    setPasswordForm({
      current_password: '',
      new_password: '',
      confirm_password: '',
    });
    setPasswordError(null);
    setPasswordSuccess(null);
  };

  const handlePasswordSave = async () => {
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordError('New passwords do not match.');
      return;
    }
    if (passwordForm.new_password.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      return;
    }
    setPasswordSaving(true);
    setPasswordError(null);
    setPasswordSuccess(null);
    try {
      await authService.changePassword({
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });
      setChangingPassword(false);
      setPasswordSuccess('Password changed successfully.');
      setTimeout(() => setPasswordSuccess(null), 3000);
    } catch (err) {
      setPasswordError(err.response?.data?.detail || 'Failed to change password. Please try again.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handlePasswordCancel = () => {
    setChangingPassword(false);
    setPasswordError(null);
    setPasswordSuccess(null);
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
            <h1 className="page-title">{tr('ui.profileSettings')}</h1>
            <p className="page-subtitle">{tr('ui.manageYourAccountDetailsAlertChannelsAnd')}</p>
          </div>
          <Link to="/dashboard" className="btn btn-secondary btn-sm no-underline self-start sm:self-auto">
            {tr('ui.backToDashboard')}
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
                  <h2 className="font-rajdhani font-bold text-xl text-rs-text">{user?.name || tr('ui.user')}</h2>
                  <span className={`badge capitalize ${
                    role === 'admin' ? 'badge-info' :
                    role === 'responder' ? 'badge-high' :
                    'badge-safe'
                  }`}>
                    {tr(role)}
                  </span>
                </div>
                <p className="text-sm text-rs-text-3">{user?.email || tr('ui.noEmailOnFile')}</p>
              </div>
            </div>
            <div className="flex gap-2 self-start sm:self-auto">
              <button onClick={handleProfileEdit} className="btn btn-secondary btn-sm">
                {tr('ui.editProfile')}
              </button>
              <button onClick={handlePasswordChange} className="btn btn-secondary btn-sm">
                {tr('ui.changePassword')}
              </button>
              <button onClick={handleLogout} className="btn btn-ghost btn-sm text-red-500 hover:bg-red-900/20">
                {tr('ui.signOut')}
              </button>
            </div>
          </div>

          {(profileSuccess || passwordSuccess) && (
            <p role="status" className="mt-3 text-sm text-emerald-400">{tr(profileSuccess || passwordSuccess)}</p>
          )}
          {/* Profile Edit Form */}
          {editingProfile && (
            <div className="mt-5 p-4 bg-rs-surface-2 border border-rs-border rounded-lg animate-fade-in">
              <h3 className="font-semibold text-rs-text mb-4">{tr('ui.editProfile')}</h3>
              {profileError && (
                <div className="mb-3 p-3 rounded-lg bg-amber-900/20 border border-amber-800/50 text-xs text-amber-400">
                  {tr(profileError)}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="label" htmlFor="profile-name">{tr('ui.name')}</label>
                  <input
                    id="profile-name"
                    type="text"
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="input"
                    maxLength={100}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="profile-language">{tr('core.language')}</label>
                  <select
                    id="profile-language"
                    value={profileForm.language}
                    onChange={(e) => setProfileForm({ ...profileForm, language: e.target.value })}
                    className="select"
                  >
                    {LANGUAGES.map(({code, native}) =>
                      <option key={code} value={code} lang={code}>{native}</option>
                    )}
                  </select>
                </div>
                {user.role !== 'responder' && <>
                <div>
                  <label className="label" htmlFor="profile-lat">{tr('ui.latitudeOptional')}</label>
                  <input
                    id="profile-lat"
                    type="number"
                    step="any"
                    value={profileForm.lat}
                    onChange={(e) => setProfileForm({ ...profileForm, lat: e.target.value })}
                    className="input"
                    placeholder="26.1445"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="profile-lng">{tr('ui.longitudeOptional')}</label>
                  <input
                    id="profile-lng"
                    type="number"
                    step="any"
                    value={profileForm.lng}
                    onChange={(e) => setProfileForm({ ...profileForm, lng: e.target.value })}
                    className="input"
                    placeholder="91.7362"
                  />
                </div>
                </>}
              </div>
              <div className="flex gap-2">
                <button onClick={handleProfileSave} disabled={profileSaving} className="btn btn-primary flex-1">
                  {profileSaving ? tr('ui.saving2') : tr('ui.saveChanges')}
                </button>
                <button onClick={handleProfileCancel} disabled={profileSaving} className="btn btn-secondary flex-1">
                  {tr('core.cancel')}
                </button>
              </div>
            </div>
          )}

          {/* Password Change Form */}
          {changingPassword && (
            <div className="mt-5 p-4 bg-rs-surface-2 border border-rs-border rounded-lg animate-fade-in">
              <h3 className="font-semibold text-rs-text mb-4">{tr('ui.changePassword')}</h3>
              {passwordError && (
                <div className="mb-3 p-3 rounded-lg bg-amber-900/20 border border-amber-800/50 text-xs text-amber-400">
                  {tr(passwordError)}
                </div>
              )}
              <div className="space-y-4 mb-4">
                <div>
                  <label className="label" htmlFor="current_password">{tr('ui.currentPassword')}</label>
                  <input
                    id="current_password"
                    type="password"
                    value={passwordForm.current_password}
                    onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })}
                    className="input"
                    autoComplete="current-password"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="new_password">{tr('ui.newPassword')}</label>
                  <input
                    id="new_password"
                    type="password"
                    value={passwordForm.new_password}
                    onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                    className="input"
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={128}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="confirm_password">{tr('ui.confirmNewPassword')}</label>
                  <input
                    id="confirm_password"
                    type="password"
                    value={passwordForm.confirm_password}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                    className="input"
                    autoComplete="new-password"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={handlePasswordSave} disabled={passwordSaving} className="btn btn-primary flex-1">
                  {passwordSaving ? tr('ui.saving2') : tr('ui.changePassword')}
                </button>
                <button onClick={handlePasswordCancel} disabled={passwordSaving} className="btn btn-secondary flex-1">
                  {tr('core.cancel')}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 text-sm">
            <div>
              <p className="text-xs text-rs-text-3 mb-0.5">{tr('ui.accountId')}</p>
              <p className="font-mono text-rs-text">{user?.id ? `#${user.id}` : '—'}</p>
            </div>
            <div>
              <p className="text-xs text-rs-text-3 mb-0.5">{tr('ui.phone')}</p>
              <p className="text-rs-text">{user?.phone || tr('ui.notProvided')}</p>
            </div>
            <div>
              <p className="text-xs text-rs-text-3 mb-0.5">{tr('ui.connectionStatus')}</p>
              <p className="text-rs-text capitalize">{backendStatus === 'online' ? tr('ui.connectedLive') : tr('ui.disconnectedOffline')}</p>
            </div>
          </div>
        </div>

        {/* Notification Preferences */}
        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="section-title mb-0">{tr('ui.notificationPreferences')}</h2>
              <p className="text-xs text-rs-text-3 mt-0.5">{tr('ui.changesAreSavedDirectlyToYourAccount')}</p>
              <p className="text-xs text-rs-text-3">{tr('ui.thesePreferencesDoNotGuaranteeDeliveryExternal')}</p>
            </div>
            {saveNotice && (
              <span className="text-xs font-medium text-emerald-400 bg-emerald-900/20 border border-emerald-800/50 px-2.5 py-1 rounded-full">
                {tr(saveNotice)}
              </span>
            )}
          </div>

          {prefsError && (
            <div className="p-3 rounded-lg bg-amber-900/20 border border-amber-800/50 text-xs text-amber-400">
              {tr(prefsError)}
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
                      <p className="text-sm font-medium text-rs-text">{tr(item.label)}</p>
                      <p className="text-xs text-rs-text-3">{tr(item.desc)}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label={tr(item.label)}
                      dir="ltr"
                      aria-checked={enabled}
                      disabled={!!savingKey}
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
              {tr('ui.notificationPreferencesAreUnavailableWhileTheBackend')}
            </p>
          )}
        </div>

        {/* Location & Safety Preferences */}
        <div className="card p-6 space-y-3">
          <h2 className="section-title mb-0">{tr('ui.locationPrivacy')}</h2>
          <p className="text-xs text-rs-text-3">
            {tr('ui.locationMayBeSentToMapWeather')}
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-rs-surface-2 border border-rs-border">
            <div>
              <p className="text-sm font-medium text-rs-text">{tr('ui.browserLocationPermission')}</p>
              <p className="text-xs text-rs-text-3 capitalize">{tr('ui.currentBrowserStatus')} {tr(geoStatus)}</p>
            </div>
            <Link to="/family" className="btn btn-secondary btn-sm no-underline self-start sm:self-auto">
              {tr('ui.manageFamilyCheckIn')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
