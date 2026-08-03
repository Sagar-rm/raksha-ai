import { getTimeAgo, formatNumber } from '../../utils/riskCalculator';

const DISASTER_ICONS = {
  flood: '🌊', cyclone: '🌀', earthquake: '🔴', heatwave: '🔥', landslide: '⛰️',
};

const SEVERITY_CONFIG = {
  critical: { border: 'border-raksha-red/40', bg: 'bg-raksha-red/5', badge: 'badge-critical', dot: 'critical', glow: 'shadow-[0_0_20px_rgba(255,59,92,0.1)]' },
  high: { border: 'border-raksha-amber/40', bg: 'bg-raksha-amber/5', badge: 'badge-high', dot: 'high', glow: 'shadow-[0_0_20px_rgba(245,166,35,0.1)]' },
  moderate: { border: 'border-raksha-blue/30', bg: 'bg-raksha-blue/5', badge: 'badge-data', dot: 'safe', glow: '' },
  low: { border: 'border-raksha-green/30', bg: 'bg-raksha-green/5', badge: 'badge-safe', dot: 'safe', glow: '' },
};

export default function AlertCard({ alert, compact = false, onClick }) {
  const config = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.moderate;
  const icon = DISASTER_ICONS[alert.type] || '⚠️';
  const timeDisplay = getTimeAgo(alert.onsetTime);

  return (
    <button
      onClick={onClick}
      className={`w-full text-left card ${config.border} ${config.bg} ${config.glow} transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer`}
      style={{ padding: compact ? '0.6rem' : '0.875rem' }}
    >
      <div className="flex items-start gap-2.5">
        {/* Icon */}
        <div className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-lg
          border ${config.border}`}
          style={{ background: config.bg }}>
          {icon}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className={`status-dot ${config.dot}`} />
            <span className="font-rajdhani font-bold text-raksha-text text-sm leading-none truncate">
              {alert.name}
            </span>
          </div>
          <p className="text-xs text-raksha-text-muted truncate mb-1.5">
            📍 {alert.location}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`badge ${config.badge} text-[10px]`}>
              {alert.severity?.toUpperCase()}
            </span>
            <span className="text-[10px] font-mono text-raksha-text-muted">
              {timeDisplay}
            </span>
            {alert.affectedPopulation && (
              <span className="text-[10px] text-raksha-text-muted">
                · {formatNumber(alert.affectedPopulation)} affected
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
