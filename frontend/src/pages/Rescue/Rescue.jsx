import { useState } from 'react';
import useAppStore from '../../store/useAppStore';
import MapView from '../../components/MapView/MapView';
import { optimizeTeams } from '../../services/aiService';
import { getTimeAgo } from '../../utils/riskCalculator';

const RESOURCES = [
  { name: 'Rescue Boats', count: 45, icon: '⛵', status: 'operational' },
  { name: 'Ambulances', count: 28, icon: '🚑', status: 'operational' },
  { name: 'Medical Kits', count: 320, icon: '🧰', status: 'operational' },
  { name: 'Food Packets', count: 18400, icon: '🍱', status: 'low' },
  { name: 'Helicopters', count: 6, icon: '🚁', status: 'operational' },
  { name: 'Life Jackets', count: 850, icon: '🦺', status: 'operational' },
];

const INCIDENT_LOG = [
  { id: 1, time: new Date(Date.now() - 900000).toISOString(), event: 'NDRF Alpha deployed to Uzanbazar ghat', type: 'deployment' },
  { id: 2, time: new Date(Date.now() - 1800000).toISOString(), event: '14 families rescued in Kamrup district', type: 'rescue' },
  { id: 3, time: new Date(Date.now() - 3600000).toISOString(), event: 'Shelter capacity at KV Guwahati reaching 75%', type: 'warning' },
  { id: 4, time: new Date(Date.now() - 5400000).toISOString(), event: 'Medical emergency response to Paltan Bazar', type: 'medical' },
  { id: 5, time: new Date(Date.now() - 7200000).toISOString(), event: 'ASTRA Engine updated risk prediction — Brahmaputra Zone A risk risen to 89', type: 'astra' },
];

export default function Rescue() {
  const rescueTeams = useAppStore((s) => s.rescueTeams);
  const [sosList] = useState([]);
  const [optimization, setOptimization] = useState(null);
  const [loadingOpt, setLoadingOpt] = useState(false);
  const [broadcastMsg, setBroadcastMsg] = useState('');

  const handleOptimize = async () => {
    setLoadingOpt(true);
    const result = await optimizeTeams(sosList, rescueTeams);
    setOptimization(result);
    setLoadingOpt(false);
  };

  const handleBroadcast = () => {
    if (!broadcastMsg.trim()) return;
    alert(`📢 Broadcast sent to all ${rescueTeams.length} teams:\n"${broadcastMsg}"`);
    setBroadcastMsg('');
  };

  const overviewStats = [
    { label: 'Total SOS', value: 247, color: 'raksha-red', icon: '🆘' },
    { label: 'Teams Deployed', value: rescueTeams.filter(t => t.status === 'active').length, color: 'raksha-green', icon: '🚁' },
    { label: 'Evacuated', value: '84K', color: 'raksha-blue', icon: '🏃' },
    { label: 'Shelters Open', value: 30, color: 'raksha-amber', icon: '🏠' },
    { label: 'Medical Cases', value: 42, color: 'raksha-purple', icon: '🏥' },
    { label: 'Resources Used', value: '68%', color: 'raksha-text', icon: '📦' },
  ];

  const LOG_ICONS = { deployment: '🚁', rescue: '✅', warning: '⚠️', medical: '🏥', astra: '⚡' };

  return (
    <div className="min-h-screen bg-raksha-bg overflow-x-hidden">
      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="font-rajdhani font-bold text-2xl sm:text-3xl text-white">Rescue Command Center</h1>
              <span className="badge badge-critical text-[10px]">ADMIN</span>
            </div>
            <p className="text-raksha-text-muted text-xs sm:text-sm">Real-time coordination for NDRF, SDRF, and emergency response teams</p>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 mb-6">
          {overviewStats.map((stat) => (
            <div key={stat.label} className="card-inner rounded-xl p-2.5 sm:p-3 text-center">
              <div className="text-lg sm:text-xl mb-1">{stat.icon}</div>
              <div className={`font-mono font-bold text-xl sm:text-2xl text-${stat.color}`}>{stat.value}</div>
              <div className="text-[10px] text-raksha-text-muted font-rajdhani">{stat.label}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            {/* AI Optimizer */}
            <div className="card border-raksha-purple/30 bg-raksha-purple/5 p-4">
              <p className="section-title mb-2">AI TASK OPTIMIZER</p>
              <p className="text-xs text-raksha-text-muted mb-3">
                ASTRA Engine calculates optimal team assignments to minimize response time
              </p>
              <button onClick={handleOptimize} disabled={loadingOpt}
                className="btn btn-ai w-full text-xs sm:text-sm mb-2 min-h-[44px]">
                {loadingOpt ? '⏳ Optimizing...' : '⚡ Optimize Assignments'}
              </button>
              {optimization && (
                <div className="animate-fade-in">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="badge badge-safe text-[10px]">
                      ⏱ {optimization.totalTimeSaved} saved
                    </span>
                  </div>
                  {optimization.assignments?.map((a, i) => (
                    <div key={i} className="card-inner rounded-lg p-2 mb-1.5">
                      <p className="text-[11px] text-raksha-text font-bold">{a.teamId} → SOS {a.sosId}</p>
                      <p className="text-[10px] text-raksha-text-muted">{a.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Broadcast */}
            <div className="card border-raksha-border p-4">
              <p className="section-title mb-2">BROADCAST TO ALL TEAMS</p>
              <textarea value={broadcastMsg} onChange={(e) => setBroadcastMsg(e.target.value)}
                rows={3} placeholder="Type broadcast message..."
                className="w-full bg-raksha-card-light border border-raksha-border rounded-lg px-3 py-2 text-xs text-raksha-text placeholder-raksha-text-muted focus:outline-none resize-none mb-2" />
              <button onClick={handleBroadcast} className="btn btn-primary w-full text-xs sm:text-sm py-2.5 min-h-[44px]">
                📢 Broadcast
              </button>
            </div>

            {/* Resources */}
            <div className="card border-raksha-border p-4">
              <p className="section-title mb-2">RESOURCE INVENTORY</p>
              <div className="flex flex-col gap-2">
                {RESOURCES.map((r) => (
                  <div key={r.name} className="flex items-center gap-2 text-xs">
                    <span className="text-base">{r.icon}</span>
                    <span className="text-raksha-text-secondary flex-1">{r.name}</span>
                    <span className={`font-mono font-bold ${r.status === 'low' ? 'text-raksha-red' : 'text-raksha-green'}`}>{r.count}</span>
                    {r.status === 'low' && <span className="badge badge-critical text-[9px]">LOW</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Center Map */}
          <div className="lg:col-span-5 h-[350px] sm:h-[450px] lg:h-[500px] rounded-xl overflow-hidden border border-raksha-border">
            <MapView
              center={[26.14, 91.74]}
              zoom={9}
              hexagons={[]}
              teamMarkers={rescueTeams}
              sosMarkers={[
                { id: 'sos-001', lat: 26.15, lng: 91.74, message: 'Family stranded', status: 'active' },
                { id: 'sos-002', lat: 26.12, lng: 91.78, message: 'Medical emergency', status: 'responding' },
              ]}
              showLayers={['rescue', 'risk']}
              height="100%"
            />
          </div>

          {/* Right Column */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            {/* Teams */}
            <div className="card border-raksha-border p-4 max-h-[300px] overflow-y-auto">
              <p className="section-title mb-2">RESCUE TEAMS ({rescueTeams.length})</p>
              <div className="flex flex-col gap-2">
                {rescueTeams.map((team) => (
                  <div key={team.id} className="card-inner rounded-lg p-2.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-rajdhani font-bold text-xs sm:text-sm text-raksha-text">{team.name}</span>
                      <span className={`badge text-[9px] ${team.status === 'active' ? 'badge-safe' : team.status === 'en-route' ? 'badge-high' : 'badge-data'}`}>
                        {team.status?.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-[10px] text-raksha-text-muted">{team.agency} · {team.members} members</p>
                    <p className="text-[10px] text-raksha-text-secondary mt-0.5 truncate">{team.task}</p>
                    <div className="flex gap-1.5 mt-2">
                      <button className="flex-1 text-[10px] py-1.5 bg-raksha-card rounded text-raksha-text-muted hover:text-raksha-text border border-raksha-border transition-colors min-h-[32px]">Assign</button>
                      <button className="flex-1 text-[10px] py-1.5 bg-raksha-card rounded text-raksha-text-muted hover:text-raksha-text border border-raksha-border transition-colors min-h-[32px]">Contact</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Incident Log */}
            <div className="card border-raksha-border flex-1 p-4">
              <p className="section-title mb-2">INCIDENT LOG</p>
              <div className="flex flex-col gap-2">
                {INCIDENT_LOG.map((log) => (
                  <div key={log.id} className="flex gap-2 text-xs">
                    <span className="flex-shrink-0 mt-0.5">{LOG_ICONS[log.type]}</span>
                    <div className="min-w-0">
                      <span className="text-raksha-text-secondary leading-snug">{log.event}</span>
                      <span className="text-raksha-text-muted font-mono text-[10px] ml-2 block sm:inline">{getTimeAgo(log.time)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
