import { useTranslation } from '../../hooks/useTranslation';
import useAppStore from '../../store/useAppStore';

export default function AlertBanner() {
  const tr = useTranslation();
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const critical = activeAlerts.filter((a) => a.severity === 'critical');
  if (!critical.length) return null;

  return (
    <div className="pt-16 bg-red-900/20 border-b border-red-800/50 px-4 py-2 overflow-hidden">
      <div className="max-w-7xl mx-auto flex items-center gap-3">
        <span className="badge-critical flex-shrink-0 text-xs">
          <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-pulse" />
          {critical.length} {tr('ui.criticalWeather')}
        </span>
        <div className="overflow-hidden flex-1">
          <div className="flex gap-8 animate-ticker whitespace-nowrap" style={{ animationDuration: '30s' }}>
            {[...critical, ...critical].map((alert, i) => (
              <span key={i} className="text-xs text-red-400 flex-shrink-0">
                {alert.name} — {alert.location}
                <span className="mx-6 text-red-500">|</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
