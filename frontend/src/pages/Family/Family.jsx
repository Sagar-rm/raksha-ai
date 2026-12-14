import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import {
  createFamilyGroup,
  joinFamilyGroup,
  submitCheckIn,
  fetchFamilyGroup,
  leaveFamilyGroup,
  removeFamilyMember,
} from '../../services/familyService';

const STATUS_CONFIG = {
  safe:     { label: 'Safe',    cls: 'badge-safe',     dot: 'bg-green-500' },
  'at-risk':{ label: 'At Risk', cls: 'badge-warning',  dot: 'bg-amber-400' },
  sos:      { label: 'SOS',     cls: 'badge-critical', dot: 'bg-red-600 animate-pulse' },
};

const getTimeAgo = (iso) => {
  if (!iso) return 'Never';
  const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return `${Math.floor(diff / 1440)}d ago`;
};

export default function Family() {
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);

  // Development-only preview: allow inspecting the family page without logging in.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  const [view, setView] = useState('setup'); // 'setup' | 'group'
  const [joinCode, setJoinCode] = useState('');
  const [groupName, setGroupName] = useState('');
  const [group, setGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [_checkInStatus, setCheckInStatus] = useState(null);
  const [consentGiven, setConsentGiven] = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) { navigate('/login'); return; }
  }, [isAuthenticated, isAuthLoading, navigate, isPreview]);

  const showSuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const data = await createFamilyGroup({ name: groupName || 'My Family' });
      setGroup(data);
      setMembers(data.members || []);
      setView('group');
      showSuccess(`Family group "${data.name}" created!`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create group.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    if (joinCode.length !== 8) { setError('Enter a valid 8-character code.'); return; }
    setError('');
    setJoining(true);
    try {
      const data = await joinFamilyGroup({ code: joinCode.toUpperCase(), member_name: user?.name || 'Member' });
      if (!data.already_member) {
        const grp = await fetchFamilyGroup(data.group_id);
        setGroup(grp);
        setMembers(grp.members || []);
      }
      setView('group');
      showSuccess('Joined family group successfully!');
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid group code. Please check and retry.');
    } finally {
      setJoining(false);
    }
  };

  const handleCheckIn = async () => {
    if (!group) return;
    if (!consentGiven) { setError('Please consent to location sharing before checking in.'); return; }
    const myMember = members.find((m) => m.user_id === user?.id);
    if (!myMember) { setError('You are not a member of this group.'); return; }
    setLoading(true);
    try {
      await submitCheckIn({ group_id: group.id, member_id: myMember.id, status: 'safe', share_location: consentGiven });
      setCheckedIn(true);
      setCheckInStatus('safe');
      showSuccess('Check-in sent! Your family knows you are safe.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Check-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (!group) return;
    setLoading(true);
    try {
      await leaveFamilyGroup(group.id);
      showSuccess('Left the group successfully');
      setView('setup');
      setGroup(null);
      setMembers([]);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to leave group.');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveMember = async (memberId, memberName) => {
    if (!group) return;
    if (!confirm(`Remove ${memberName} from the group? This action cannot be undone.`)) return;
    setLoading(true);
    try {
      await removeFamilyMember(group.id, memberId);
      showSuccess(`${memberName} removed from group`);
      // Refresh members
      const grp = await fetchFamilyGroup(group.id);
      setGroup(grp);
      setMembers(grp.members || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to remove member.');
    } finally {
      setLoading(false);
    }
  };

  if (isAuthLoading) return null;

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner">
        <div className="mb-6">
          <h1 className="page-title">Family Safety</h1>
          <p className="page-subtitle">Keep your family connected and informed during emergencies</p>
        </div>

        {/* Success toast */}
        {successMsg && (
          <div className="alert-banner-success mb-4 animate-fade-in">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {successMsg}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="alert-banner-critical mb-4 animate-fade-in">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="flex-1">{error}</span>
            <button onClick={() => setError('')} className="text-red-500 hover:text-red-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {view === 'setup' ? (
          <div className="max-w-2xl mx-auto space-y-4">
            {/* Privacy notice */}
            <div className="card p-5 border-blue-800/50 bg-blue-900/20">
              <h3 className="text-xs font-bold uppercase tracking-wide text-rs-blue mb-2">Privacy & Location Sharing</h3>
              <p className="text-sm text-rs-text-3">
                Location sharing is <strong>opt-in and consent-based</strong>. Your location is only shared with your family group members when you actively check in. You can revoke access at any time.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {/* Create group */}
              <div className="card p-5">
                <h2 className="font-rajdhani font-bold text-lg text-rs-text mb-1">Create a Group</h2>
                <p className="text-sm text-rs-text-3 mb-4">Start a family safety group and invite members with a 6-digit code.</p>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="label" htmlFor="group-name">Group name</label>
                    <input id="group-name" type="text" value={groupName} onChange={(e) => setGroupName(e.target.value)}
                      placeholder="e.g. Sharma Family" className="input" />
                  </div>
                  <button type="submit" disabled={creating} className="btn btn-primary w-full">
                    {creating ? 'Creating…' : 'Create Group'}
                  </button>
                </form>
              </div>

              {/* Join group */}
              <div className="card p-5">
                <h2 className="font-rajdhani font-bold text-lg text-rs-text mb-1">Join a Group</h2>
                <p className="text-sm text-rs-text-3 mb-4">Enter the 6-digit code shared by your family group admin.</p>
                <form onSubmit={handleJoin} className="space-y-3">
                  <div>
                    <label className="label" htmlFor="join-code">6-digit group code</label>
                    <input id="join-code" type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ABC123" maxLength={6} className="input tracking-widest uppercase font-mono text-center" />
                  </div>
                  <button type="submit" disabled={joining || joinCode.length !== 6} className="btn btn-secondary w-full">
                    {joining ? 'Joining…' : 'Join Group'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-4">
            {/* Group header */}
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-rajdhani font-bold text-xl text-rs-text">{group?.name || 'My Family'}</h2>
                  {group?.join_code && (
                    <p className="text-xs text-rs-text-3 mt-1">
                      Group code: <span className="font-mono font-bold text-rs-blue tracking-widest">{group.join_code}</span>
                      <span className="text-rs-text-4 ml-2">· Share this with family members</span>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {group?.created_by === user?.id && members.length > 1 && (
                    <button
                      onClick={() => {
                        if (confirm('Leave this group? Other members will remain. This action cannot be undone.')) {
                          handleLeaveGroup();
                        }
                      }}
                      className="btn btn-ghost btn-sm text-amber-400 hover:bg-amber-900/20"
                    >
                      Leave Group
                    </button>
                  )}
                  {group?.created_by !== user?.id && (
                    <button
                      onClick={() => {
                        if (confirm('Leave this group? This action cannot be undone.')) {
                          handleLeaveGroup();
                        }
                      }}
                      className="btn btn-ghost btn-sm"
                    >
                      Leave Group
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Check-in */}
            <div className="card p-5">
              <h3 className="section-title">Your Check-In</h3>
              {checkedIn ? (
                <div className="alert-banner-success">
                  <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="font-semibold">You are checked in as Safe.</span>
                  <span className="text-emerald-400 ml-1">Your family has been notified.</span>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-rs-border text-rs-blue focus:ring-rs-blue" />
                    <span className="text-sm text-rs-text-2">
                      I consent to sharing my location with family group members for this check-in.
                    </span>
                  </label>
                  <button onClick={handleCheckIn} disabled={loading || !consentGiven}
                    className="btn btn-primary w-full">
                    {loading ? (
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    )}
                    I Am Safe — Check In
                  </button>
                </div>
              )}
            </div>

            {/* Members */}
            <div className="card p-5">
              <h3 className="section-title">Family Members ({members.length})</h3>
              {members.length === 0 ? (
                <div className="empty-state py-6">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No members yet</p>
                  <p className="empty-state-desc text-xs">Share the group code with family members to get them to join.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {members.map((member, i) => {
                    const statusCfg = STATUS_CONFIG[member.status] || STATUS_CONFIG.safe;
                    const isSelf = member.user_id === user?.id;
                    const isCreator = group?.created_by === user?.id;
                    return (
                      <div key={member.id || i} className="flex items-center gap-3 p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                        <div className="w-8 h-8 rounded-full bg-rs-blue text-white flex items-center justify-center text-sm font-bold uppercase flex-shrink-0">
                          {member.name?.[0] || 'M'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-sm text-rs-text">{member.name || 'Member'}</p>
                            {isSelf && <span className="badge bg-blue-900/30 text-blue-400 text-[10px]">You</span>}
                            {isCreator && member.user_id === group?.created_by && !isSelf && (
                              <span className="badge bg-emerald-900/30 text-emerald-400 text-[10px]">Creator</span>
                            )}
                          </div>
                          <p className="text-xs text-rs-text-3">Last check-in: {getTimeAgo(member.last_checkin)}</p>
                        </div>
                        <span className={`badge ${statusCfg.cls}`}>{statusCfg.label}</span>
                        {isCreator && !isSelf && (
                          <button
                            onClick={() => handleRemoveMember(member.id, member.name || 'Member')}
                            disabled={loading}
                            className="btn btn-ghost btn-sm text-red-400 hover:bg-red-900/20 px-2 py-1"
                            title="Remove member"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Chat Notice */}
            <div className="card p-4 border-amber-800/50 bg-amber-900/20">
              <p className="text-xs text-amber-400">
                <strong>Note:</strong> Family chat is device-local only and is not synced across devices or stored on the server. For reliable communication during emergencies, use phone calls or SMS.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
