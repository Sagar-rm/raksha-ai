import { useState } from 'react';
import useAppStore from '../../store/useAppStore';
import { sendSOS } from '../../services/sosService';

export default function SOSButton({ size = 'lg', floating = false }) {
  const [phase, setPhase] = useState('idle'); // idle | confirm | sending | active
  const [sosData, setSosData] = useState(null);
  const setSosStatus = useAppStore((s) => s.setSosStatus);
  const setActiveSOS = useAppStore((s) => s.setActiveSOS);
  const userLocation = useAppStore((s) => s.userLocation);

  const handlePress = () => {
    if (phase === 'idle') setPhase('confirm');
  };

  const handleConfirm = async () => {
    setPhase('sending');
    setSosStatus('sending');

    try {
      // Try to get GPS
      let lat = userLocation?.lat, lng = userLocation?.lng;
      if (navigator.geolocation) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => { lat = pos.coords.latitude; lng = pos.coords.longitude; resolve(); },
            resolve, { timeout: 5000 }
          );
        });
      }

      const result = await sendSOS({ lat, lng, message: 'Emergency SOS triggered via RAKSHA AI' });
      setSosData(result);
      setActiveSOS(result);
      setSosStatus('active');
      setPhase('active');
    } catch {
      setSosStatus('active');
      setPhase('active');
    }
  };

  const handleCancel = () => {
    setPhase('idle');
    setSosStatus(null);
    setActiveSOS(null);
    setSosData(null);
  };

  const sizeConfig = {
    sm: 'w-16 h-16 text-2xl',
    md: 'w-24 h-24 text-3xl',
    lg: 'w-36 h-36 text-5xl',
  };

  if (floating) {
    return (
      <button
        onClick={handlePress}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-raksha-red flex items-center justify-center text-2xl shadow-lg animate-pulse-red hover:scale-110 transition-transform"
        title="Send SOS"
        aria-label="Send emergency SOS"
      >
        🆘
      </button>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Main SOS Button */}
      <button
        onClick={handlePress}
        disabled={phase === 'sending' || phase === 'active'}
        className={`relative ${sizeConfig[size]} rounded-full flex items-center justify-center font-rajdhani font-bold
          transition-all select-none
          ${phase === 'active'
            ? 'bg-raksha-red/30 border-4 border-raksha-red cursor-default'
            : phase === 'sending'
              ? 'bg-raksha-red/50 border-4 border-raksha-red cursor-wait'
              : 'bg-raksha-red hover:bg-red-600 border-4 border-red-400 cursor-pointer hover:scale-105 animate-pulse-red'
          }`}
        aria-label="Emergency SOS button"
      >
        {/* Outer rings */}
        {(phase === 'idle' || phase === 'confirm') && (
          <>
            <span className="absolute inset-0 rounded-full border-4 border-raksha-red/30 animate-ping" />
            <span className="absolute -inset-2 rounded-full border-2 border-raksha-red/20" />
          </>
        )}

        <div className="text-center">
          <div className={`${size === 'lg' ? 'text-5xl' : 'text-2xl'}`}>
            {phase === 'sending' ? '⏳' : '🆘'}
          </div>
          {size === 'lg' && (
            <p className="text-white font-rajdhani font-bold text-sm tracking-widest mt-1">
              {phase === 'idle' ? 'SOS' : phase === 'sending' ? 'SENDING...' : 'ACTIVE'}
            </p>
          )}
        </div>
      </button>

      {/* Confirm Dialog */}
      {phase === 'confirm' && (
        <div className="card border-raksha-red/40 bg-raksha-red/5 w-full max-w-xs animate-fade-in">
          <p className="font-rajdhani font-bold text-raksha-text text-center mb-1">Confirm Emergency SOS?</p>
          <p className="text-xs text-raksha-text-muted text-center mb-3">Your GPS location will be shared with rescue teams.</p>
          <div className="flex gap-2">
            <button onClick={handleConfirm} className="btn btn-danger flex-1 text-sm py-2">
              ✓ SEND SOS
            </button>
            <button onClick={() => setPhase('idle')} className="btn btn-ghost flex-1 text-sm py-2">
              ✕ Cancel
            </button>
          </div>
        </div>
      )}

      {/* Active State Info */}
      {phase === 'active' && sosData && (
        <div className="card border-raksha-red/40 w-full max-w-xs animate-fade-in">
          <div className="flex items-center gap-2 mb-3">
            <span className="status-dot critical" />
            <span className="font-rajdhani font-bold text-raksha-red text-sm tracking-wide">SOS SIGNAL ACTIVE</span>
          </div>
          {sosData.nearestTeam && (
            <div className="card-inner mb-2 text-xs">
              <p className="text-raksha-text-muted mb-0.5">🚁 Nearest Rescue Team</p>
              <p className="font-bold text-raksha-green">{sosData.nearestTeam.name}</p>
              <p className="text-raksha-text-secondary">{sosData.nearestTeam.distance} · ETA {sosData.nearestTeam.eta}</p>
            </div>
          )}
          <button onClick={handleCancel} className="btn btn-ghost w-full text-xs py-2 border-raksha-green/30 text-raksha-green hover:bg-raksha-green/5">
            ✓ I AM SAFE — Cancel SOS
          </button>
        </div>
      )}
    </div>
  );
}
