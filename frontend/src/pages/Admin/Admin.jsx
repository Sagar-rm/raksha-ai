import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { getToken } from '../../services/authService';
import { createAlert, updateAlert, fetchAlerts } from '../../services/alertService';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function authHeader() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
}

const getTimeAgo = (iso) => {
  if (!iso) return '';
  const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
};

const ROLE_BADGE = {
  citizen:   'badge-info',
  responder: 'badge-warning',
  admin:     'badge-critical',
};

export default function Admin() {
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);

  // Development-only preview: allow inspecting the admin console without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  const [users, setUsers] = useState([]);
  const [audit, setAudit] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [toast, setToast] = useState(null);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [confirmRole, setConfirmRole] = useState(null); // { userId, newRole }
  const [pendingResponders, setPendingResponders] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState(null);
  const [alertCreateOpen, setAlertCreateOpen] = useState(false);
  const [editingAlert, setEditingAlert] = useState(null);
  const [alertForm, setAlertForm] = useState({
    disaster_type: 'flood',
    severity: 'moderate',
    location_name: '',
    lat: '',
    lng: '',
    onset_time: '',
    expires_at: '',
    description: '',
    source: 'admin',
    affected_population: '',
    status: 'active',
  });
  const [alertFormErrors, setAlertFormErrors] = useState({});
  const [alertSaving, setAlertSaving] = useState(false);

  const DISASTER_TYPES = ['flood', 'cyclone', 'heatwave', 'earthquake', 'landslide', 'storm', 'other'];
  const SEVERITIES = ['low', 'moderate', 'high', 'critical'];
  const ALERT_STATUSES = ['active', 'expired', 'resolved'];

  // Real-time polling for live admin updates (every 20 seconds)
  useEffect(() => {
    if (isAuthLoading) return;
    if ((!isAuthenticated || user?.role !== 'admin') && !isPreview) { navigate('/dashboard'); return; }
    load();
    const interval = setInterval(load, 20000);
    return () => clearInterval(interval);
  }, [isAuthenticated, isAuthLoading, user, navigate, isPreview]);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, uRes, aRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/stats`, { headers: authHeader() }),
        fetch(`${API_URL}/api/admin/users`, { headers: authHeader() }),
        fetch(`${API_URL}/api/admin/audit`, { headers: authHeader() }),
      ]);
      const [s, u, a] = await Promise.all([sRes.json(), uRes.json(), aRes.json()]);
      setStats(s || {});
      setUsers(Array.isArray(u) ? u : []);
      setAudit(Array.isArray(a) ? a : []);
    } catch (err) {
      setError(err.message || 'Unable to load admin data. Ensure backend is running and you are logged in as admin.');
      setUsers([]);
      setAudit([]);
    } finally {
      setLoading(false);
    }
  };

  const loadAlerts = async () => {
    setAlertsLoading(true);
    setAlertsError(null);
    try {
      const data = await fetchAlerts({ include_inactive: 'false' });
      setAlerts(Array.isArray(data) ? data : []);
    } catch (err) {
      setAlertsError(err.message || 'Failed to load alerts.');
    } finally {
      setAlertsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'alerts') loadAlerts();
    if (activeTab === 'pending') loadPendingResponders();
  }, [activeTab]);

  const loadPendingResponders = async () => {
    setPendingLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/users/pending`, { headers: authHeader() });
      const data = await res.json();
      setPendingResponders(Array.isArray(data) ? data : []);
    } catch (err) {
      setPendingResponders([]);
    } finally {
      setPendingLoading(false);
    }
  };

  const approveResponder = async (userId) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${userId}/approve`, {
        method: 'PUT',
        headers: authHeader(),
      });
      if (!res.ok) throw new Error('Approval failed');
      const updatedUser = await res.json();
      // Update both states for immediate UI feedback
      setPendingResponders((prev) => prev.filter((u) => u.id !== userId));
      setUsers((prev) => prev.map((u) => u.id === userId ? updatedUser : u));
      showToast('Responder approved.', 'success');
    } catch (err) {
      showToast('Failed to approve responder.', 'error');
    }
  };

  const rejectResponder = async (userId) => {
    if (!confirm('Reject this responder account? This will deactivate it.')) return;
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${userId}/reject`, {
        method: 'PUT',
        headers: authHeader(),
      });
      if (!res.ok) throw new Error('Rejection failed');
      const updatedUser = await res.json();
      // Update both states for immediate UI feedback
      setPendingResponders((prev) => prev.filter((u) => u.id !== userId));
      setUsers((prev) => prev.map((u) => u.id === userId ? updatedUser : u));
      showToast('Responder rejected.', 'success');
    } catch (err) {
      showToast('Failed to reject responder.', 'error');
    }
  };

  const setRole = async (userId, newRole) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: authHeader(),
        body: JSON.stringify({ role: newRole }),
      });
      if (!res.ok) throw new Error((await res.json()).detail || 'Role update failed');
      setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, role: newRole } : u));
      showToast(`Role updated to ${newRole}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update role.', 'error');
    } finally {
      setConfirmRole(null);
    }
  };

  const deleteAlert = async (alertId) => {
    if (!confirm('Delete this alert? This cannot be undone.')) return;
    try {
      const res = await fetch(`${API_URL}/api/alerts/${alertId}`, { method: 'DELETE', headers: authHeader() });
      if (!res.ok) throw new Error('Delete failed');
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      showToast('Alert deleted.', 'success');
    } catch {
      showToast('Failed to delete alert.', 'error');
    }
  };

  const normalizeAlertDisplay = (a) => ({
    id: a.id,
    name: a.name || a.location_name || 'Alert',
    title: a.name || a.location_name || 'Alert',
    type: a.disaster_type || a.type || 'other',
    disaster_type: a.disaster_type || a.type || 'other',
    severity: a.severity || 'low',
    location: a.location || a.location_name || '—',
    location_name: a.location_name || a.location || '—',
    lat: a.lat,
    lng: a.lng,
    onsetTime: a.onset_time || a.onsetTime || a.created_at,
    created_at: a.created_at,
    description: a.description,
    source: a.source,
    affected_population: a.affected_population,
    status: a.status,
  });

  const validateAlertForm = (data) => {
    const errors = {};
    if (!data.disaster_type) errors.disaster_type = 'Disaster type is required';
    if (!data.severity) errors.severity = 'Severity is required';
    if (!data.location_name || data.location_name.trim().length < 2) {
      errors.location_name = 'Location must be at least 2 characters';
    }
    const lat = Number(data.lat);
    const lng = Number(data.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) errors.lat = 'Valid latitude is required';
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) errors.lng = 'Valid longitude is required';
    if (data.onset_time && isNaN(new Date(data.onset_time).getTime())) errors.onset_time = 'Valid start time is required';
    if (data.expires_at && isNaN(new Date(data.expires_at).getTime())) errors.expires_at = 'Valid expiry time is required';
    if (data.affected_population !== '' && (isNaN(Number(data.affected_population)) || Number(data.affected_population) < 0)) {
      errors.affected_population = 'Affected population must be a non-negative number';
    }
    return errors;
  };

  const handleAlertSubmit = async (e) => {
    e.preventDefault();
    const errors = validateAlertForm(alertForm);
    setAlertFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setAlertSaving(true);
    try {
      const payload = {
        disaster_type: alertForm.disaster_type,
        severity: alertForm.severity,
        location_name: alertForm.location_name.trim(),
        lat: Number(alertForm.lat),
        lng: Number(alertForm.lng),
        onset_time: alertForm.onset_time || new Date().toISOString(),
        expires_at: alertForm.expires_at || null,
        description: alertForm.description.trim() || null,
        source: alertForm.source.trim() || 'admin',
        affected_population: alertForm.affected_population !== '' ? Number(alertForm.affected_population) : null,
        status: alertForm.status || 'active',
      };

      if (editingAlert) {
        await updateAlert(editingAlert.id, payload);
        showToast('Alert updated.', 'success');
      } else {
        await createAlert(payload);
        showToast('Alert created.', 'success');
      }
      closeAlertModal();
      loadAlerts();
    } catch (err) {
      const detail = err.response?.data?.detail || err.message || 'Failed to save alert.';
      setAlertFormErrors({ _submit: typeof detail === 'object' ? detail.message || String(detail) : detail });
      showToast('Failed to save alert.', 'error');
    } finally {
      setAlertSaving(false);
    }
  };

  const openCreateAlert = () => {
    setEditingAlert(null);
    setAlertForm({
      disaster_type: 'flood', severity: 'moderate', location_name: '', lat: '', lng: '',
      onset_time: new Date().toISOString().slice(0, 16), expires_at: '', description: '',
      source: 'admin', affected_population: '', status: 'active',
    });
    setAlertFormErrors({});
    setAlertCreateOpen(true);
  };

  const openEditAlert = (alert) => {
    const a = normalizeAlertDisplay(alert);
    setEditingAlert(a);
    setAlertForm({
      disaster_type: a.disaster_type,
      severity: a.severity,
      location_name: a.location_name,
      lat: a.lat == null ? '' : String(a.lat),
      lng: a.lng == null ? '' : String(a.lng),
      onset_time: a.onsetTime ? new Date(a.onsetTime).toISOString().slice(0, 16) : '',
      expires_at: a.expires_at ? new Date(a.expires_at).toISOString().slice(0, 16) : '',
      description: a.description || '',
      source: a.source || 'admin',
      affected_population: a.affected_population == null ? '' : String(a.affected_population),
      status: a.status || 'active',
    });
    setAlertFormErrors({});
    setAlertCreateOpen(true);
  };

  const closeAlertModal = () => {
    setAlertCreateOpen(false);
    setEditingAlert(null);
    setAlertFormErrors({});
  };

  const filteredUsers = users.filter((u) => {
    const searchOk = !userSearch || u.name?.toLowerCase().includes(userSearch.toLowerCase()) || u.email?.toLowerCase().includes(userSearch.toLowerCase());
    const roleOk = roleFilter === 'all' || u.role === roleFilter;
    return searchOk && roleOk;
  });

  const statCards = [
    { label: 'Total Users',  value: stats.users ?? users.length,                 color: 'text-blue-400',   bg: 'bg-blue-900/20 border-blue-800/50' },
    { label: 'Citizens',     value: stats.users_by_role?.citizen ?? users.filter((u) => u.role === 'citizen').length,   color: 'text-teal-400',  bg: 'bg-teal-900/20 border-teal-800/50' },
    { label: 'Responders',   value: stats.users_by_role?.responder ?? users.filter((u) => u.role === 'responder').length, color: 'text-amber-400', bg: 'bg-amber-900/20 border-amber-800/50' },
    { label: 'Admins',       value: stats.users_by_role?.admin ?? users.filter((u) => u.role === 'admin').length,     color: 'text-purple-400', bg: 'bg-purple-900/20 border-purple-800/50' },
    { label: 'Active SOS',   value: stats.active_sos ?? 0,                       color: 'text-red-400',    bg: 'bg-red-900/20 border-red-800/50' },
    { label: 'Responding',   value: stats.responding_sos ?? 0,                   color: 'text-amber-400',  bg: 'bg-amber-900/20 border-amber-800/50' },
    { label: 'Resolved',     value: stats.resolved_sos ?? 0,                     color: 'text-blue-400',   bg: 'bg-blue-900/20 border-blue-800/50' },
    { label: 'Total Alerts', value: stats.alerts ?? alerts.length,               color: 'text-orange-400', bg: 'bg-orange-900/20 border-orange-800/50' },
  ];

  if (loading) {
    return (
      <div className="page-container bg-rs-bg flex items-center justify-center">
        <div className="text-center">
          <svg className="w-6 h-6 animate-spin text-rs-blue mx-auto mb-2" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          <p className="text-sm text-rs-text-3">Loading admin console…</p>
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

      {/* Alert create / edit modal */}
      {alertCreateOpen && (
        <div className="modal-overlay" onClick={closeAlertModal}>
          <div className="modal max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-rajdhani font-bold text-lg text-rs-text">
                {editingAlert ? 'Edit Alert' : 'Create Alert'}
              </h3>
              <button onClick={closeAlertModal} className="text-rs-text-4 hover:text-rs-text">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleAlertSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">Disaster type</label>
                  <select
                    value={alertForm.disaster_type}
                    onChange={(e) => setAlertForm({ ...alertForm, disaster_type: e.target.value })}
                    className="select"
                  >
                    {DISASTER_TYPES.map((t) => (
                      <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Severity</label>
                  <select
                    value={alertForm.severity}
                    onChange={(e) => setAlertForm({ ...alertForm, severity: e.target.value })}
                    className="select"
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Location name</label>
                <input
                  type="text"
                  value={alertForm.location_name}
                  onChange={(e) => setAlertForm({ ...alertForm, location_name: e.target.value })}
                  className={`input ${alertFormErrors.location_name ? 'border-red-500' : ''}`} />
                {alertFormErrors.location_name && <p className="text-xs text-red-400 mt-1">{alertFormErrors.location_name}</p>}
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">Latitude</label>
                  <input
                    type="number"
                    value={alertForm.lat}
                    onChange={(e) => setAlertForm({ ...alertForm, lat: e.target.value })}
                    className={`input ${alertFormErrors.lat ? 'border-red-500' : ''}`} />
                </div>
                <div>
                  <label className="label">Longitude</label>
                  <input
                    type="number"
                    value={alertForm.lng}
                    onChange={(e) => setAlertForm({ ...alertForm, lng: e.target.value })}
                    className={`input ${alertFormErrors.lng ? 'border-red-500' : ''}`} />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">Start time</label>
                  <input
                    type="datetime-local"
                    value={alertForm.onset_time}
                    onChange={(e) => setAlertForm({ ...alertForm, onset_time: e.target.value })}
                    className={`input ${alertFormErrors.onset_time ? 'border-red-500' : ''}`} />
                </div>
                <div>
                  <label className="label">Expires at (optional)</label>
                  <input
                    type="datetime-local"
                    value={alertForm.expires_at}
                    onChange={(e) => setAlertForm({ ...alertForm, expires_at: e.target.value })}
                    className="input" />
                </div>
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  value={alertForm.description}
                  onChange={(e) => setAlertForm({ ...alertForm, description: e.target.value })}
                  rows={2}
                  className="input" />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">Source</label>
                  <input
                    type="text"
                    value={alertForm.source}
                    onChange={(e) => setAlertForm({ ...alertForm, source: e.target.value })}
                    className="input" />
                </div>
                <div>
                  <label className="label">Status</label>
                  <select
                    value={alertForm.status}
                    onChange={(e) => setAlertForm({ ...alertForm, status: e.target.value })}
                    className="select"
                  >
                    {ALERT_STATUSES.map((s) => (
                      <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Affected population (optional)</label>
                <input
                  type="number"
                  value={alertForm.affected_population}
                  onChange={(e) => setAlertForm({ ...alertForm, affected_population: e.target.value })}
                  className={`input ${alertFormErrors.affected_population ? 'border-red-500' : ''}`} />
                {alertFormErrors.affected_population && (
                  <p className="text-xs text-red-400 mt-1">{alertFormErrors.affected_population}</p>
                )}
              </div>
              {alertFormErrors._submit && (
                <p className="text-xs text-red-400">{alertFormErrors._submit}</p>
              )}
              <div className="flex justify-end gap-3 pt-3 border-t border-rs-border">
                <button type="button" onClick={closeAlertModal} className="btn btn-secondary btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={alertSaving} className="btn btn-primary btn-sm">
                  {alertSaving ? 'Saving…' : editingAlert ? 'Update Alert' : 'Create Alert'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role confirm modal */}
      {confirmRole && (
        <div className="modal-overlay">
          <div className="modal max-w-sm">
            <h3 className="font-rajdhani font-bold text-lg text-rs-text mb-2">Confirm Role Change</h3>
            <p className="text-sm text-rs-text-3 mb-4">
              Change this user's role to <strong className="text-rs-text">{confirmRole.newRole}</strong>? This affects their platform access immediately.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setRole(confirmRole.userId, confirmRole.newRole)} className="btn btn-primary flex-1">Confirm</button>
              <button onClick={() => setConfirmRole(null)} className="btn btn-secondary flex-1">Cancel</button>
            </div>
          </div>
        </div>
      )}

      <div className="page-inner">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="badge badge-critical bg-purple-100 text-purple-700 border-purple-200">Admin</span>
            </div>
            <h1 className="page-title">Admin Console</h1>
            <p className="page-subtitle">Platform management, user roles, alerts, and audit logs</p>
          </div>
          <button onClick={load} className="btn btn-secondary btn-sm flex-shrink-0 self-start sm:self-auto">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
        </div>

        {error && (
          <div className="alert-banner-critical mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="flex-1">{error}</span>
            <button onClick={load} className="btn btn-sm bg-red-600 text-white hover:bg-red-700">Retry</button>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 mb-6">
          {statCards.map((s) => (
            <div key={s.label} className={`stat-card border ${s.bg}`}>
              <span className={`stat-value text-xl ${s.color}`}>{s.value}</span>
              <span className="stat-label text-[10px]">{s.label}</span>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-rs-surface-2 rounded-lg border border-rs-border mb-4 w-fit flex-wrap">
          {['overview', 'users', 'pending', 'alerts', 'audit'].map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all capitalize ${
                 activeTab === tab
                   ? 'bg-rs-blue text-white shadow-sm border border-rs-border'
                   : 'text-rs-text-3 hover:text-rs-text'
              }`}>
              {tab}
            </button>
          ))}
        </div>

        {/* Overview */}
        {activeTab === 'overview' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="card p-5">
              <h3 className="section-title">Role Distribution</h3>
              <div className="space-y-3">
                {[
                  { role: 'citizen',   label: 'Citizens',   count: stats.users_by_role?.citizen ?? users.filter((u) => u.role === 'citizen').length, color: 'bg-blue-500' },
                  { role: 'responder', label: 'Responders', count: stats.users_by_role?.responder ?? users.filter((u) => u.role === 'responder').length, color: 'bg-amber-500' },
                  { role: 'admin',     label: 'Admins',     count: stats.users_by_role?.admin ?? users.filter((u) => u.role === 'admin').length, color: 'bg-purple-500' },
                ].map((item) => {
                  const total = stats.users || users.length || 1;
                  const pct = Math.round((item.count / total) * 100) || 0;
                  return (
                    <div key={item.role}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-rs-text-2 font-medium">{item.label}</span>
                        <span className="text-rs-text-3">{item.count} ({pct}%)</span>
                      </div>
                      <div className="h-2 bg-rs-surface-2 rounded-full overflow-hidden">
                        <div className={`h-full ${item.color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="section-title">SOS Overview</h3>
              <div className="space-y-2">
                {[
                  { label: 'Active SOS',  value: stats.active_sos ?? 0, color: 'text-red-600' },
                  { label: 'Responding',  value: stats.responding_sos ?? 0, color: 'text-amber-600' },
                  { label: 'Resolved',    value: stats.resolved_sos ?? 0, color: 'text-green-600' },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                    <span className="text-sm text-rs-text-2">{item.label}</span>
                    <span className={`font-rajdhani font-bold text-lg ${item.color}`}>{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="section-title">Quick Actions</h3>
              <div className="space-y-2">
                <button onClick={() => setActiveTab('users')} className="btn btn-secondary w-full text-sm justify-start gap-3">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                  Manage Users
                </button>
                <button onClick={() => setActiveTab('alerts')} className="btn btn-secondary w-full text-sm justify-start gap-3">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                  Manage Alerts
                </button>
                <button onClick={() => setActiveTab('audit')} className="btn btn-secondary w-full text-sm justify-start gap-3">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
                  View Audit Logs
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Users */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="card p-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1 relative">
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-rs-text-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input type="text" placeholder="Search users by name or email…" value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)} className="input pl-9 text-sm" />
                </div>
                <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="select text-sm w-full sm:w-40">
                  <option value="all">All Roles</option>
                  <option value="citizen">Citizen</option>
                  <option value="responder">Responder</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="table-wrapper border-0 rounded-none">
                <table className="table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Contact</th>
                      <th>Role</th>
                      <th>Approval</th>
                      <th>Change Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-8 text-rs-text-3">
                          {users.length === 0 ? 'No users found — backend may be unavailable.' : 'No users match your search.'}
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr key={u.id}>
                          <td>
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-rs-blue text-white text-xs flex items-center justify-center font-bold uppercase flex-shrink-0">
                                {u.name?.[0] || 'U'}
                              </div>
                              <span className="font-medium text-rs-text">{u.name || 'Unnamed'}</span>
                            </div>
                          </td>
                          <td className="text-rs-text-3 text-xs">{u.email || u.phone || '—'}</td>
                          <td>
                            <span className={`badge ${ROLE_BADGE[u.role] || 'badge-neutral'} capitalize`}>{u.role}</span>
                          </td>
                          <td>
                            {u.role === 'responder' ? (
                              u.is_approved ? (
                                <span className="badge badge-safe text-xs">Approved</span>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="badge badge-warning text-xs">Pending</span>
                                  <div className="flex gap-1">
                                    <button
                                      onClick={() => approveResponder(u.id)}
                                      className="btn btn-xs bg-emerald-900/20 text-emerald-400 border border-emerald-800/50 hover:bg-emerald-800/30 px-2 py-1"
                                      title="Approve responder"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      onClick={() => rejectResponder(u.id)}
                                      className="btn btn-xs bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 px-2 py-1"
                                      title="Reject responder"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                </div>
                              )
                            ) : (
                              <span className="text-rs-text-4 text-xs">—</span>
                            )}
                          </td>
                          <td>
                            <select
                              value={u.role}
                              onChange={(e) => setConfirmRole({ userId: u.id, newRole: e.target.value })}
                              className="select text-xs py-1 w-32"
                              disabled={u.id === user?.id}
                            >
                              <option value="citizen">Citizen</option>
                              <option value="responder">Responder</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {filteredUsers.length > 0 && (
                <div className="px-4 py-3 bg-rs-surface-2 border-t border-rs-border">
                  <span className="text-xs text-rs-text-3">Showing {filteredUsers.length} of {users.length} users</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Pending Responder Approvals */}
        {activeTab === 'pending' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="section-title mb-0">Pending Responder Approvals ({pendingResponders.length})</span>
              <button onClick={loadPendingResponders} disabled={pendingLoading} className="btn btn-secondary btn-sm">
                {pendingLoading ? '…' : 'Refresh'}
              </button>
            </div>

            {pendingLoading ? (
              <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-20 rounded-lg" />)}</div>
            ) : pendingResponders.length === 0 ? (
              <div className="card p-10">
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5 text-rs-text-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No pending responder approvals</p>
                  <p className="empty-state-desc text-xs">All responder accounts are approved or none have registered.</p>
                </div>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="table-wrapper border-0 rounded-none">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Contact</th>
                        <th>Registered</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingResponders.map((u) => (
                        <tr key={u.id}>
                          <td>
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-amber-500 text-white text-xs flex items-center justify-center font-bold uppercase flex-shrink-0">
                                {u.name?.[0] || 'U'}
                              </div>
                              <span className="font-medium text-rs-text">{u.name || 'Unnamed'}</span>
                            </div>
                          </td>
                          <td className="text-rs-text-3 text-xs">{u.email || u.phone || '—'}</td>
                          <td className="text-rs-text-4 text-xs">{u.created_at ? new Date(u.created_at).toLocaleString() : '—'}</td>
                          <td>
                            <div className="flex gap-2">
                              <button
                                onClick={() => approveResponder(u.id)}
                                className="btn btn-sm bg-emerald-900/20 text-emerald-400 border border-emerald-800/50 hover:bg-emerald-800/30 text-xs py-1 flex-1"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => rejectResponder(u.id)}
                                className="btn btn-sm bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 text-xs py-1 flex-1"
                              >
                                Reject
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Alerts */}
        {activeTab === 'alerts' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="section-title mb-0">Platform Alerts ({alerts.length})</span>
              <div className="flex gap-2">
                <button onClick={openCreateAlert} disabled={alertsLoading} className="btn btn-primary btn-sm">
                  {alertsLoading ? '…' : 'Create Alert'}
                </button>
                <button onClick={loadAlerts} disabled={alertsLoading} className="btn btn-secondary btn-sm">
                  {alertsLoading ? '…' : 'Refresh'}
                </button>
              </div>
            </div>

            {alertsError && (
              <div className="alert-banner-critical">
                <span>{alertsError}</span>
              </div>
            )}

            {alertsLoading ? (
              <div className="space-y-2">{[1,2,3].map((i) => <div key={i} className="skeleton h-20 rounded-lg" />)}</div>
            ) : alerts.length === 0 ? (
              <div className="card p-10">
                <div className="empty-state">
                  <p className="empty-state-title">No alerts</p>
                  <p className="empty-state-desc text-xs">No alerts exist in the system.</p>
                </div>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="table-wrapper border-0 rounded-none">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Alert</th>
                        <th>Type</th>
                        <th>Severity</th>
                        <th>Location</th>
                        <th>Created</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alerts.map((raw) => {
                        const a = normalizeAlertDisplay(raw);
                        return (
                          <tr key={a.id}>
                            <td className="font-medium text-rs-text max-w-[200px]">
                              <span className="truncate block">{a.name}</span>
                            </td>
                            <td><span className="pill text-[10px] capitalize">{a.type}</span></td>
                            <td>
                              <span className={`badge text-xs ${
                                a.severity === 'critical' ? 'badge-critical' :
                                a.severity === 'high' ? 'badge-high' : 'badge-moderate'
                              } capitalize`}>{a.severity}</span>
                            </td>
                            <td className="text-rs-text-3 text-xs">{a.location}</td>
                            <td className="text-rs-text-4 text-xs">{getTimeAgo(a.created_at || a.onsetTime)}</td>
                            <td>
                              <button onClick={() => openEditAlert(a)}
                                className="btn btn-sm bg-blue-900/20 text-rs-blue border border-blue-800/50 hover:bg-blue-800/30 text-xs">
                                Edit
                              </button>
                              <button onClick={() => deleteAlert(a.id)}
                                className="btn btn-sm bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 text-xs ml-1">
                                Delete
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Audit Logs */}
        {activeTab === 'audit' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="section-title mb-0">Audit Log ({audit.length} entries)</span>
            </div>

            {audit.length === 0 ? (
              <div className="card p-10">
                <div className="empty-state">
                  <p className="empty-state-title">No audit records</p>
                  <p className="empty-state-desc text-xs">Audit logs will appear here as actions are performed.</p>
                </div>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="table-wrapper border-0 rounded-none">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Action</th>
                        <th>Role</th>
                        <th>Entity</th>
                        <th>Details</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.slice(0, 100).map((log) => (
                        <tr key={log.id}>
                          <td>
                            <span className="font-mono text-xs text-rs-text font-medium">{log.action}</span>
                          </td>
                          <td>
                            {log.user_role && (
                              <span className={`badge text-[10px] ${ROLE_BADGE[log.user_role] || 'badge-neutral'} capitalize`}>
                                {log.user_role}
                              </span>
                            )}
                          </td>
                          <td className="text-xs text-rs-text-3">
                            {log.entity_type && <span className="pill text-[10px]">{log.entity_type}</span>}
                          </td>
                          <td className="text-xs text-rs-text-3 max-w-[200px]">
                            <span className="truncate block">{log.details || '—'}</span>
                          </td>
                          <td className="text-xs text-rs-text-4 whitespace-nowrap">
                            {log.created_at ? new Date(log.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {audit.length > 100 && (
                  <div className="px-4 py-3 bg-rs-surface-2 border-t border-rs-border">
                    <span className="text-xs text-rs-text-3">Showing 100 of {audit.length} entries</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
