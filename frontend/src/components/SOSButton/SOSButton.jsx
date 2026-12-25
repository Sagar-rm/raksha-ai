import { useTranslation } from '../../hooks/useTranslation';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { sendSOS } from '../../services/sosService';

export default function SOSButton({ floating = false }) {
  const tr = useTranslation();
  const navigate = useNavigate();
  const userLocation = useAppStore((s) => s.userLocation);
  const setSosStatus = useAppStore((s) => s.setSosStatus);
  const setActiveSOS = useAppStore((s) => s.setActiveSOS);
  

  const [phase, setPhase] = useState('idle');
  const [sosData, setSosData] = useState(null);
  const [error, setError] = useState(null);

  if (floating) {
    return (
      <button
        onClick={() => navigate('/sos')}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg hover:scale-110 transition-transform"
        style={{ animation: 'sosRing 2s ease-in-out infinite' }}
        title={tr('ui.emergencySos')}
        aria-label={tr('ui.goToEmergencySos')}
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      </button>
    );
  }

  const handlePress = () => {
    if (phase === 'idle') setPhase('confirm');
  };

  const handleConfirm = async () => {
    setPhase('sending');
    setSosStatus('sending');
    setError(null);
    let lat = userLocation?.lat || 26.1445;
    let lng = userLocation?.lng || 91.7362;
    if (navigator.geolocation) {
      await new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => { lat = pos.coords.latitude; lng = pos.coords.longitude; resolve(); },
          resolve, { timeout: 5000 }
        );
      });
    }
    try {
      const result = await sendSOS({ lat, lng, message: 'Emergency SOS triggered via Raksha AI' });
      setSosData(result);
      setActiveSOS(result);
      setSosStatus('active');
      setPhase('active');
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || 'SOS submission failed. Please try again.';
      setError(typeof msg === 'object' ? msg.message || 'SOS submission failed.' : msg);
      setSosStatus(null);
      setPhase('error');
    }
  };

  const handleCancel = () => {
    setPhase('idle');
    setSosStatus(null);
    setActiveSOS(null);
    setSosData(null);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <button
        onClick={handlePress}
        disabled={phase === 'sending' || phase === 'active'}
        className={`relative w-36 h-36 rounded-full font-rajdhani font-bold text-white flex flex-col items-center justify-center select-none transition-transform
          ${phase === 'active' ? 'bg-red-700 cursor-default scale-95' :
            phase === 'sending' ? 'bg-red-500 cursor-wait' :
            'bg-red-600 hover:scale-105 hover:bg-red-700 cursor-pointer'
          }`}
        style={{
          animation: phase === 'idle' ? 'sosRing 2s ease-in-out infinite' : 'none',
          boxShadow: '0 4px 20px rgba(220,38,38,0.4)',
        }}
        aria-label={tr('ui.emergencySosButton')}
      >
        {(phase === 'idle' || phase === 'confirm') && (
          <span className="absolute inset-0 rounded-full border-4 border-red-400/40 animate-ping" />
        )}
        <svg className="w-9 h-9 mb-1 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        <p className="text-sm font-bold tracking-widest relative z-10">
          {phase === 'idle' ? 'SOS' : phase === 'sending' ? '…' : tr('ui.active')}
        </p>
      </button>

      {phase === 'confirm' && (
        <div className="card border-red-800/50 bg-red-900/20 w-full max-w-xs p-4 animate-fade-in">
          <p className="font-semibold text-rs-text text-sm text-center mb-1">{tr('ui.confirmEmergencySos')}</p>
          <p className="text-xs text-rs-text-3 text-center mb-3">{tr('ui.yourGpsLocationWillBeSharedWith')}</p>
          <div className="flex gap-2">
            <button onClick={handleConfirm} className="btn btn-danger flex-1 text-sm">{tr('core.sendSOS')}</button>
            <button onClick={() => setPhase('idle')} className="btn btn-secondary flex-1 text-sm">{tr('core.cancel')}</button>
          </div>
        </div>
      )}

      {phase === 'active' && sosData && (
        <div className="card border-emerald-800/50 bg-emerald-900/20 w-full max-w-xs p-4 animate-fade-in">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 bg-red-600 rounded-full animate-pulse" />
            <span className="font-semibold text-sm text-red-500">{tr('ui.sosSignalActive')}</span>
          </div>
          <button onClick={handleCancel} className="btn w-full text-sm bg-emerald-900/20 text-emerald-400 border border-emerald-800/50 hover:bg-emerald-800/30">
            {tr('ui.iAmSafeCancelSos')}
          </button>
        </div>
      )}

      {phase === 'error' && error && (
        <div className="card border-red-800/50 bg-red-900/20 w-full max-w-xs p-4 animate-fade-in">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 bg-red-600 rounded-full" />
            <span className="font-semibold text-sm text-red-500">{tr('ui.sosFailed')}</span>
          </div>
          <p className="text-xs text-red-400 mb-3">{tr(error)}</p>
          <button onClick={() => setPhase('idle')} className="btn w-full text-sm btn-sm bg-red-600 text-white hover:bg-red-700">
            {tr('ui.retry')}
          </button>
        </div>
      )}
    </div>
  );
}
