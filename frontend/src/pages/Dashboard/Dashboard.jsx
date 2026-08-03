import { useState, useEffect } from 'react';
import useAppStore from '../../store/useAppStore';
import AlertCard from '../../components/AlertCard/AlertCard';
import JeevanScoreCard from '../../components/JeevanScoreCard/JeevanScoreCard';
import CrowdIntelFeed from '../../components/CrowdIntelFeed/CrowdIntelFeed';
import MapView from '../../components/MapView/MapView';
import PredictionChart from '../../components/PredictionChart/PredictionChart';
import SOSButton from '../../components/SOSButton/SOSButton';
import { fetchRiskMap } from '../../services/disasterService';
import { fetchNearbySOS } from '../../services/sosService';
import { formatNumber, getTimeAgo } from '../../utils/riskCalculator';
import { Link } from 'react-router-dom';

const LAYER_BUTTONS = [
  { id: 'risk', label: 'Risk Map', icon: '🎯' },
  { id: 'evacuation', label: 'Evacuation', icon: '🚨' },
  { id: 'rescue', label: 'Rescue', icon: '🚁' },
  { id: 'mesh', label: 'Mesh Net', icon: '📡' },
];

export default function Dashboard() {
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const jeevanScore = useAppStore((s) => s.jeevanScore);
  const rescueTeams = useAppStore((s) => s.rescueTeams);
  const astraStatus = useAppStore((s) => s.astraStatus);
  const activeMapLayers = useAppStore((s) => s.activeMapLayers);
  const toggleMapLayer = useAppStore((s) => s.toggleMapLayer);

  const [hexagons, setHexagons] = useState([]);
  const [sosNearby, setSosNearby] = useState([]);

  useEffect(() => {
    fetchRiskMap({}).then(setHexagons);
    fetchNearbySOS(26.14, 91.74).then(setSosNearby);
  }, []);

  const stats = [
    { label: 'SOS Active', value: sosNearby.filter(s => s.status === 'active').length, color: 'raksha-red', icon: '🆘' },
    { label: 'Teams Out', value: rescueTeams.filter(t => t.status === 'active').length, color: 'raksha-green', icon: '🚁' },
    { label: 'At Risk', value: '2.4M', color: 'raksha-amber', icon: '⚠️' },
    { label: 'Evacuated', value: '84K', color: 'raksha-blue', icon: '🏃' },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col w-full overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-3 sm:px-4 py-2.5 border-b border-raksha-border gap-2">
        <div className="flex items-center gap-2">
          <h1 className="font-rajdhani font-bold text-base sm:text-lg text-raksha-text tracking-wide">Command Dashboard</h1>
          <span className="badge badge-critical text-[10px]">LIVE</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] sm:text-xs font-mono text-raksha-text-muted">
          <span>🛰️ ASTRA v{astraStatus.modelVersion?.replace('ASTRA ', '')}</span>
          <span className="text-raksha-green">● {astraStatus.confidence}% confidence</span>
          <span className="hidden min-[480px]:inline">Updated {getTimeAgo(astraStatus.lastRun)}</span>
        </div>
      </div>

      {/* Responsive Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-3 sm:p-4">

        {/* ===== CENTER MAP (First on Mobile, Middle on Desktop) ===== */}
        <div className="lg:col-span-6 lg:order-2 relative flex flex-col min-h-[380px] sm:min-h-[480px] lg:min-h-0 h-[400px] lg:h-full rounded-xl overflow-hidden border border-raksha-border">
          <MapView
            center={[22.5, 82.0]}
            zoom={5}
            hexagons={hexagons}
            sosMarkers={sosNearby}
            teamMarkers={rescueTeams}
            shelterMarkers={[]}
            showLayers={activeMapLayers}
            height="100%"
            className="flex-1"
          />

          {/* ASTRA Engine Panel */}
          <div className="absolute top-3 right-3 glass rounded-xl p-2.5 sm:p-3 w-40 sm:w-48 border border-raksha-purple/20 z-10 pointer-events-auto">
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="w-2 h-2 bg-raksha-purple rounded-full animate-pulse" />
              <span className="text-[9px] sm:text-[10px] font-mono font-bold text-raksha-purple tracking-wider">ASTRA ENGINE</span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[9px] sm:text-[10px]">
                <span className="text-raksha-text-muted">Model</span>
                <span className="font-mono text-raksha-text">{astraStatus.modelVersion}</span>
              </div>
              <div className="flex justify-between text-[9px] sm:text-[10px]">
                <span className="text-raksha-text-muted">Confidence</span>
                <span className="font-mono text-raksha-green">{astraStatus.confidence}%</span>
              </div>
              <div className="flex justify-between text-[9px] sm:text-[10px]">
                <span className="text-raksha-text-muted">Last Run</span>
                <span className="font-mono text-raksha-text">{getTimeAgo(astraStatus.lastRun)}</span>
              </div>
            </div>
          </div>

          {/* Layer Toggles */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-wrap justify-center gap-1 sm:gap-1.5 z-10 max-w-[95%]">
            {LAYER_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                onClick={() => toggleMapLayer(btn.id)}
                className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-rajdhani font-semibold tracking-wide transition-all glass min-h-[36px]
                  ${activeMapLayers.includes(btn.id)
                    ? 'border border-raksha-blue/40 text-raksha-blue bg-raksha-blue/10'
                    : 'border border-raksha-border text-raksha-text-muted hover:text-raksha-text'
                  }`}
              >
                <span>{btn.icon}</span> <span>{btn.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ===== LEFT SIDEBAR ===== */}
        <div className="lg:col-span-3 lg:order-1 flex flex-col gap-3 overflow-y-auto max-h-none lg:max-h-[calc(100vh-140px)]">

          {/* Active Alerts */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="section-title mb-0">ACTIVE ALERTS</p>
              <Link to="/alerts" className="text-[10px] text-raksha-blue hover:text-raksha-text no-underline font-mono">
                View all →
              </Link>
            </div>
            <div className="flex flex-col gap-2">
              {activeAlerts.slice(0, 3).map(alert => (
                <AlertCard key={alert.id} alert={alert} compact />
              ))}
            </div>
          </div>

          <hr className="divider" />

          {/* Jeevan Score */}
          <JeevanScoreCard
            score={jeevanScore?.score}
            location={jeevanScore ? 'Guwahati, Assam' : ''}
            updatedAt={jeevanScore?.updatedAt}
          />

          <hr className="divider" />

          {/* Crowd Intel */}
          <CrowdIntelFeed />

          <hr className="divider" />

          {/* VANI Quick Access */}
          <Link
            to="/vani"
            className="btn btn-ai w-full no-underline text-center text-sm py-2.5"
          >
            🎙️ Talk to VANI
          </Link>
        </div>

        {/* ===== RIGHT PANEL ===== */}
        <div className="lg:col-span-3 lg:order-3 flex flex-col gap-3 overflow-y-auto max-h-none lg:max-h-[calc(100vh-140px)]">

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
            {stats.map((stat) => (
              <div key={stat.label} className="card-inner rounded-xl p-2.5 sm:p-3 text-center">
                <div className="text-base sm:text-lg mb-0.5">{stat.icon}</div>
                <div className={`font-mono font-bold text-lg sm:text-xl text-${stat.color}`}>{stat.value}</div>
                <div className="text-[9px] sm:text-[10px] text-raksha-text-muted font-rajdhani tracking-wide">{stat.label}</div>
              </div>
            ))}
          </div>

          {/* Rescue Teams */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="section-title mb-0">RESCUE TEAMS</p>
              <Link to="/rescue" className="text-[10px] text-raksha-blue no-underline font-mono">Admin →</Link>
            </div>
            <div className="flex flex-col gap-2">
              {rescueTeams.slice(0, 4).map((team) => (
                <div key={team.id} className="card-inner rounded-lg p-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-rajdhani font-bold text-raksha-text">{team.name}</span>
                    <span className={`badge text-[9px] ${
                      team.status === 'active' ? 'badge-safe' :
                      team.status === 'en-route' ? 'badge-high' : 'badge-data'
                    }`}>
                      {team.status?.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[10px] text-raksha-text-muted">{team.agency} · {team.members} members</p>
                  <p className="text-[10px] text-raksha-text-secondary mt-0.5 truncate">{team.task}</p>
                </div>
              ))}
            </div>
          </div>

          <hr className="divider" />

          {/* Live SOS Feed */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="section-title mb-0">LIVE SOS FEED</p>
              <span className="w-2 h-2 bg-raksha-red rounded-full animate-pulse-red" />
            </div>
            <div className="flex flex-col gap-2">
              {sosNearby.slice(0, 3).map((sos) => (
                <div key={sos.id} className="card-inner rounded-lg p-2 border border-raksha-red/10">
                  <div className="flex items-start gap-1.5">
                    <span className="text-sm flex-shrink-0">🆘</span>
                    <div className="min-w-0">
                      <p className="text-[11px] text-raksha-text leading-snug">{sos.message}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`badge text-[9px] ${sos.status === 'active' ? 'badge-critical' : 'badge-high'}`}>
                          {sos.status?.toUpperCase()}
                        </span>
                        <span className="text-[10px] font-mono text-raksha-text-muted">{getTimeAgo(sos.time)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <hr className="divider" />

          {/* 72h Chart */}
          <PredictionChart />

          <hr className="divider" />

          {/* Broadcast Button */}
          <button className="btn btn-danger w-full text-xs sm:text-sm py-2.5">
            📢 Broadcast Alert
          </button>
        </div>
      </div>

      {/* Floating SOS Button */}
      <SOSButton floating />
    </div>
  );
}
