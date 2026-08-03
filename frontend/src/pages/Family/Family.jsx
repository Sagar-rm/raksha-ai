import { useState } from 'react';
import useAppStore from '../../store/useAppStore';

const generateCode = () => Math.floor(100000 + Math.random() * 900000).toString();

const MOCK_MEMBERS = [
  { id: 'm1', name: 'Ramesh Sharma', status: 'safe', lastSeen: new Date(Date.now() - 900000).toISOString(), location: 'Guwahati City Center', lat: 26.14, lng: 91.74 },
  { id: 'm2', name: 'Priya Sharma', status: 'safe', lastSeen: new Date(Date.now() - 1800000).toISOString(), location: 'Beltola, Guwahati', lat: 26.12, lng: 91.77 },
  { id: 'm3', name: 'Arun Sharma', status: 'at-risk', lastSeen: new Date(Date.now() - 14400000).toISOString(), location: 'Last known: Paltan Bazar', lat: 26.18, lng: 91.75 },
  { id: 'm4', name: 'Meena Devi', status: 'sos', lastSeen: new Date(Date.now() - 3600000).toISOString(), location: 'Uzanbazar ghat area', lat: 26.17, lng: 91.72 },
];

const MOCK_MESSAGES = [
  { id: 1, sender: 'Ramesh Sharma', text: 'Everyone stay safe! Water level rising near Jalukbari bridge', time: new Date(Date.now() - 1800000).toISOString() },
  { id: 2, sender: 'Priya Sharma', text: 'I am at home, 2nd floor. Staying put until rescue comes.', time: new Date(Date.now() - 900000).toISOString() },
  { id: 3, sender: 'System 🤖', text: 'Ghost Alert: No update from Arun for 4+ hours during active disaster. Has anyone heard from them?', time: new Date(Date.now() - 300000).toISOString(), isSystem: true },
];

const STATUS_CONFIG = {
  safe: { label: 'Safe', color: '#00e5a0', icon: '✅' },
  'at-risk': { label: 'At Risk', color: '#f5a623', icon: '⚠️' },
  sos: { label: 'SOS', color: '#ff3b5c', icon: '🆘' },
};

export default function Family() {
  const [groupCode, setGroupCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [groupName, setGroupName] = useState('');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState(MOCK_MESSAGES);
  const [hasGroup, setHasGroup] = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);

  const handleCreate = () => {
    const code = generateCode();
    setGroupCode(code);
    setHasGroup(true);
  };

  const handleJoin = () => {
    if (joinCode.length === 6) {
      setHasGroup(true);
    }
  };

  const sendMessage = () => {
    if (!message.trim()) return;
    setMessages([...messages, {
      id: messages.length + 1,
      sender: 'You',
      text: message,
      time: new Date().toISOString(),
    }]);
    setMessage('');
  };

  const handleCheckIn = () => {
    setCheckedIn(true);
    setTimeout(() => setCheckedIn(false), 5000);
  };

  const getTimeAgo = (iso) => {
    const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
    if (diff < 60) return `${diff}m ago`;
    if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
    return `${Math.floor(diff / 1440)}d ago`;
  };

  if (!hasGroup) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-raksha-bg flex items-center justify-center p-4 overflow-x-hidden">
        <div className="max-w-md w-full my-auto">
          <div className="text-center mb-6">
            <div className="text-4xl sm:text-5xl mb-2 sm:mb-3">👨‍👩‍👧‍👦</div>
            <h1 className="font-rajdhani font-bold text-xl sm:text-2xl text-white mb-1.5">Family Safety Network</h1>
            <p className="text-raksha-text-muted text-xs sm:text-sm">Track your family's safety during disasters in real-time</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="card border-raksha-blue/30 bg-raksha-blue/5 p-4 flex flex-col justify-between">
              <div>
                <p className="section-title mb-3">CREATE GROUP</p>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Group name (e.g. Sharma Family)"
                  className="w-full bg-raksha-card-light border border-raksha-border rounded-lg px-3 py-2.5 text-xs sm:text-sm text-raksha-text placeholder-raksha-text-muted mb-3 focus:outline-none min-h-[44px]"
                />
              </div>
              <button onClick={handleCreate} className="btn btn-primary w-full text-xs sm:text-sm py-2.5 min-h-[44px]">
                + Create Group
              </button>
            </div>

            <div className="card border-raksha-purple/30 bg-raksha-purple/5 p-4 flex flex-col justify-between">
              <div>
                <p className="section-title mb-3">JOIN GROUP</p>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  maxLength={6}
                  placeholder="6-digit code"
                  className="w-full bg-raksha-card-light border border-raksha-border rounded-lg px-3 py-2.5 text-xs sm:text-sm text-raksha-text placeholder-raksha-text-muted mb-3 focus:outline-none font-mono text-center text-base sm:text-lg tracking-widest min-h-[44px]"
                />
              </div>
              <button onClick={handleJoin} className="btn btn-ai w-full text-xs sm:text-sm py-2.5 min-h-[44px]">
                Join Family
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-raksha-bg overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 py-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="font-rajdhani font-bold text-2xl text-white">Family Safety Network</h1>
            {groupCode && (
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="text-xs text-raksha-text-muted">Group Code:</span>
                <span className="font-mono font-bold text-raksha-blue text-base tracking-widest">{groupCode}</span>
                <span className="text-xs text-raksha-text-muted hidden sm:inline">— Share with family to join</span>
              </div>
            )}
          </div>
          <button
            onClick={handleCheckIn}
            className={`btn text-xs sm:text-sm w-full sm:w-auto min-h-[44px] ${checkedIn ? 'btn-ghost border-raksha-green text-raksha-green' : 'btn-primary'}`}
          >
            {checkedIn ? '✓ Checked In!' : '✅ I Am Safe'}
          </button>
        </div>

        {/* Ghost Member Alert */}
        <div className="card border-raksha-amber/40 bg-raksha-amber/5 mb-4 p-3 sm:p-4 animate-fade-in">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <span className="text-xl sm:text-2xl flex-shrink-0">👻</span>
            <div className="flex-1 min-w-0">
              <p className="font-rajdhani font-bold text-raksha-amber text-xs sm:text-sm">Ghost Member Detected</p>
              <p className="text-xs text-raksha-text-muted">
                No update from <strong className="text-raksha-text">Arun Sharma</strong> for 4+ hours during active disaster. Has anyone heard from them?
              </p>
            </div>
            <button className="btn btn-ghost text-xs py-1.5 px-3 border-raksha-amber/30 text-raksha-amber flex-shrink-0 self-stretch sm:self-auto min-h-[36px]">
              Alert Group
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

          {/* Member Cards */}
          <div className="lg:col-span-7">
            <p className="section-title mb-3">FAMILY MEMBERS ({MOCK_MEMBERS.length})</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MOCK_MEMBERS.map((member) => {
                const st = STATUS_CONFIG[member.status];
                return (
                  <div key={member.id} className="card p-3 sm:p-4"
                    style={{ borderColor: st.color + '30', background: st.color + '05' }}>
                    <div className="flex items-start gap-3">
                      {/* Avatar */}
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-base sm:text-lg font-bold flex-shrink-0"
                        style={{ background: st.color + '20', border: `2px solid ${st.color}40` }}>
                        {member.name.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <p className="font-rajdhani font-bold text-raksha-text text-xs sm:text-sm truncate">{member.name}</p>
                          <span className="text-xs flex-shrink-0">{st.icon}</span>
                        </div>
                        <span className="badge text-[9px] mb-1.5"
                          style={{ background: st.color + '20', color: st.color, border: `1px solid ${st.color}40` }}>
                          {st.label.toUpperCase()}
                        </span>
                        <p className="text-[10px] text-raksha-text-muted truncate">📍 {member.location}</p>
                        <p className="text-[10px] font-mono text-raksha-text-muted mt-0.5">
                          Last seen: {getTimeAgo(member.lastSeen)}
                        </p>
                      </div>
                    </div>
                    {member.status === 'at-risk' && (
                      <div className="mt-2 pt-2 border-t border-raksha-border/50 flex gap-1.5">
                        <button className="btn btn-danger flex-1 text-[10px] py-1 min-h-[32px]">🆘 Alert</button>
                        <button className="btn btn-ghost flex-1 text-[10px] py-1 min-h-[32px]">📍 Track</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Group Chat */}
          <div className="lg:col-span-5 flex flex-col">
            <p className="section-title mb-3">GROUP CHAT</p>
            <div className="card border-raksha-border flex-1 flex flex-col p-3" style={{ minHeight: '340px' }}>
              {/* Messages */}
              <div className="flex-1 overflow-y-auto space-y-2 mb-3 max-h-[280px] lg:max-h-[340px] pr-1">
                {messages.map((msg) => (
                  <div key={msg.id} className={`text-xs rounded-lg p-2.5 ${msg.isSystem ? 'bg-raksha-amber/10 border border-raksha-amber/20' : 'bg-raksha-card-light'}`}>
                    <div className="flex items-center gap-1 mb-0.5">
                      <span className="font-bold text-raksha-text" style={{ color: msg.isSystem ? '#f5a623' : undefined }}>
                        {msg.sender}
                      </span>
                      <span className="text-raksha-text-muted text-[10px] font-mono ml-auto">
                        {getTimeAgo(msg.time)}
                      </span>
                    </div>
                    <p className="text-raksha-text-secondary leading-snug">{msg.text}</p>
                  </div>
                ))}
              </div>

              {/* Send */}
              <div className="flex gap-2 border-t border-raksha-border pt-2.5">
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                  placeholder="Send update..."
                  className="flex-1 bg-raksha-card-light border border-raksha-border rounded-lg px-2.5 py-2 text-xs text-raksha-text placeholder-raksha-text-muted focus:outline-none min-h-[40px]"
                />
                <button onClick={sendMessage} className="btn btn-primary px-3 py-2 text-xs min-h-[40px]">Send</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
