import { useTranslation } from '../../hooks/useTranslation';
export default function LoadingScreen() {
  const tr = useTranslation();
  return (
    <div className="min-h-screen bg-rs-bg flex items-center justify-center">
      <div className="text-center">
        <div className="w-14 h-14 rounded-2xl bg-rs-blue flex items-center justify-center mx-auto mb-4 shadow-card-md">
          <svg viewBox="0 0 24 24" className="w-7 h-7 fill-white" width="28" height="28">
            <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
          </svg>
        </div>
        <h1 className="font-rajdhani font-bold text-xl text-rs-text mb-1">Raksha AI</h1>
        <p className="text-sm text-rs-text-3">{tr('ui.initialisingEmergencyPlatform')}</p>
        <div className="flex justify-center gap-1.5 mt-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-rs-blue"
              style={{ animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite` }}
            />
          ))}
        </div>
      </div>
      <style>{`
        @keyframes pulse {
          0%, 80%, 100% { opacity: 0.3; transform: scale(0.8); }
          40% { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
}
