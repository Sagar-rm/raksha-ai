import useAppStore from '../../store/useAppStore';

const OFFLINE_FEATURES = {
  available: ['View cached alerts', 'SOS SMS backup', 'Saved evacuation routes', 'Shelter list'],
  unavailable: ['Live AI reports', 'New weather data', 'VANI chat', 'Family real-time tracking'],
};

export default function OfflineBanner() {
  const isOnline = useAppStore((s) => s.isOnline);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-raksha-amber/20 border-t border-raksha-amber/40 backdrop-blur-md">
      <div className="max-w-[1920px] mx-auto px-3 sm:px-4 py-2">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-start sm:items-center gap-2">
            <span className="text-base sm:text-lg flex-shrink-0 mt-0.5 sm:mt-0">📡</span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-rajdhani font-bold text-raksha-amber leading-tight">
                You are offline — Core features still available
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-raksha-text-muted mt-0.5">
                <span className="text-raksha-green">✓ {OFFLINE_FEATURES.available.slice(0, 2).join(' · ')}</span>
                <span className="text-raksha-text-muted hidden md:inline">✗ {OFFLINE_FEATURES.unavailable.slice(0, 2).join(' · ')}</span>
              </div>
            </div>
          </div>
          <span className="badge badge-high text-[9px] sm:text-[10px] flex-shrink-0 self-end sm:self-center">
            OFFLINE MODE
          </span>
        </div>
      </div>
    </div>
  );
}
