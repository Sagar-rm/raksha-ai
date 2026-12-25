import { useTranslation } from '../../hooks/useTranslation';
import { formatNumber } from '../../utils/riskCalculator';
import RelativeTime from '../../components/RelativeTime/RelativeTime';

const DISASTER_ICONS = {
  flood: '🌊', cyclone: '🌀', earthquake: '🔴', heatwave: '🔥', landslide: '⛰️',
};

const SEVERITY_CONFIG = {
  critical: { border: 'border-red-800/50', bg: 'bg-red-900/20', badge: 'badge-critical', dot: 'bg-red-500' },
  high:     { border: 'border-amber-800/50', bg: 'bg-amber-900/20', badge: 'badge-high', dot: 'bg-amber-500' },
  moderate: { border: 'border-rs-blue/30', bg: 'bg-rs-blue-light', badge: 'badge-info', dot: 'bg-rs-blue' },
  low:      { border: 'border-emerald-800/50', bg: 'bg-emerald-900/20', badge: 'badge-safe', dot: 'bg-emerald-500' },
};

export default function AlertCard({ alert, compact = false, onClick }) {
  const tr = useTranslation();
  const config = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.moderate;
  const icon = DISASTER_ICONS[alert.type] || '⚠️';
  const timeDisplay = <RelativeTime timestamp={alert.onsetTime} />;

  return (
    <button
      onClick={onClick}
      className={`w-full text-left card ${config.border} ${config.bg} transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer`}
      style={{ padding: compact ? '0.6rem' : '0.875rem' }}
    >
      <div className="flex items-start gap-2.5">
        {/* Icon */}
        <div className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-lg border ${config.border} ${config.bg}`}>
          {icon}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className={`flex-shrink-0 w-1.5 h-1.5 rounded-full ${config.dot}`} />
            <span className="font-semibold text-rs-text text-sm leading-none truncate">
              {alert.name}
            </span>
          </div>
          <p className="text-xs text-rs-text-3 truncate mb-1.5">
            📍 {alert.location}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`badge ${config.badge} text-[10px]`}>
              {tr(alert.severity?.toUpperCase())}
            </span>
            <span className="text-[10px] font-mono text-rs-text-3">
              {timeDisplay}
            </span>
            {alert.affectedPopulation && (
              <span className="text-[10px] text-rs-text-3">
                · {formatNumber(alert.affectedPopulation)} {tr('ui.affected')}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
