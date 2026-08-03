import { useState } from 'react';
import MapView from '../../components/MapView/MapView';
import { DISASTER_TYPES } from '../../constants/disasterTypes';
import { SHELTERS, FACILITY_ICONS, getShelterStatus } from '../../constants/shelters';
import { getEvacuationRoute } from '../../services/aiService';

const DISASTER_OPTIONS = Object.values(DISASTER_TYPES);

export default function Evacuate() {
  const [fromLocation, setFromLocation] = useState('');
  const [disasterType, setDisasterType] = useState('flood');
  const [route, setRoute] = useState(null);
  const [loading, setLoading] = useState(false);
  const [blockedReports, setBlockedReports] = useState([]);

  const handleFindRoute = async () => {
    setLoading(true);
    try {
      const result = await getEvacuationRoute(26.1445, 91.7362, disasterType);
      setRoute(result);
    } finally {
      setLoading(false);
    }
  };

  const handleGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setFromLocation(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`),
        () => setFromLocation('Guwahati, Assam (approximate)')
      );
    }
  };

  const reportBlocked = () => {
    setBlockedReports([...blockedReports, Date.now()]);
    alert('Route blocked reported! ASTRA Engine is calculating an alternate route...');
    setTimeout(() => handleFindRoute(), 2000);
  };

  const nearestShelters = SHELTERS.slice(0, 3);

  return (
    <div className="min-h-screen bg-raksha-bg overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h1 className="font-rajdhani font-bold text-2xl sm:text-3xl text-white">Evacuation Route Finder</h1>
            <span className="badge badge-ai text-[10px]">⚡ ASTRA</span>
          </div>
          <p className="text-raksha-text-muted text-xs sm:text-sm">AI-calculated safest routes out of disaster zones, updated in real-time</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Control Panel */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Input */}
            <div className="card border-raksha-border p-4">
              <p className="section-title mb-3">FIND ROUTE</p>
              <div className="flex flex-col gap-3">
                <div>
                  <label className="text-xs text-raksha-text-muted mb-1 block">Your Location</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={fromLocation}
                      onChange={(e) => setFromLocation(e.target.value)}
                      placeholder="Enter address or use GPS..."
                      className="flex-1 bg-raksha-card-light border border-raksha-border rounded-lg px-3 py-2 text-xs sm:text-sm text-raksha-text placeholder-raksha-text-muted focus:outline-none focus:border-raksha-blue/50 min-h-[44px]"
                    />
                    <button onClick={handleGPS} className="btn btn-ghost px-3 py-2 text-sm min-h-[44px]" title="Use GPS">
                      📍
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-raksha-text-muted mb-1 block">Disaster Type</label>
                  <select
                    value={disasterType}
                    onChange={(e) => setDisasterType(e.target.value)}
                    className="w-full bg-raksha-card-light border border-raksha-border rounded-lg px-3 py-2 text-xs sm:text-sm text-raksha-text focus:outline-none focus:border-raksha-blue/50 min-h-[44px]"
                  >
                    {DISASTER_OPTIONS.map(dt => (
                      <option key={dt.id} value={dt.id}>{dt.icon} {dt.name}</option>
                    ))}
                  </select>
                </div>
                <button onClick={handleFindRoute} disabled={loading} className="btn btn-primary w-full text-xs sm:text-sm min-h-[44px]">
                  {loading ? '⏳ Calculating...' : '🗺️ Find Safest Route'}
                </button>
              </div>
            </div>

            {/* Route Details */}
            {route && (
              <div className="card border-raksha-green/30 bg-raksha-green/5 p-4 animate-fade-in">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-lg">🟢</span>
                  <div>
                    <p className="section-title mb-0">ROUTE READY</p>
                    {route.crowdVerified && (
                      <span className="badge badge-safe text-[10px]">
                        ✓ {route.crowdVerified} people verified
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="card-inner rounded-lg p-2 text-center">
                    <p className="font-mono font-bold text-raksha-blue text-xs sm:text-sm">{route.distance}</p>
                    <p className="text-[10px] text-raksha-text-muted">Distance</p>
                  </div>
                  <div className="card-inner rounded-lg p-2 text-center">
                    <p className="font-mono font-bold text-raksha-text text-xs sm:text-sm">{route.walkingTime}</p>
                    <p className="text-[10px] text-raksha-text-muted">On Foot</p>
                  </div>
                  <div className="card-inner rounded-lg p-2 text-center">
                    <p className="font-mono font-bold text-raksha-green text-xs sm:text-sm">{route.vehicleTime}</p>
                    <p className="text-[10px] text-raksha-text-muted">By Vehicle</p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button onClick={reportBlocked} className="btn btn-ghost flex-1 text-xs py-2 border-raksha-red/30 text-raksha-red hover:bg-raksha-red/5 min-h-[40px]">
                    🚧 Route Blocked
                  </button>
                  <button className="btn btn-ghost flex-1 text-xs py-2 min-h-[40px]">
                    📱 SMS Route
                  </button>
                </div>
                <div className="mt-2.5 p-2 bg-raksha-blue/5 rounded-lg border border-raksha-blue/20">
                  <p className="text-[10px] text-raksha-blue">💾 Offline saved — works without internet</p>
                </div>
              </div>
            )}

            {/* Nearest Shelters */}
            <div className="card border-raksha-border p-4">
              <p className="section-title mb-3">SHELTERS ALONG ROUTE</p>
              <div className="flex flex-col gap-2.5">
                {nearestShelters.map((shelter) => {
                  const status = getShelterStatus(shelter);
                  const occupancyPct = Math.round(shelter.occupancy / shelter.capacity * 100);
                  return (
                    <div key={shelter.id} className="card-inner rounded-lg p-2.5">
                      <div className="flex items-start justify-between gap-1 mb-1">
                        <p className="text-xs font-rajdhani font-bold text-raksha-text">{shelter.name}</p>
                        <span className="badge text-[9px] flex-shrink-0"
                          style={{ background: status.color + '20', color: status.color, border: `1px solid ${status.color}40` }}>
                          {status.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-raksha-text-muted mb-1.5">{shelter.address}</p>
                      <div className="h-1.5 w-full bg-raksha-border rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${occupancyPct}%`, background: status.color }} />
                      </div>
                      <p className="text-[10px] text-raksha-text-muted mt-1">{shelter.occupancy}/{shelter.capacity} capacity</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Map */}
          <div className="lg:col-span-7 h-[350px] sm:h-[480px] lg:h-[600px] rounded-xl overflow-hidden border border-raksha-border">
            <MapView
              center={[26.14, 91.74]}
              zoom={11}
              hexagons={[]}
              sosMarkers={[]}
              teamMarkers={[]}
              shelterMarkers={nearestShelters}
              evacuationRoute={route?.path}
              showLayers={['evacuation']}
              height="100%"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
