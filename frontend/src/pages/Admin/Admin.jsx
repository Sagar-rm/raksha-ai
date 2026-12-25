import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useUpdates } from '../../hooks/useUpdates';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { getToken } from '../../services/authService';
import { createAlert, updateAlert, fetchAlerts, syncOfficialWarnings } from '../../services/alertService';
import { getApiBase } from '../../utils/apiBase';
import RelativeTime from '../../components/RelativeTime/RelativeTime';
import { formatAbsoluteTime, localInputValue } from '../../utils/timestamp';

const API_URL = getApiBase();

function authHeader() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
}

const ROLE_BADGE = {
  citizen:   'badge-info',
  responder: 'badge-warning',
  admin:     'badge-critical',
};

export default function Admin() {
  const tr = useTranslation();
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
  const [officialSyncing, setOfficialSyncing] = useState(false);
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

  // Rescue coordination (teams, assignments)
  const [rescueTeams, setRescueTeams] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [rescueLoading, setRescueLoading] = useState(false);
  const [rescueError, setRescueError] = useState(null);
  const [assignResponderId, setAssignResponderId] = useState('');
  const [assignTeamId, setAssignTeamId] = useState('');

  // SOS monitoring
  const [activeSosList, setActiveSosList] = useState([]);
  const [sosLoading, setSosLoading] = useState(false);
  const [sosError, setSosError] = useState(null);

  // Shelter directory/operations
  const [shelters, setShelters] = useState([]);
  const [sheltersLoading, setSheltersLoading] = useState(false);
  const [sheltersError, setSheltersError] = useState(null);
  const [shelterSavingId, setShelterSavingId] = useState(null);

  const DISASTER_TYPES = ['flood', 'cyclone', 'heatwave', 'earthquake', 'landslide', 'storm', 'other'];
  const SEVERITIES = ['low', 'moderate', 'high', 'critical'];
  const ALERT_STATUSES = ['active', 'expired', 'resolved'];

  const showToast = useCallback((msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSequence.current;
    setError(null);
    try {
      const [sRes, uRes, aRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/stats`, { headers: authHeader() }),
        fetch(`${API_URL}/api/admin/users`, { headers: authHeader() }),
        fetch(`${API_URL}/api/admin/audit`, { headers: authHeader() }),
      ]);
      for (const res of [sRes, uRes, aRes]) {
        if (!res.ok) {
          let detail = `${tr('ui.requestFailedHttp')} ${res.status})`;
          try {
            const body = await res.json();
            if (typeof body.detail === 'string') detail = body.detail;
          } catch { /* non-JSON error body */ }
          throw new Error(detail);
        }
      }
      const [s, u, a] = await Promise.all([sRes.json(), uRes.json(), aRes.json()]);
      if (seq !== loadSequence.current) return;
      setStats(s || {});
      setUsers(Array.isArray(u) ? u : []);
      setAudit(Array.isArray(a) ? a : []);
    } catch (err) {
      if (seq !== loadSequence.current) return;
      setError(err.message || 'Unable to load admin data. Ensure backend is running and you are logged in as admin.');
      setUsers([]);
      setAudit([]);
    } finally {
      if (seq === loadSequence.current) setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    if (isAuthLoading) return;
    if ((!isAuthenticated || user?.role !== 'admin') && !isPreview) { navigate('/dashboard'); return; }
    load();
  }, [isAuthenticated, isAuthLoading, user?.role, navigate, isPreview, load]);

  const reads = useRef({alerts: 0, rescue: 0, sos: 0, shelters: 0, pending: 0});
  const loadAlerts = async () => {
    const seq = ++reads.current.alerts;
    setAlertsLoading(true);
    setAlertsError(null);
    try {
      const data = await fetchAlerts({ include_inactive: 'false' });
      if (seq === reads.current.alerts) setAlerts(Array.isArray(data) ? data : []);
    } catch (err) {
      if (seq !== reads.current.alerts) return;
      setAlertsError(err.message || 'Failed to load alerts.');
    } finally {
      if (seq === reads.current.alerts) setAlertsLoading(false);
    }
  };

  const syncOfficialAlerts = async () => {
    setOfficialSyncing(true);
    try {
      const res = await syncOfficialWarnings();
      showToast(
        `${tr('ui.officialWarningsSynced')} ${res.created ?? 0} ${tr('ui.new')} ${res.updated ?? 0} ${tr('ui.updated2')} ${res.resolved ?? 0} ${tr('ui.resolved')}`,
        'success',
      );
      await loadAlerts();
    } catch (err) {
      const detail = err?.response?.data?.detail || err?.message;
      showToast(typeof detail === 'string' && detail ? detail : 'Failed to sync official warnings.', 'error');
    } finally {
      setOfficialSyncing(false);
    }
  };

  const loadSequence = useRef(0);
  useUpdates('user rescue_team sos_request alert shelter', topics => {
    load();
    const affected = topic => topics.includes('*') || topics.includes(topic);
    if (activeTab === 'alerts' && affected('alert')) loadAlerts();
    if (activeTab === 'pending' && affected('user')) loadPendingResponders();
    if (activeTab === 'rescue' && (affected('rescue_team') || affected('user') || affected('sos_request'))) loadRescue();
    if (activeTab === 'sos' && affected('sos_request')) loadSos();
    if (activeTab === 'shelters' && affected('shelter')) loadShelters();
  });
  const loadRescue = useCallback(async () => {
    const seq = ++reads.current.rescue;
    setRescueLoading(true);
    setRescueError(null);
    try {
      const [teamsRes, assignmentsRes] = await Promise.all([
        fetch(`${API_URL}/api/rescue/teams`, { headers: authHeader() }),
        fetch(`${API_URL}/api/rescue/responder-teams`, { headers: authHeader() }),
      ]);
      if (!teamsRes.ok) throw new Error(`${tr('ui.unableToLoadRescueTeamsHttp')} ${teamsRes.status})`);
      if (!assignmentsRes.ok) throw new Error(`${tr('ui.unableToLoadTeamAssignmentsHttp')} ${assignmentsRes.status})`);
      const [teams, assigns] = await Promise.all([teamsRes.json(), assignmentsRes.json()]);
      if (seq !== reads.current.rescue) return;
      setRescueTeams(Array.isArray(teams) ? teams : []);
      setAssignments(Array.isArray(assigns) ? assigns : []);
    } catch (err) {
      if (seq !== reads.current.rescue) return;
      setRescueTeams([]);
      setAssignments([]);
      setRescueError(err.message || 'Unable to load rescue coordination data.');
    } finally {
      if (seq === reads.current.rescue) setRescueLoading(false);
    }
  }, [tr]);

  const updateTeamStatus = async (teamId, status) => {
    setRescueError(null);
    try {
      const res = await fetch(`${API_URL}/api/rescue/teams/${teamId}/status`, {
        method: 'PUT',
        headers: authHeader(),
        body: JSON.stringify({ status, current_task: null }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || `${tr('ui.teamUpdateFailedHttp')} ${res.status})`);
      showToast('Team status updated.', 'success');
      await loadRescue();
    } catch (err) {
      showToast(err.message || 'Failed to update team status.', 'error');
      setRescueError(err.message || 'Failed to update team status.');
    }
  };

  const assignResponderToTeam = async (e) => {
    e.preventDefault();
    if (!assignResponderId || !assignTeamId) {
      setRescueError('Select both a responder and a rescue team.');
      return;
    }
    setRescueError(null);
    try {
      const res = await fetch(`${API_URL}/api/rescue/responder-teams`, {
        method: 'POST',
        headers: authHeader(),
        body: JSON.stringify({ responder_id: Number(assignResponderId), team_id: Number(assignTeamId) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || `${tr('ui.assignmentFailedHttp')} ${res.status})`);
      showToast('Responder assigned to team.', 'success');
      await loadRescue();
    } catch (err) {
      setRescueError(err.message || 'Failed to assign responder.');
      showToast(err.message || 'Failed to assign responder.', 'error');
    }
  };

  const revokeAssignment = async (responderId, teamId) => {
    if (!confirm(tr('ui.revokeThisResponderSTeamAccess'))) return;
    setRescueError(null);
    try {
      const res = await fetch(`${API_URL}/api/rescue/responder-teams/${responderId}/${teamId}`, {
        method: 'DELETE',
        headers: authHeader(),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || `${tr('ui.revokeFailedHttp')} ${res.status})`);
      }
      showToast('Team assignment revoked.', 'success');
      await loadRescue();
    } catch (err) {
      setRescueError(err.message || 'Failed to revoke assignment.');
      showToast(err.message || 'Failed to revoke assignment.', 'error');
    }
  };

  const loadSos = useCallback(async () => {
    const seq = ++reads.current.sos;
    setSosLoading(true);
    setSosError(null);
    try {
      const res = await fetch(`${API_URL}/api/sos/active`, { headers: authHeader() });
      if (!res.ok) throw new Error(`${tr('ui.unableToLoadActiveSosHttp')} ${res.status})`);
      const data = await res.json();
      if (seq === reads.current.sos) setActiveSosList(Array.isArray(data) ? data : []);
    } catch (err) {
      if (seq !== reads.current.sos) return;
      setActiveSosList([]);
      setSosError(err.message || 'Unable to load active SOS requests.');
    } finally {
      if (seq === reads.current.sos) setSosLoading(false);
    }
  }, [tr]);

  const loadShelters = useCallback(async () => {
    const seq = ++reads.current.shelters;
    setSheltersLoading(true);
    setSheltersError(null);
    try {
      const res = await fetch(`${API_URL}/api/admin/shelters`, { headers: authHeader() });
      if (!res.ok) throw new Error(`${tr('ui.unableToLoadSheltersHttp')} ${res.status})`);
      const data = await res.json();
      if (seq === reads.current.shelters) setShelters(Array.isArray(data) ? data : []);
    } catch (err) {
      if (seq !== reads.current.shelters) return;
      setShelters([]);
      setSheltersError(err.message || 'Unable to load shelters.');
    } finally {
      if (seq === reads.current.shelters) setSheltersLoading(false);
    }
  }, [tr]);

  const updateShelter = async (shelterId, patch) => {
    setShelterSavingId(shelterId);
    setSheltersError(null);
    try {
      const res = await fetch(`${API_URL}/api/admin/shelters/${shelterId}`, {
        method: 'PUT',
        headers: authHeader(),
        body: JSON.stringify(patch),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || `${tr('ui.shelterUpdateFailedHttp')} ${res.status})`);
      setShelters((prev) => prev.map((s) => (s.id === shelterId ? body : s)));
      loadShelters();
      showToast('Shelter updated.', 'success');
    } catch (err) {
      setSheltersError(err.message || 'Failed to update shelter.');
      showToast(err.message || 'Failed to update shelter.', 'error');
    } finally {
      setShelterSavingId(null);
    }
  };

  const loadPendingResponders = useCallback(async () => {
    const seq = ++reads.current.pending;
    setPendingLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/users/pending`, { headers: authHeader() });
      if (!res.ok) throw new Error(`${tr('ui.unableToLoadPendingRespondersHttp')} ${res.status})`);
      const data = await res.json();
      if (seq === reads.current.pending) setPendingResponders(Array.isArray(data) ? data : []);
    } catch (err) {
      if (seq !== reads.current.pending) return;
      setPendingResponders([]);
      showToast(err.message || 'Unable to load pending responders.', 'error');
    } finally {
      if (seq === reads.current.pending) setPendingLoading(false);
    }
  }, [tr, showToast]);

  useEffect(() => {
    if (activeTab === 'alerts') loadAlerts();
    if (activeTab === 'pending') loadPendingResponders();
    if (activeTab === 'rescue') loadRescue();
    if (activeTab === 'sos') loadSos();
    if (activeTab === 'shelters') loadShelters();
  }, [activeTab, loadPendingResponders, loadRescue, loadSos, loadShelters]);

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
      showToast(err.message || 'Failed to approve responder.', 'error');
    }
  };

  const rejectResponder = async (userId) => {
    if (!confirm(tr('ui.rejectThisResponderAccountThisWillDeactivate'))) return;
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
      showToast(err.message || 'Failed to reject responder.', 'error');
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
      showToast(`${tr('ui.roleUpdatedTo')} ${tr(newRole)}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update role.', 'error');
    } finally {
      setConfirmRole(null);
    }
  };

  const setUserActive = async (userId, isActive) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${userId}/active?is_active=${isActive}`, {
        method: 'PUT',
        headers: authHeader(),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.detail || 'Active status update failed');
      setUsers((prev) => prev.map((u) => u.id === userId ? body : u));
      showToast(isActive ? 'User activated.' : 'User deactivated.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update user status.', 'error');
    }
  };

  const deleteAlert = async (alertId) => {
    if (!confirm(tr('ui.deleteThisAlertThisCannotBeUndone'))) return;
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
    expires_at: a.expires_at,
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
    if (!String(data.lat).trim() || !Number.isFinite(lat) || lat < -90 || lat > 90) errors.lat = 'Valid latitude is required';
    if (!String(data.lng).trim() || !Number.isFinite(lng) || lng < -180 || lng > 180) errors.lng = 'Valid longitude is required';
    if (data.onset_time && isNaN(new Date(data.onset_time).getTime())) errors.onset_time = 'Valid start time is required';
    if (data.expires_at && isNaN(new Date(data.expires_at).getTime())) errors.expires_at = 'Valid expiry time is required';
    if (data.expires_at && new Date(data.expires_at) <= new Date(data.onset_time || Date.now())) {
      errors.expires_at = 'End time must be after start time.';
    }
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
        onset_time: new Date(alertForm.onset_time || Date.now()).toISOString(),
        expires_at: alertForm.expires_at ? new Date(alertForm.expires_at).toISOString() : null,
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
      setAlertFormErrors({ _submit: detail });
      showToast('Failed to save alert.', 'error');
    } finally {
      setAlertSaving(false);
    }
  };

  const openCreateAlert = () => {
    setEditingAlert(null);
    setAlertForm({
      disaster_type: 'flood', severity: 'moderate', location_name: '', lat: '', lng: '',
      onset_time: localInputValue(new Date()), expires_at: '', description: '',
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
      onset_time: localInputValue(a.onsetTime),
      expires_at: localInputValue(a.expires_at),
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
    { label: 'Open SOS',   value: stats.active_sos ?? 0,                       color: 'text-red-400',    bg: 'bg-red-900/20 border-red-800/50' },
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
          <p className="text-sm text-rs-text-3">{tr('ui.loadingAdminConsole')}</p>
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

      {/* Alert create / edit modal */}
      {alertCreateOpen && (
        <div className="modal-overlay" onClick={closeAlertModal}>
          <div className="modal max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-rajdhani font-bold text-lg text-rs-text">
                {editingAlert ? tr('ui.editAlert') : tr('ui.createAlert')}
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
                  <label className="label">{tr('ui.disasterType')}</label>
                  <select
                    value={alertForm.disaster_type}
                    onChange={(e) => setAlertForm({ ...alertForm, disaster_type: e.target.value })}
                    className="select"
                  >
                    {DISASTER_TYPES.map((t) => (
                      <option key={t} value={t}>{tr(t.charAt(0).toUpperCase() + t.slice(1))}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">{tr('core.severity')}</label>
                  <select
                    value={alertForm.severity}
                    onChange={(e) => setAlertForm({ ...alertForm, severity: e.target.value })}
                    className="select"
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>{tr(s.charAt(0).toUpperCase() + s.slice(1))}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">{tr('ui.locationName')}</label>
                <input
                  type="text"
                  value={alertForm.location_name}
                  onChange={(e) => setAlertForm({ ...alertForm, location_name: e.target.value })}
                  className={`input ${alertFormErrors.location_name ? 'border-red-500' : ''}`} />
                {alertFormErrors.location_name && <p className="text-xs text-red-400 mt-1">{tr(alertFormErrors.location_name)}</p>}
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">{tr('ui.latitude')}</label>
                  <input
                    type="number"
                    value={alertForm.lat}
                    onChange={(e) => setAlertForm({ ...alertForm, lat: e.target.value })}
                    className={`input ${alertFormErrors.lat ? 'border-red-500' : ''}`} />
                </div>
                <div>
                  <label className="label">{tr('ui.longitude')}</label>
                  <input
                    type="number"
                    value={alertForm.lng}
                    onChange={(e) => setAlertForm({ ...alertForm, lng: e.target.value })}
                    className={`input ${alertFormErrors.lng ? 'border-red-500' : ''}`} />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">{tr('ui.startTime')}</label>
                  <input
                    type="datetime-local"
                    value={alertForm.onset_time}
                    onChange={(e) => setAlertForm({ ...alertForm, onset_time: e.target.value })}
                    className={`input ${alertFormErrors.onset_time ? 'border-red-500' : ''}`} />
                </div>
                <div>
                  <label className="label">{tr('ui.expiresAtOptional')}</label>
                  <input
                    type="datetime-local"
                    value={alertForm.expires_at}
                    onChange={(e) => setAlertForm({ ...alertForm, expires_at: e.target.value })}
                    className="input" />
                </div>
              </div>
              <div>
                <label className="label">{tr('ui.description')}</label>
                <textarea
                  value={alertForm.description}
                  onChange={(e) => setAlertForm({ ...alertForm, description: e.target.value })}
                  rows={2}
                  className="input" />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">{tr('core.source')}</label>
                  <input
                    type="text"
                    value={alertForm.source}
                    onChange={(e) => setAlertForm({ ...alertForm, source: e.target.value })}
                    className="input" />
                </div>
                <div>
                  <label className="label">{tr('ui.status2')}</label>
                  <select
                    value={alertForm.status}
                    onChange={(e) => setAlertForm({ ...alertForm, status: e.target.value })}
                    className="select"
                  >
                    {ALERT_STATUSES.map((s) => (
                      <option key={s} value={s}>{tr(s.charAt(0).toUpperCase() + s.slice(1))}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">{tr('ui.affectedPopulationOptional')}</label>
                <input
                  type="number"
                  value={alertForm.affected_population}
                  onChange={(e) => setAlertForm({ ...alertForm, affected_population: e.target.value })}
                  className={`input ${alertFormErrors.affected_population ? 'border-red-500' : ''}`} />
                {alertFormErrors.affected_population && (
                  <p className="text-xs text-red-400 mt-1">{tr(alertFormErrors.affected_population)}</p>
                )}
              </div>
              {['lat', 'lng', 'onset_time', 'expires_at'].map(key => alertFormErrors[key] &&
                <p key={key} role="alert" className="text-xs text-red-400">{tr(alertFormErrors[key])}</p>)}
              {alertFormErrors._submit && (
                <p className="text-xs text-red-400">{tr(alertFormErrors._submit)}</p>
              )}
              <div className="flex justify-end gap-3 pt-3 border-t border-rs-border">
                <button type="button" onClick={closeAlertModal} className="btn btn-secondary btn-sm">
                  {tr('core.cancel')}
                </button>
                <button type="submit" disabled={alertSaving} className="btn btn-primary btn-sm">
                  {alertSaving ? tr('ui.saving') : editingAlert ? tr('ui.updateAlert') : tr('ui.createAlert')}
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
            <h3 className="font-rajdhani font-bold text-lg text-rs-text mb-2">{tr('ui.confirmRoleChange')}</h3>
            <p className="text-sm text-rs-text-3 mb-4">
              {tr('ui.changeThisUserSRoleTo')} <strong className="text-rs-text">{tr(confirmRole.newRole)}</strong>{tr('ui.thisAffectsTheirPlatformAccessImmediately')}
            </p>
            <div className="flex gap-3">
              <button onClick={() => setRole(confirmRole.userId, confirmRole.newRole)} className="btn btn-primary flex-1">{tr('ui.confirm')}</button>
              <button onClick={() => setConfirmRole(null)} className="btn btn-secondary flex-1">{tr('core.cancel')}</button>
            </div>
          </div>
        </div>
      )}

      <div className="page-inner">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="badge badge-critical bg-purple-100 text-purple-700 border-purple-200">{tr('ui.admin')}</span>
            </div>
            <h1 className="page-title">{tr('core.admin')}</h1>
            <p className="page-subtitle">{tr('ui.platformManagementUserRolesAlertsAndAudit')}</p>
          </div>
          <button onClick={load} className="btn btn-secondary btn-sm flex-shrink-0 self-start sm:self-auto">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            {tr('ui.refresh')}
          </button>
        </div>

        {error && (
          <div className="alert-banner-critical mb-4">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="flex-1">{tr(error)}</span>
            <button onClick={load} className="btn btn-sm bg-red-600 text-white hover:bg-red-700">{tr('ui.retry')}</button>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 mb-6">
          {statCards.map((s) => (
            <div key={s.label} className={`stat-card border ${s.bg}`}>
              <span className={`stat-value text-xl ${s.color}`}>{s.value}</span>
              <span className="stat-label text-[10px]">{tr(s.label)}</span>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-rs-surface-2 rounded-lg border border-rs-border mb-4 w-fit flex-wrap">
          {['overview', 'users', 'pending', 'rescue', 'sos', 'alerts', 'shelters', 'audit'].map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all capitalize ${
                 activeTab === tab
                   ? 'bg-rs-blue text-white shadow-sm border border-rs-border'
                   : 'text-rs-text-3 hover:text-rs-text'
              }`}>
              {tr(tab)}
            </button>
          ))}
        </div>

        {/* Overview */}
        {activeTab === 'overview' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="card p-5">
              <h3 className="section-title">{tr('ui.roleDistribution')}</h3>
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
                        <span className="text-rs-text-2 font-medium">{tr(item.label)}</span>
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
              <h3 className="section-title">{tr('ui.sosOverview')}</h3>
              <div className="space-y-2">
                {[
                  { label: 'Open SOS',  value: stats.active_sos ?? 0, color: 'text-red-600' },
                  { label: 'Responding',  value: stats.responding_sos ?? 0, color: 'text-amber-600' },
                  { label: 'Resolved',    value: stats.resolved_sos ?? 0, color: 'text-green-600' },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                    <span className="text-sm text-rs-text-2">{tr(item.label)}</span>
                    <span className={`font-rajdhani font-bold text-lg ${item.color}`}>{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="section-title">{tr('core.quickActions')}</h3>
              <div className="space-y-2">
                <button onClick={() => setActiveTab('users')} className="btn btn-secondary w-full text-sm justify-start gap-3">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                  {tr('ui.manageUsers')}
                </button>
                <button onClick={() => setActiveTab('alerts')} className="btn btn-secondary w-full text-sm justify-start gap-3">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                  {tr('ui.manageAlerts')}
                </button>
                <button onClick={() => setActiveTab('audit')} className="btn btn-secondary w-full text-sm justify-start gap-3">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
                  {tr('ui.viewAuditLogs')}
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
                  <input type="text" placeholder={tr('ui.searchUsersByNameOrEmail')} value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)} className="input pl-9 text-sm" />
                </div>
                <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="select text-sm w-full sm:w-40">
                  <option value="all">{tr('ui.allRoles')}</option>
                  <option value="citizen">{tr('ui.citizen')}</option>
                  <option value="responder">{tr('ui.responder')}</option>
                  <option value="admin">{tr('ui.admin')}</option>
                </select>
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="table-wrapper border-0 rounded-none">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{tr('ui.user')}</th>
                      <th>{tr('core.contact')}</th>
                      <th>{tr('ui.role')}</th>
                      <th>{tr('ui.approval')}</th>
                      <th>{tr('ui.status2')}</th>
                      <th>{tr('ui.changeRole')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-rs-text-3">
                          {users.length === 0 ? tr('ui.noUsersFoundBackendMayBeUnavailable') : tr('ui.noUsersMatchYourSearch')}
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
                              <span className="font-medium text-rs-text">{u.name || tr('ui.unnamed')}</span>
                            </div>
                          </td>
                          <td className="text-rs-text-3 text-xs">{u.email || u.phone || '—'}</td>
                          <td>
                            <span className={`badge ${ROLE_BADGE[u.role] || 'badge-neutral'} capitalize`}>{tr(u.role)}</span>
                          </td>
                          <td>
                            {u.role === 'responder' ? (
                              u.is_rejected ? <span className="badge badge-critical text-xs">{tr('ui.rejected')}</span> : u.is_approved ? (
                                <span className="badge badge-safe text-xs">{tr('ui.approved')}</span>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="badge badge-warning text-xs">{tr('ui.pending')}</span>
                                  <div className="flex gap-1">
                                    <button
                                      onClick={() => approveResponder(u.id)}
                                      className="btn btn-xs bg-emerald-900/20 text-emerald-400 border border-emerald-800/50 hover:bg-emerald-800/30 px-2 py-1"
                                      title={tr('ui.approveResponder')}
                                    >
                                      {tr('ui.approve')}
                                    </button>
                                    <button
                                      onClick={() => rejectResponder(u.id)}
                                      className="btn btn-xs bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 px-2 py-1"
                                      title={tr('ui.rejectResponder')}
                                    >
                                      {tr('ui.reject')}
                                    </button>
                                  </div>
                                </div>
                              )
                            ) : (
                              <span className="text-rs-text-4 text-xs">—</span>
                            )}
                          </td>
                          <td>
                            <div className="flex items-center gap-2">
                              <span className={`badge text-[10px] ${u.is_active ? 'badge-safe' : 'badge-neutral'}`}>
                                {u.is_active ? tr('core.active') : tr('ui.inactive')}
                              </span>
                              <button
                                onClick={() => setUserActive(u.id, !u.is_active)}
                                disabled={u.id === user?.id || u.is_approved === false}
                                title={u.id === user?.id ? tr('ui.youCannotChangeYourOwnActiveStatus') : undefined}
                                className="btn btn-xs text-[10px] px-2 py-1 bg-rs-surface-2 border border-rs-border text-rs-text-3 hover:text-rs-text disabled:opacity-40"
                              >
                                {u.is_active ? tr('ui.deactivate') : tr('ui.activate')}
                              </button>
                            </div>
                          </td>
                          <td>
                            <select
                              value={u.role}
                              onChange={(e) => setConfirmRole({ userId: u.id, newRole: e.target.value })}
                              className="select text-xs py-1 w-32"
                               disabled={u.id === user?.id || u.is_approved === false}
                            >
                              <option value="citizen">{tr('ui.citizen')}</option>
                              <option value="responder">{tr('ui.responder')}</option>
                              <option value="admin">{tr('ui.admin')}</option>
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
                  <span className="text-xs text-rs-text-3">{tr('ui.showing')} {filteredUsers.length} {tr('ui.of')} {users.length} {tr('ui.users')}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Pending Responder Approvals */}
        {activeTab === 'pending' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="section-title mb-0">{tr('ui.pendingResponderApprovals')}{pendingResponders.length})</span>
              <button onClick={loadPendingResponders} disabled={pendingLoading} className="btn btn-secondary btn-sm">
                {pendingLoading ? '…' : tr('ui.refresh')}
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
                  <p className="empty-state-title">{tr('ui.noPendingResponderApprovals')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.allResponderAccountsAreApprovedOrNone')}</p>
                </div>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="table-wrapper border-0 rounded-none">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{tr('ui.user')}</th>
                        <th>{tr('core.contact')}</th>
                        <th>{tr('ui.registered')}</th>
                        <th>{tr('ui.actions')}</th>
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
                              <span className="font-medium text-rs-text">{u.name || tr('ui.unnamed')}</span>
                            </div>
                          </td>
                          <td className="text-rs-text-3 text-xs">{u.email || u.phone || '—'}</td>
                          <td className="text-rs-text-4 text-xs">{u.created_at ? formatAbsoluteTime(u.created_at) : '—'}</td>
                          <td>
                            <div className="flex gap-2">
                              <button
                                onClick={() => approveResponder(u.id)}
                                className="btn btn-sm bg-emerald-900/20 text-emerald-400 border border-emerald-800/50 hover:bg-emerald-800/30 text-xs py-1 flex-1"
                              >
                                {tr('ui.approve')}
                              </button>
                              <button
                                onClick={() => rejectResponder(u.id)}
                                className="btn btn-sm bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 text-xs py-1 flex-1"
                              >
                                {tr('ui.reject')}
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

        {/* Rescue coordination */}
        {activeTab === 'rescue' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="section-title mb-0">{tr('ui.rescueTeams')}{rescueTeams.length})</span>
              <button onClick={loadRescue} disabled={rescueLoading} className="btn btn-secondary btn-sm">
                {rescueLoading ? tr('ui.loading') : tr('ui.refresh')}
              </button>
            </div>
            {rescueError && <div className="alert-banner-critical"><span>{tr(rescueError)}</span></div>}
            <div className="card overflow-hidden">
              <div className="table-wrapper border-0 rounded-none">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{tr('ui.team')}</th>
                      <th>{tr('ui.agency')}</th>
                      <th>{tr('core.members')}</th>
                      <th>{tr('ui.status2')}</th>
                      <th>{tr('ui.currentTask')}</th>
                      <th>{tr('core.location')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rescueTeams.length === 0 ? (
                      <tr><td colSpan={6} className="text-center py-8 text-rs-text-3">{rescueLoading ? tr('ui.loadingTeams') : tr('ui.noRescueTeamsRecorded')}</td></tr>
                    ) : rescueTeams.map((team) => (
                      <tr key={team.id}>
                        <td className="font-medium text-rs-text">{team.name}</td>
                        <td className="text-xs text-rs-text-3">{team.agency || '—'}</td>
                        <td className="text-xs text-rs-text-3">{team.members}</td>
                        <td>
                          <select
                            value={team.status}
                            disabled={!team}
                            onChange={(e) => updateTeamStatus(team.id, e.target.value)}
                            className="select text-xs py-1 w-32"
                            aria-label={`${tr('ui.statusFor')} ${team.name}`}
                          >
                            {['standby', 'active', 'en-route', 'off-duty'].map((st) => (
                              <option key={st} value={st}>{tr(st)}</option>
                            ))}
                          </select>
                        </td>
                        <td className="text-xs text-rs-text-3">{team.current_task || '—'}</td>
                        <td className="text-xs text-rs-text-4">
                          {team.lat != null && team.lng != null ? `${Number(team.lat).toFixed(3)}, ${Number(team.lng).toFixed(3)}` : tr('ui.noLiveFix')}
                          {team.stale ? ' (stale)' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="section-title">{tr('ui.assignResponderToTeam')}</h3>
              <form onSubmit={assignResponderToTeam} className="flex flex-col sm:flex-row gap-3">
                <select
                  value={assignResponderId}
                  onChange={(e) => setAssignResponderId(e.target.value)}
                  className="select text-sm flex-1"
                  aria-label={tr('ui.selectResponder')}
                >
                  <option value="">{tr('ui.selectResponder2')}</option>
                  {users.filter((u) => u.role === 'responder' && u.is_active !== false && u.is_approved !== false).map((u) => (
                    <option key={u.id} value={u.id}>{u.name || u.email || u.phone} ({tr('ui.identificationNumber')} {u.id})</option>
                  ))}
                </select>
                <select
                  value={assignTeamId}
                  onChange={(e) => setAssignTeamId(e.target.value)}
                  className="select text-sm flex-1"
                  aria-label={tr('ui.selectRescueTeam')}
                >
                  <option value="">{tr('ui.selectTeam')}</option>
                  {rescueTeams.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({tr('ui.identificationNumber')} {t.id})</option>
                  ))}
                </select>
                <button type="submit" className="btn btn-primary btn-sm">{tr('core.assign')}</button>
              </form>

              <h4 className="section-title mt-5">{tr('ui.currentAssignments')}{assignments.filter((a) => a.is_active).length})</h4>
              {assignments.filter((a) => a.is_active).length === 0 ? (
                <p className="text-xs text-rs-text-3">{tr('ui.noActiveResponderTeamAssignments')}</p>
              ) : (
                <div className="space-y-2 mt-2">
                  {assignments.filter((a) => a.is_active).map((a) => {
                    const responder = users.find((u) => u.id === a.responder_id);
                    const team = rescueTeams.find((t) => t.id === a.team_id);
                    return (
                      <div key={a.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                        <span className="text-xs text-rs-text-2">
                          {responder?.name || `${tr('ui.responder2')}${a.responder_id}`} → {team?.name || `${tr('ui.team2')}${a.team_id}`}
                        </span>
                        <button
                          onClick={() => revokeAssignment(a.responder_id, a.team_id)}
                          className="btn btn-sm bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 text-xs"
                        >
                          {tr('ui.revoke')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Active SOS monitoring */}
        {activeTab === 'sos' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="section-title mb-0">{tr('ui.activeSosRequests')}{activeSosList.length})</span>
              <button onClick={loadSos} disabled={sosLoading} className="btn btn-secondary btn-sm">
                {sosLoading ? tr('ui.loading') : tr('ui.refresh')}
              </button>
            </div>
            {sosError && <div className="alert-banner-critical"><span>{tr(sosError)}</span></div>}
            <div className="card overflow-hidden">
              <div className="table-wrapper border-0 rounded-none">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{tr('ui.incident')}</th>
                      <th>{tr('core.emergency')}</th>
                      <th>{tr('ui.priority')}</th>
                      <th>{tr('ui.status2')}</th>
                      <th>{tr('ui.claimedBy')}</th>
                      <th>{tr('core.location')}</th>
                      <th>{tr('ui.created')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeSosList.length === 0 ? (
                      <tr><td colSpan={7} className="text-center py-8 text-rs-text-3">{sosLoading ? tr('ui.loadingActiveSos') : tr('ui.noOpenIncidents')}</td></tr>
                    ) : activeSosList.map((sos) => (
                      <tr key={sos.id}>
                        <td className="font-mono text-xs text-rs-text">{sos.id}</td>
                        <td className="text-xs text-rs-text-2">{tr(sos.emergency_type || 'other')}</td>
                        <td className="text-xs text-rs-text-3">{sos.priority ?? '—'}</td>
                        <td><span className="pill text-[10px] capitalize">{tr(sos.status)}</span></td>
                        <td className="text-xs text-rs-text-3">{sos.claimed_by ? `#${sos.claimed_by}` : tr('ui.unclaimed')}</td>
                        <td className="text-xs text-rs-text-3">{sos.lat != null && sos.lng != null ? `${Number(sos.lat).toFixed(4)}, ${Number(sos.lng).toFixed(4)}` : '—'}</td>
                        <td className="text-xs text-rs-text-4">{sos.created_at ? formatAbsoluteTime(sos.created_at) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-xs text-rs-text-3">
              {tr('ui.monitoringIsReadOnlyHereRespondersClaim')}
            </p>
          </div>
        )}

        {/* Alerts */}
        {activeTab === 'alerts' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="section-title mb-0">{tr('ui.platformAlerts')}{alerts.length})</span>
              <div className="flex flex-wrap gap-2">
                <button onClick={openCreateAlert} disabled={alertsLoading} className="btn btn-primary btn-sm">
                  {alertsLoading ? '…' : tr('ui.createAlert')}
                </button>
                <button
                  onClick={syncOfficialAlerts}
                  disabled={officialSyncing}
                  className="btn btn-secondary btn-sm"
                  title={tr('ui.importCurrentOfficialNdmaSachetCapWarnings')}
                >
                  {officialSyncing ? tr('ui.syncing') : tr('ui.syncOfficialWarnings')}
                </button>
                <button onClick={loadAlerts} disabled={alertsLoading} className="btn btn-secondary btn-sm">
                  {alertsLoading ? '…' : tr('ui.refresh')}
                </button>
              </div>
            </div>

            {alertsError && (
              <div className="alert-banner-critical">
                <span>{tr(alertsError)}</span>
              </div>
            )}
            <p className="text-xs text-rs-text-3">
              {tr('ui.listsActiveAdministratorAlertsAndImportedOfficial')}
            </p>

            {alertsLoading ? (
              <div className="space-y-2">{[1,2,3].map((i) => <div key={i} className="skeleton h-20 rounded-lg" />)}</div>
            ) : alerts.length === 0 ? (
              <div className="card p-10">
                <div className="empty-state">
                  <p className="empty-state-title">{tr('ui.noAlerts')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.noAlertsExistInTheSystem')}</p>
                </div>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="table-wrapper border-0 rounded-none">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{tr('ui.alert')}</th>
                        <th>{tr('ui.type')}</th>
                        <th>{tr('core.severity')}</th>
                        <th>{tr('core.location')}</th>
                        <th>{tr('ui.created')}</th>
                        <th>{tr('ui.actions')}</th>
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
                            <td><span className="pill text-[10px] capitalize">{tr(a.type)}</span></td>
                            <td>
                              <span className={`badge text-xs ${
                                a.severity === 'critical' ? 'badge-critical' :
                                a.severity === 'high' ? 'badge-high' : 'badge-moderate'
                              } capitalize`}>{tr(a.severity)}</span>
                            </td>
                            <td className="text-rs-text-3 text-xs">{a.location}</td>
                            <td className="text-rs-text-4 text-xs">
                              <RelativeTime timestamp={a.created_at || a.onsetTime} />
                            </td>
                            <td>
                              {a.source === 'NDMA SACHET' ? <span>{tr('ui.officialReadOnly')}</span> : <>
                              <button onClick={() => openEditAlert(a)}
                                className="btn btn-sm bg-blue-900/20 text-rs-blue border border-blue-800/50 hover:bg-blue-800/30 text-xs">
                                {tr('core.edit')}
                              </button>
                              <button onClick={() => deleteAlert(a.id)}
                                className="btn btn-sm bg-red-900/20 text-red-400 border border-red-800/50 hover:bg-red-800/30 text-xs ml-1">
                                {tr('core.delete')}
                              </button>
                              </>}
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

        {/* Shelter directory / operations */}
        {activeTab === 'shelters' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="section-title mb-0">{tr('ui.shelterDirectory')}{shelters.length})</span>
              <button onClick={loadShelters} disabled={sheltersLoading} className="btn btn-secondary btn-sm">
                {sheltersLoading ? tr('ui.loading') : tr('ui.refresh')}
              </button>
            </div>
            {sheltersError && <div className="alert-banner-critical"><span>{tr(sheltersError)}</span></div>}
            <div className="card overflow-hidden">
              <div className="table-wrapper border-0 rounded-none">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{tr('ui.shelter')}</th>
                      <th>{tr('ui.address')}</th>
                      <th>{tr('ui.status2')}</th>
                      <th>{tr('ui.occupancyCapacity')}</th>
                      <th>{tr('core.contact')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shelters.length === 0 ? (
                      <tr><td colSpan={5} className="text-center py-8 text-rs-text-3">{sheltersLoading ? tr('ui.loadingShelters') : tr('ui.noSheltersRecorded')}</td></tr>
                    ) : shelters.map((sh) => (
                      <tr key={sh.id}>
                        <td className="font-medium text-rs-text text-sm">{sh.name}</td>
                        <td className="text-xs text-rs-text-3">{sh.address}</td>
                        <td>
                          <select
                            value={sh.status}
                            disabled={shelterSavingId === sh.id}
                            onChange={(e) => updateShelter(sh.id, { status: e.target.value })}
                            className="select text-xs py-1 w-32"
                            aria-label={`${tr('ui.shelterStatusFor')} ${sh.name}`}
                          >
                            {['open', 'full', 'closed', 'maintenance'].map((st) => (
                              <option key={st} value={st}>{tr(st)}</option>
                            ))}
                          </select>
                        </td>
                        <td className="text-xs text-rs-text-2">
                          {sh.occupancy} / {sh.capacity}
                        </td>
                        <td className="text-xs text-rs-text-3">{sh.contact || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Audit Logs */}
        {activeTab === 'audit' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="section-title mb-0">{tr('ui.auditLog')}{audit.length} {tr('ui.entries')}</span>
            </div>

            {audit.length === 0 ? (
              <div className="card p-10">
                <div className="empty-state">
                  <p className="empty-state-title">{tr('ui.noAuditRecords')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.auditLogsWillAppearHereAsActions')}</p>
                </div>
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="table-wrapper border-0 rounded-none">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{tr('ui.action')}</th>
                        <th>{tr('ui.role')}</th>
                        <th>{tr('ui.entity')}</th>
                        <th>{tr('ui.details')}</th>
                        <th>{tr('ui.time')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.slice(0, 100).map((log) => (
                        <tr key={log.id}>
                          <td>
                            <span className="font-mono text-xs text-rs-text font-medium">{tr(log.action)}</span>
                          </td>
                          <td>
                            {log.user_role && (
                              <span className={`badge text-[10px] ${ROLE_BADGE[log.user_role] || 'badge-neutral'} capitalize`}>
                                {tr(log.user_role)}
                              </span>
                            )}
                          </td>
                          <td className="text-xs text-rs-text-3">
                            {log.entity_type && <span className="pill text-[10px]">{tr(log.entity_type)}</span>}
                          </td>
                          <td className="text-xs text-rs-text-3 max-w-[200px]">
                            <span className="truncate block">{log.details || '—'}</span>
                          </td>
                          <td className="text-xs text-rs-text-4 whitespace-nowrap">
                            {log.created_at ? formatAbsoluteTime(log.created_at, { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {audit.length > 100 && (
                  <div className="px-4 py-3 bg-rs-surface-2 border-t border-rs-border">
                    <span className="text-xs text-rs-text-3">{tr('ui.showing100Of')} {audit.length} {tr('ui.entries2')}</span>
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
