import { Link } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';

export default function AlertBanner() {
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const criticalAlerts = activeAlerts.filter(a => a.severity === 'critical' && a.status === 'active');

  if (criticalAlerts.length === 0) return null;

  const alert = criticalAlerts[0];

  const typeIcons = {
    flood: '🌊',
    cyclone: '🌀',
    earthquake: '🔴',
    heatwave: '🔥',
    landslide: '⛰️',
  };

  return (
    <div className="fixed top-16 left-0 right-0 z-40 bg-raksha-red/15 border-b border-raksha-red/30 backdrop-blur-md">
      <div className="max-w-[1920px] mx-auto px-4 py-1.5 flex items-center justify-between">
        <div className="flex items-center gap-2 overflow-hidden">
          <span className="w-2 h-2 bg-raksha-red rounded-full animate-pulse-red flex-shrink-0" />
          <span className="text-xs font-rajdhani font-bold text-raksha-red tracking-wider uppercase flex-shrink-0">
            ⚠️ CRITICAL ALERT
          </span>
          <span className="text-xs text-raksha-text-secondary truncate">
            {typeIcons[alert.type] || '⚠️'} {alert.name} — {alert.location}
          </span>
        </div>
        <Link
          to="/alerts"
          className="flex-shrink-0 text-xs font-rajdhani font-bold text-raksha-red hover:text-white transition-colors tracking-wide no-underline"
        >
          VIEW DETAILS →
        </Link>
      </div>
    </div>
  );
}
