import { useTranslation } from '../../hooks/useTranslation';
import { locate } from '../../utils/location';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import {
  fetchMyFamily,
  createFamilyGroup,
  joinFamilyGroup,
  fetchFamilyGroup,
  leaveFamilyGroup,
  removeFamilyMember,
  submitCheckIn,
  transferOwnership,
  deleteFamilyGroup,
  fetchMessages,
  sendMessage,
} from '../../services/familyService';
import RelativeTime from '../../components/RelativeTime/RelativeTime';

const STATUS_CONFIG = {
  safe:     { label: 'Safe',    cls: 'badge-safe',     dot: 'bg-green-500' },
  'at-risk':{ label: 'At Risk', cls: 'badge-warning',  dot: 'bg-amber-400' },
  sos:      { label: 'SOS',     cls: 'badge-critical', dot: 'bg-red-600 animate-pulse' },
};

export default function Family() {
  const tr = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);

  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  const [view, setView] = useState('setup');
  const [joinCode, setJoinCode] = useState('');
  const [groupName, setGroupName] = useState('');
  const [group, setGroup] = useState(null);
  const [myMember, setMyMember] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const messageEndRef = useRef(null);
  const messageRead = useRef(0);
  const memberRead = useRef(0);
  const currentGroup = useRef(null);
  const invalidateReads = useCallback(() => {
    messageRead.current++;
    memberRead.current++;
    currentGroup.current = null;
  }, []);

  const scrollToBottom = () => {
    if (messageEndRef.current) {
      messageEndRef.current.scrollIntoView?.({ behavior: 'smooth' });
    }
  };

  const loadMessages = useCallback(async (groupId, initial = false) => {
    if (!groupId) return;
    if (initial) setMessagesLoading(true);
    const request = ++messageRead.current;
    try {
      const data = await fetchMessages(groupId);
      if (request === messageRead.current && Array.isArray(data)) setMessages(data);
    } catch {
      // Keep the last successfully loaded messages; do not fabricate any.
    } finally {
      if (request === messageRead.current) setMessagesLoading(false);
    }
  }, []);

  const loadMyFamily = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMyFamily();
      if (data.is_member && data.group) {
        setGroup(data.group);
        setMyMember(data.member);
        setMembers(data.members || []);
        setMessages([]);
        setView('group');
        loadMessages(data.group.id, true);
      } else {
        setGroup(null);
        setMyMember(null);
        setMembers([]);
        setView('setup');
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load family information.');
    } finally {
      setLoading(false);
    }
  }, [loadMessages]);

  // Keep the effect callback current without making loadMyFamily a dependency of
  // the mount effect. loadMyFamily is recreated whenever loadMessages (and thus
  // group) changes, so putting it directly in the effect deps would retrigger
  // the effect on every group change — causing a refetch loop and duplicate
  // API requests. A ref lets the effect always call the latest callback while
  // only resubscribing on auth-state changes.
  const loadMyFamilyRef = useRef(loadMyFamily);
  useEffect(() => {
    loadMyFamilyRef.current = loadMyFamily;
  }, [loadMyFamily]);

  const showSuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated && !isPreview) { navigate('/login'); return; }
    loadMyFamilyRef.current();
  }, [isAuthenticated, isAuthLoading, navigate, isPreview]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const data = await createFamilyGroup({ name: groupName || 'My Family' });
      setGroup(data);
      setMyMember(data.members && data.members[0] ? data.members[0] : null);
      setMembers(data.members || []);
      setMessages([]);
      setView('group');
      showSuccess(`${tr('ui.createdGroup')}: ${data.name}`);
      loadMessages(data.id, true);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create group.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!joinCode) { setError('Enter a group code.'); return; }
    setError('');
    setJoining(true);
    try {
      const data = await joinFamilyGroup({ code: joinCode.toUpperCase(), member_name: user?.name || 'Member' });
      // Re-read authoritative membership after join so the joiner (not the
      // creator) is identified as myMember for check-ins and ownership.
      let joinedGroup = null;
      let joinedMember = null;
      let joinedMembers = [];
      try {
        const mine = await fetchMyFamily();
        if (mine?.is_member && mine.group) {
          joinedGroup = mine.group;
          joinedMember = mine.member || null;
          joinedMembers = mine.members || [];
        }
      } catch {
        // fall through to group detail fetch below
      }
      if (!joinedGroup) {
        const grp = await fetchFamilyGroup(data.group_id);
        joinedGroup = grp.group || grp;
        joinedMembers = grp.members || [];
        joinedMember = grp.member || joinedMembers.find((m) => m.user_id === user?.id) || null;
      }
      setGroup(joinedGroup);
      setMyMember(joinedMember);
      setMembers(joinedMembers);
      setMessages([]);
      setJoinCode('');
      setView('group');
      showSuccess('Joined family group successfully!');
      loadMessages(joinedGroup.id, true);
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid group code. Please check and retry.');
    } finally {
      setJoining(false);
    }
  };

  const refreshMembership = async (groupId) => {
    const request = ++memberRead.current;
    const mine = await fetchMyFamily();
    if (request !== memberRead.current) return;
    if (mine?.is_member && mine.group && mine.group.id === groupId) {
      setGroup(mine.group);
      setMyMember(mine.member || null);
      setMembers(mine.members || []);
    } else if (mine?.is_member === false || mine?.group?.id !== groupId) {
      messageRead.current++;
      setGroup(null);
      setMyMember(null);
      setMembers([]);
      setMessages([]);
      setMessageText('');
      setConsentGiven(false);
      setView('setup');
    }
  };

  const handleCheckIn = async () => {
    if (!group || !myMember) return;
    setLoading(true);
    setError('');
    try {
      const payload = {
        group_id: group.id,
        member_id: myMember.id,
        status: 'safe',
        share_location: consentGiven,
        location_sharing_consent: consentGiven,
      };
      if (consentGiven) {
        try {
          const pos = await locate();
          payload.lat = pos.lat;
          payload.lng = pos.lng;
        } catch (geoErr) {
          payload.share_location = false;
          payload.location_sharing_consent = false;
          setError(`${tr('ui.locationUnavailable')} ${tr(geoErr.message)} ${tr('ui.checkedInWithoutSharingLocation')}`);
        }
      }
      const result = await submitCheckIn(payload);
      showSuccess(
        result?.location_shared
          ? 'Check-in sent! Your family knows you are safe and can see your shared location.'
          : 'Check-in sent! Your family knows you are safe. Location was not shared.'
      );
      await refreshMembership(group.id);
    } catch (err) {
      setError(err.response?.data?.detail || 'Check-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRevokeLocation = async () => {
    if (!group || !myMember) return;
    setLoading(true);
    setError('');
    try {
      await submitCheckIn({
        group_id: group.id,
        member_id: myMember.id,
        status: myMember.status || 'safe',
        share_location: false,
        location_sharing_consent: false,
      });
      setConsentGiven(false);
      showSuccess('Location sharing revoked.');
      await refreshMembership(group.id);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to revoke location sharing.');
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (!group) return;
    setLoading(true);
    try {
      await leaveFamilyGroup(group.id);
      showSuccess('Left the family group.');
      setView('setup');
      setGroup(null);
      setMyMember(null);
      setMembers([]);
      setMessages([]);
      setMessageText('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to leave group.');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveMember = async (memberId, memberName) => {
    if (!group) return;
    if (!confirm(tr('ui.remove') + ' ' + memberName + ' ' + tr('ui.fromTheGroupThisActionCannotBe'))) return;
    setLoading(true);
    try {
      await removeFamilyMember(group.id, memberId);
      showSuccess(`${memberName} ${tr('ui.removedFromGroup')}`);
      await refreshMembership(group.id);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to remove member.');
    } finally {
      setLoading(false);
    }
  };

  const handleTransferOwnership = async (newOwnerUserId) => {
    if (!group) return;
    if (!confirm(tr('ui.transferFamilyOwnershipToThisMemberThis'))) return;
    setLoading(true);
    try {
      await transferOwnership(group.id, newOwnerUserId);
      showSuccess('Ownership transferred.');
      await refreshMembership(group.id);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to transfer ownership.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteFamily = async () => {
    if (!group) return;
    if (!confirm(tr('ui.deleteThisFamilyGroupAllMembersWill'))) return;
    if (window.prompt(tr('ui.typeDeleteToConfirmPermanentDeletionOf') + ' DELETE') !== 'DELETE') return;
    setLoading(true);
    try {
      await deleteFamilyGroup(group.id);
      showSuccess('Family group deleted.');
      setView('setup');
      setGroup(null);
      setMyMember(null);
      setMembers([]);
      setMessages([]);
      setMessageText('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to delete group.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageText.trim() || !group || sendingMessage) return;
    setSendingMessage(true);
    const text = messageText.trim();
    setMessageText('');
    try {
      const sent = await sendMessage(group.id, text);
      if (currentGroup.current !== group.id) return;
      messageRead.current++;
      setMessagesLoading(false);
      setMessages((prev) => prev.some(m => m.id === sent.id) ? prev : [...prev, sent]);
      scrollToBottom();
    } catch {
      if (currentGroup.current !== group.id) return;
      setMessageText(draft => draft || text);
      setError('Failed to send message. Please try again.');
    } finally {
      setSendingMessage(false);
    }
  };

  const latestMessageId = messages.at(-1)?.id;
  useEffect(() => {
    if (latestMessageId) scrollToBottom();
  }, [latestMessageId]);

  // Poll chat while the group view is open so messages from other members
  // appear without a reload; also refresh member check-in status periodically.
  useEffect(() => {
    if (!group?.id || view !== 'group') return undefined;
    const groupId = group.id;
    currentGroup.current = groupId;
    const msgTimer = setInterval(() => loadMessages(groupId), 5000);
    const memberTimer = setInterval(() => {
      refreshMembership(groupId).catch(() => {});
    }, 15000);
    return () => {
      invalidateReads();
      clearInterval(msgTimer);
      clearInterval(memberTimer);
    };
  }, [group?.id, view, loadMessages, invalidateReads]);

  if (isAuthLoading) return null;

  const isOwner = group && group.created_by === user?.id;

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner">
        <div className="mb-6">
          <h1 className="page-title">{tr('ui.familySafety')}</h1>
          <p className="page-subtitle">{tr('ui.keepYourFamilyConnectedAndInformedDuring')}</p>
        </div>

        {successMsg && (
          <div className="alert-banner-success mb-4 animate-fade-in">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {tr(successMsg)}
          </div>
        )}

        {error && (
          <div className="alert-banner-critical mb-4 animate-fade-in">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="flex-1">{tr(error)}</span>
            <button onClick={() => setError('')} className="text-red-500 hover:text-red-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {view === 'setup' ? (
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="card p-5 border-blue-800/50 bg-blue-900/20">
              <h3 className="text-xs font-bold uppercase tracking-wide text-rs-blue mb-2">{tr('ui.privacyLocationSharing')}</h3>
              <p className="text-sm text-rs-text-3">
                {tr('ui.locationSharingIs')} <strong>{tr('ui.optInAndConsentBased')}</strong>{tr('ui.yourLocationIsOnlySharedWithYour')}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="card p-5">
                <h2 className="font-rajdhani font-bold text-lg text-rs-text mb-1">{tr('ui.createAGroup')}</h2>
                <p className="text-sm text-rs-text-3 mb-4">{tr('ui.startAFamilySafetyGroupAndInvite')}</p>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="label" htmlFor="group-name">{tr('ui.groupName')}</label>
                    <input id="group-name" type="text" value={groupName} onChange={(e) => setGroupName(e.target.value)}
                      placeholder={tr('ui.groupName')} className="input" />
                  </div>
                  <button type="submit" disabled={creating || loading} className="btn btn-primary w-full">
                    {creating ? tr('ui.creating') : tr('ui.createGroup')}
                  </button>
                </form>
              </div>

              <div className="card p-5">
                <h2 className="font-rajdhani font-bold text-lg text-rs-text mb-1">{tr('ui.joinAGroup')}</h2>
                <p className="text-sm text-rs-text-3 mb-4">{tr('ui.enterThe8CharacterCodeSharedBy')}</p>
                <form onSubmit={handleJoin} className="space-y-3">
                  <div>
                    <label className="label" htmlFor="join-code">{tr('ui.n8CharacterGroupCode')}</label>
                    <input id="join-code" type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ABC123XY" maxLength={8} className="input tracking-widest uppercase font-mono text-center" />
                  </div>
                  <button type="submit" disabled={joining || loading || !joinCode} className="btn btn-secondary w-full">
                    {joining ? tr('ui.joining') : tr('ui.joinGroup')}
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-rajdhani font-bold text-xl text-rs-text">{group && group.name || tr('ui.myFamily')}</h2>
                  {group && group.join_code && (
                    <div className="mt-2 flex items-center gap-2">
                      <p className="text-xs text-rs-text-3">{tr('ui.groupCode')}</p>
                      <span className="font-mono font-bold text-rs-blue tracking-widest bg-rs-surface-2 px-2 py-0.5 rounded border border-rs-border">
                        {group.join_code}
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(group.join_code).then(() => {
                            showSuccess('Group code copied to clipboard.');
                          });
                        }}
                        className="btn btn-ghost btn-sm text-xs"
                        title={tr('ui.copyCode')}
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                        </svg>
                      </button>
                      <span className="text-rs-text-4 text-xs ml-2">{tr('ui.shareWithFamilyMembers')}</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isOwner && members.length > 1 && (
                    <button
                      onClick={handleLeaveGroup}
                      className="btn btn-ghost btn-sm text-amber-400 hover:bg-amber-900/20"
                    >
                      {tr('ui.leaveGroup')}
                    </button>
                  )}
                  {!isOwner && (
                    <button
                      onClick={handleLeaveGroup}
                      className="btn btn-ghost btn-sm"
                    >
                      {tr('ui.leaveGroup')}
                    </button>
                  )}
                  {isOwner && (
                    <button
                      onClick={handleDeleteFamily}
                      className="btn btn-ghost btn-sm text-red-400 hover:bg-red-900/20"
                    >
                      {tr('ui.deleteFamily')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between mb-2">
                <h3 className="section-title mb-0">{tr('ui.yourCheckIn')}</h3>
                {myMember?.last_checkin && (
                  <span className="text-xs text-rs-text-3">
                    {tr('ui.lastCheckIn')} <RelativeTime timestamp={myMember.last_checkin} emptyText={tr('ui.never')} />
                  </span>
                )}
              </div>
              {myMember?.last_checkin && (
                <div className="alert-banner-success mb-3">
                  <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="font-semibold">
                    {tr('ui.checkedInAs')} {tr(STATUS_CONFIG[myMember.status]?.label || myMember.status || 'Safe')}.
                  </span>
                </div>
              )}
              <div className="space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded border-rs-border text-rs-blue focus:ring-rs-blue" />
                  <span className="text-sm text-rs-text-2">
                    {tr('ui.iConsentToSharingMyGpsLocation')}
                  </span>
                </label>
                <button onClick={handleCheckIn} disabled={loading}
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
                  {tr('ui.iAmSafeCheckIn')}
                </button>
                {myMember?.location_sharing_consent && (
                  <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-emerald-900/20 border border-emerald-800/50">
                    <span className="text-xs text-emerald-400">
                      {myMember.lat != null && myMember.lng != null
                        ? `${tr('ui.locationShared')}${myMember.location_name ? ' · ' + myMember.location_name : ''}`
                        : tr('ui.consentActiveLocationNotSharedYet')}
                    </span>
                    <button
                      onClick={handleRevokeLocation}
                      disabled={loading}
                      className="btn btn-ghost btn-sm text-xs text-red-400 hover:bg-red-900/20"
                    >
                      {tr('ui.revokeLocation')}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="card p-5">
              <h3 className="section-title">{tr('ui.familyMembers')}{members.length})</h3>
              {members.length === 0 ? (
                <div className="empty-state py-6">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <p className="empty-state-title">{tr('ui.noMembersYet')}</p>
                  <p className="empty-state-desc text-xs">{tr('ui.shareTheGroupCodeWithFamilyMembers')}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {members.map((member) => {
                    const statusCfg = STATUS_CONFIG[member.status] || STATUS_CONFIG.safe;
                    const isSelf = member.user_id === user?.id;
                    return (
                      <div key={member.id} className="flex items-center gap-3 p-3 rounded-lg bg-rs-surface-2 border border-rs-border">
                        <div className="w-8 h-8 rounded-full bg-rs-blue text-white flex items-center justify-center text-sm font-bold uppercase flex-shrink-0">
                          {member && member.name && member.name[0] || 'M'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-sm text-rs-text">{member && member.name || tr('ui.member')}</p>
                            {isSelf && <span className="badge bg-blue-900/30 text-blue-400 text-[10px]">{tr('ui.you')}</span>}
                            {group && member && group.created_by != null && member.user_id === group.created_by && (
                              <span className="badge bg-emerald-900/30 text-emerald-400 text-[10px]">{tr('ui.owner')}</span>
                            )}
                          </div>
                          <p className="text-xs text-rs-text-3">{tr('ui.lastCheckIn')} <RelativeTime timestamp={member && member.last_checkin} emptyText={tr('ui.never')} /></p>
                          {member && member.location_sharing_consent && member.lat != null && member.lng != null && (
                            <p className="text-xs text-emerald-400">
                              {tr('ui.locationShared2')} {member.location_name || tr('ui.live')}
                            </p>
                          )}
                          {member && member.location_sharing_consent && (member.lat == null || member.lng == null) && (
                            <p className="text-xs text-amber-400">
                              {tr('ui.consentGivenNoLocationYet')}
                            </p>
                          )}
                        </div>
                        <span className={`badge ${statusCfg.cls}`}>{tr(statusCfg.label)}</span>
                        {isOwner && !isSelf && member.user_id != null && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleTransferOwnership(member.user_id)}
                              disabled={loading}
                              className="btn btn-ghost btn-sm text-amber-400 hover:bg-amber-900/20 px-2 py-1"
                              title={tr('ui.transferOwnership')}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 4a2 2 0 012-2h6a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V4z" />
                              </svg>
                            </button>
                            <button
                              onClick={() => handleRemoveMember(member.id, member && member.name || 'Member')}
                              disabled={loading}
                              className="btn btn-ghost btn-sm text-red-400 hover:bg-red-900/20 px-2 py-1"
                              title={tr('ui.removeMember')}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="section-title">{tr('ui.familyChat')}</h3>
                <span className="text-xs text-rs-text-3">{tr('ui.messagesAreStoredOnTheServerAnd')}</span>
              </div>
              <div className="flex flex-col gap-2 h-64 overflow-y-auto border border-rs-border rounded-lg bg-rs-surface-2 p-3 mb-3">
                {messagesLoading && (
                  <div className="text-xs text-rs-text-4 text-center">{tr('ui.loadingMessages')}</div>
                )}
                {messages.length === 0 && !messagesLoading && (
                  <div className="text-xs text-rs-text-4 text-center">{tr('ui.noMessagesYetStartTheConversation')}</div>
                )}
                {messages.map((msg) => (
                  <div key={msg.id}
                    className={msg.sender_id === user?.id ? 'flex items-end gap-2' : 'flex items-start gap-2'}>
                    <div className={msg.sender_id === user?.id
                      ? 'bg-rs-blue text-white ml-auto p-2 rounded-lg max-w-[80%]'
                      : 'bg-rs-surface-2 text-rs-text mr-auto border border-rs-border p-2 rounded-lg max-w-[80%]'}>
                      <p className="text-xs text-sm leading-snug">{msg.message}</p>
                      <div className="flex items-center gap-1 mt-1">
                        <span className="text-[10px] font-medium">{msg.sender_name}</span>
                        <span className="text-[10px] text-rs-text-4">
                          <RelativeTime timestamp={msg.created_at} />
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={messageEndRef} />
              </div>
              <form onSubmit={handleSendMessage} className="flex gap-2">
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder={tr('ui.typeAMessage')}
                  className="flex-1 input"
                  disabled={!group || sendingMessage}
                />
                <button
                  type="submit"
                  disabled={!messageText.trim() || !group || sendingMessage}
                  className="btn btn-primary"
                >
                  {sendingMessage ? tr('ui.sending') : tr('ui.send')}
                </button>
              </form>
              {!group && (
                <p className="text-xs text-rs-text-4">{tr('ui.selectAFamilyGroupToChat')}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
