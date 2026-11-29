import useAppStore from '../../store/useAppStore';

export default function OfflineBanner() {
  const isOnline = useAppStore((s) => s.isOnline);
  const backendStatus = useAppStore((s) => s.backendStatus);

  if (isOnline && backendStatus !== 'offline') return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none">
      <div className="max-w-7xl mx-auto px-4 pb-4 flex justify-center">
        {!isOnline ? (
          <div className="alert-banner-warning pointer-events-auto shadow-card-md">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636a9 9 0 010 12.728M15.536 8.464a5 5 0 010 7.072M12 12h.01" />
            </svg>
            <span className="text-sm font-medium">You are offline. Emergency features are limited — call 112 for immediate help.</span>
          </div>
        ) : backendStatus === 'offline' ? (
          <div className="alert-banner-info pointer-events-auto shadow-card-md">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-sm font-medium">Running in demo mode — not connected to live backend. Showing sample data.</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
