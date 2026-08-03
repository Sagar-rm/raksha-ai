import { useState } from 'react';
import SOSButton from '../../components/SOSButton/SOSButton';
import { SHELTERS } from '../../constants/shelters';

const EMERGENCY_CONTACTS = [
  { name: 'NDMA Helpline', number: '1078', icon: '🏛️' },
  { name: 'National Emergency', number: '112', icon: '🚨' },
  { name: 'Flood Relief', number: '1800-180-5999', icon: '🌊' },
  { name: 'Fire & Rescue', number: '101', icon: '🔥' },
  { name: 'Ambulance', number: '108', icon: '🚑' },
  { name: 'Police', number: '100', icon: '👮' },
];

export default function SOS() {
  const [manualLocation, setManualLocation] = useState('');
  const [situation, setSituation] = useState('');
  const [smsGenerated, setSmsGenerated] = useState(false);
  const [userLat] = useState(26.1445);
  const [userLng] = useState(91.7362);

  const nearestShelter = SHELTERS[0];

  const generateSMS = () => {
    const text = `HELP. I am at ${userLat.toFixed(4)}N ${userLng.toFixed(4)}E. Need rescue. RAKSHA AI SOS. ${situation ? 'Situation: ' + situation : ''}`;
    navigator.clipboard.writeText(text).catch(() => {});
    setSmsGenerated(true);
    alert(`SMS Ready to Copy:\n\n${text}\n\nSend this to emergency contacts from any phone.`);
  };

  return (
    <div className="min-h-screen bg-raksha-bg overflow-x-hidden">
      {/* Danger Bar */}
      <div className="bg-raksha-red/20 border-b border-raksha-red/40 px-3 py-2 flex items-center justify-center gap-2 text-center">
        <span className="w-2 h-2 bg-raksha-red rounded-full animate-pulse-red flex-shrink-0" />
        <span className="font-rajdhani font-bold text-raksha-red tracking-wider text-xs sm:text-sm">
          EMERGENCY SOS PAGE — HELP IS AVAILABLE 24/7
        </span>
        <span className="w-2 h-2 bg-raksha-red rounded-full animate-pulse-red flex-shrink-0 hidden sm:inline-block" />
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">

          {/* Left — Main SOS */}
          <div className="flex flex-col items-center gap-5 sm:gap-6">
            <div className="text-center">
              <h1 className="font-rajdhani font-bold text-2xl sm:text-3xl text-white mb-1.5">Emergency SOS</h1>
              <p className="text-raksha-text-muted text-xs sm:text-sm">Press the button to alert rescue teams immediately</p>
            </div>

            {/* Big SOS Button */}
            <div className="my-2">
              <SOSButton size="lg" />
            </div>

            {/* Manual Location */}
            <div className="w-full card border-raksha-border p-4">
              <p className="section-title mb-2">MANUAL LOCATION (if GPS fails)</p>
              <input
                type="text"
                value={manualLocation}
                onChange={(e) => setManualLocation(e.target.value)}
                placeholder="Enter your address or landmark..."
                className="w-full bg-raksha-card-light border border-raksha-border rounded-lg px-3 py-2.5 text-xs sm:text-sm text-raksha-text placeholder-raksha-text-muted focus:outline-none focus:border-raksha-blue/50 min-h-[44px]"
              />
            </div>

            {/* Situation */}
            <div className="w-full card border-raksha-border p-4">
              <p className="section-title mb-2">DESCRIBE YOUR SITUATION</p>
              <textarea
                value={situation}
                onChange={(e) => setSituation(e.target.value)}
                rows={3}
                placeholder="e.g. Water rising fast, 4 people on rooftop, elderly person with us..."
                className="w-full bg-raksha-card-light border border-raksha-border rounded-lg px-3 py-2.5 text-xs sm:text-sm text-raksha-text placeholder-raksha-text-muted focus:outline-none focus:border-raksha-blue/50 resize-none"
              />
            </div>

            {/* SMS Backup */}
            <div className="w-full card border-raksha-amber/30 bg-raksha-amber/5 p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-lg">📱</span>
                <div>
                  <p className="font-rajdhani font-bold text-raksha-amber text-sm">SMS Backup Mode</p>
                  <p className="text-[10px] sm:text-xs text-raksha-text-muted">Works without internet — copy & send from any phone</p>
                </div>
              </div>
              <button
                onClick={generateSMS}
                className="btn btn-ghost w-full text-xs sm:text-sm border-raksha-amber/30 text-raksha-amber hover:bg-raksha-amber/5 min-h-[44px]"
              >
                {smsGenerated ? '✓ SMS Copied!' : '📋 Generate Emergency SMS'}
              </button>
            </div>
          </div>

          {/* Right — Info Panel */}
          <div className="flex flex-col gap-4">

            {/* Nearest Shelter */}
            <div className="card border-raksha-blue/30 bg-raksha-blue/5 p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xl">🏠</span>
                <div>
                  <p className="section-title mb-0">NEAREST SHELTER</p>
                  <p className="font-rajdhani font-bold text-raksha-text text-sm sm:text-base">{nearestShelter.name}</p>
                </div>
              </div>
              <p className="text-xs text-raksha-text-muted mb-3">📍 {nearestShelter.address}</p>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className="card-inner rounded-lg p-2.5 text-center">
                  <p className="font-mono font-bold text-raksha-blue text-base sm:text-lg">1.2 km</p>
                  <p className="text-[10px] text-raksha-text-muted">Distance</p>
                </div>
                <div className="card-inner rounded-lg p-2.5 text-center">
                  <p className="font-mono font-bold text-raksha-green text-base sm:text-lg">~18 min</p>
                  <p className="text-[10px] text-raksha-text-muted">Walking</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <a
                  href={`https://maps.google.com/?q=${nearestShelter.lat},${nearestShelter.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary flex-1 text-xs py-2.5 no-underline min-h-[44px]"
                >
                  🗺️ Get Directions
                </a>
                <button className="btn btn-ghost flex-1 text-xs py-2.5 min-h-[44px]">
                  📋 Share Location
                </button>
              </div>
            </div>

            {/* Nearest Rescue Team */}
            <div className="card border-raksha-green/30 bg-raksha-green/5 p-4">
              <p className="section-title mb-2">NEAREST RESCUE TEAM</p>
              <div className="flex items-start gap-3">
                <span className="text-xl sm:text-2xl">🚁</span>
                <div>
                  <p className="font-rajdhani font-bold text-raksha-green text-sm sm:text-base">NDRF Alpha Unit</p>
                  <p className="text-xs text-raksha-text-muted">National Disaster Response Force</p>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className="badge badge-safe text-[10px]">ACTIVE</span>
                    <span className="text-xs font-mono text-raksha-text-secondary">2.3 km · ETA ~15 min</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Emergency Contacts */}
            <div className="card border-raksha-border p-4">
              <p className="section-title mb-3">EMERGENCY CONTACTS</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {EMERGENCY_CONTACTS.map((contact) => (
                  <a
                    key={contact.number}
                    href={`tel:${contact.number}`}
                    className="card-inner rounded-lg p-2.5 flex items-center gap-2.5 no-underline hover:border-raksha-blue/30 transition-colors group min-h-[44px]"
                  >
                    <span className="text-lg">{contact.icon}</span>
                    <div className="min-w-0">
                      <p className="text-[10px] text-raksha-text-muted truncate">{contact.name}</p>
                      <p className="font-mono font-bold text-raksha-blue text-xs sm:text-sm group-hover:text-raksha-text transition-colors">
                        {contact.number}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            </div>

            {/* Family Notification */}
            <div className="card border-raksha-purple/30 bg-raksha-purple/5 p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-lg">👨‍👩‍👧‍👦</span>
                <p className="font-rajdhani font-bold text-raksha-purple text-sm">Notify Your Family Group?</p>
              </div>
              <p className="text-xs text-raksha-text-muted mb-3">
                One tap sends your current location and SOS status to all family members.
              </p>
              <button className="btn btn-ai w-full text-xs sm:text-sm py-2.5 min-h-[44px]">
                📲 Notify Family Group
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
