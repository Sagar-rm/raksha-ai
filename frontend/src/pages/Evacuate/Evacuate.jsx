import { useState, useEffect } from 'react';
import MapView from '../../components/MapView/MapView';
import { getEvacuationRoute } from '../../services/aiService';
import { fetchNearbyShelters } from '../../services/shelterService';

export default function Evacuate() {
  const [disasterType, setDisasterType] = useState('flood');
  const [profile, setProfile] = useState('foot');
  const [route, setRoute] = useState(null);
  const [loading, setLoading] = useState(false);
  const [shelters, setShelters] = useState([]);
  const [userLat, setUserLat] = useState(26.1445);
  const [userLng, setUserLng] = useState(91.7362);
  const [locationLabel, setLocationLabel] = useState('Guwahati, Assam (default)');
  const [_destinationShelter, setDestinationShelter] = useState(null);

  const DISASTER_OPTIONS = [
    { value: 'flood', label: 'Flood' },
    { value: 'cyclone', label: 'Cyclone' },
    { value: 'earthquake', label: 'Earthquake' },
    { value: 'heatwave', label: 'Heatwave' },
    { value: 'fire', label: 'Fire' },
  ];

  const PROFILE_OPTIONS = [
    { value: 'foot', label: 'Walking' },
    { value: 'driving', label: 'Driving' },
    { value: 'cycling', label: 'Cycling' },
  ];

  useEffect(() => {
    fetchNearbyShelters(userLat, userLng)
      .then((data) => setShelters(Array.isArray(data) ? data.slice(0, 5) : []))
      .catch(() => setShelters([]));
  }, [userLat, userLng]);

  const handleGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLat(pos.coords.latitude);
          setUserLng(pos.coords.longitude);
          setLocationLabel(`${pos.coords.latitude.toFixed(4)}°N, ${pos.coords.longitude.toFixed(4)}°E`);
        },
        () => setLocationLabel('GPS unavailable — using default location')
      );
    }
  };

  const handleFindRoute = async () => {
    setLoading(true);
    try {
      const result = await getEvacuationRoute(userLat, userLng, disasterType, profile);
      setRoute(result);
      if (result.destination) {
        setDestinationShelter(result.destination);
      }
    } finally {
      setLoading(false);
    }
  };

  const shelterMarkers = shelters
    .filter((s) => s.lat && s.lng)
    .map((s, i) => ({
      lat: s.lat,
      lng: s.lng,
      id: s.id || i,
      name: s.name,
      address: s.address,
      popup: (
        <div className="text-xs">
          <p className="font-bold text-blue-500 mb-1">{s.name}</p>
          <p>{s.address || 'Address unavailable'}</p>
        </div>
      ),
    }));

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner">
        <div className="mb-6">
          <h1 className="page-title">Evacuation Route Finder</h1>
          <p className="page-subtitle">Find the safest route to the nearest emergency shelter</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Controls */}
          <div className="lg:col-span-2 space-y-4">
            <div className="card p-5">
              <h2 className="section-title">Your Situation</h2>
              <div className="space-y-4">
                <div>
                  <label className="label">Disaster type</label>
                  <select value={disasterType} onChange={(e) => setDisasterType(e.target.value)} className="select">
                    {DISASTER_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">Your location</label>
                  <div className="flex gap-2">
                    <div className="flex-1 input bg-rs-surface-2 text-xs text-rs-text-3 flex items-center truncate">
                      {locationLabel}
                    </div>
                    <button onClick={handleGPS} className="btn btn-secondary btn-sm flex-shrink-0" title="Use GPS">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="label">Travel mode</label>
                  <select value={profile} onChange={(e) => setProfile(e.target.value)} className="select">
                    {PROFILE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>

                <button onClick={handleFindRoute} disabled={loading} className="btn btn-primary w-full">
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                      </svg>
                      Finding route…
                    </span>
                  ) : 'Find Evacuation Route'}
                </button>
              </div>
            </div>

            {/* Route details */}
            {route && (
              <div className="card p-5 animate-fade-in">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="section-title mb-0">Route Details</h2>
                  {route.source && route.source !== 'osrm' && (
                    <span className="badge bg-amber-900/30 text-amber-400 text-xs">
                      {route.source === 'fallback-straight-line' ? 'Estimated (Straight Line)' : 'Demo Fallback'}
                    </span>
                  )}
                  {route.source === 'osrm' && (
                    <span className="badge bg-emerald-900/30 text-emerald-400 text-xs">OSRM Routing</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border text-center">
                    <p className="text-xs text-rs-text-3">Distance</p>
                    <p className="font-rajdhani font-bold text-lg text-rs-text">{route.distance_km ? `${route.distance_km} km` : route.distance}</p>
                  </div>
                  <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border text-center">
                    <p className="text-xs text-rs-text-3">Walking Time</p>
                    <p className="font-rajdhani font-bold text-lg text-rs-text">{route.walking_time_min ? `${route.walking_time_min} min` : route.walkingTime}</p>
                  </div>
                  <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border text-center">
                    <p className="text-xs text-rs-text-3">By Vehicle</p>
                    <p className="font-rajdhani font-bold text-lg text-rs-text">{route.vehicle_time_min ? `${route.vehicle_time_min} min` : route.vehicleTime}</p>
                  </div>
                  <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border text-center">
                    <p className="text-xs text-rs-text-3">Status</p>
                    <span className={`badge text-xs ${route.status === 'clear' ? 'badge-safe' : 'badge-warning'}`}>
                      {route.status || 'Unknown'}
                    </span>
                  </div>
                </div>

                {route.destination && (
                  <p className="mt-2 text-sm text-rs-text-2">
                    Destination: <span className="font-medium">{route.destination}</span>
                  </p>
                )}

                {route.warnings?.length > 0 && (
                  <div className="mt-3 p-3 bg-amber-900/20 border border-amber-800/50 rounded-lg">
                    <p className="text-xs font-semibold text-amber-400 mb-1">Warnings</p>
                    <ul className="list-disc list-inside text-xs text-amber-300 space-y-0.5">
                      {route.warnings.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  </div>
                )}

                <button onClick={handleFindRoute}
                  className="btn btn-sm w-full mt-3 bg-amber-900/20 text-amber-400 border border-amber-800/50 hover:bg-amber-800/30 text-xs">
                  Recalculate Route
                </button>
              </div>
            )}

            {/* Nearby shelters list */}
            <div className="card p-5">
              <h2 className="section-title">Nearby Shelters</h2>
              {shelters.length === 0 ? (
                <p className="text-xs text-rs-text-3 italic">No shelters loaded. Use GPS to find nearby ones.</p>
              ) : (
                <div className="space-y-2">
                  {shelters.map((s, i) => (
                    <div key={s.id || i} className="flex items-center gap-3 p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                      <div className="w-7 h-7 rounded-lg bg-blue-900/20 text-rs-blue text-xs flex items-center justify-center font-bold flex-shrink-0">{i + 1}</div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-xs text-rs-text truncate">{s.name}</p>
                        <p className="text-[11px] text-rs-text-3">{s.distance || 'Distance unavailable'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Map */}
          <div className="lg:col-span-3 card overflow-hidden" style={{ height: '480px' }}>
            <MapView
              center={[userLat, userLng]}
              zoom={12}
              shelterMarkers={shelterMarkers}
              evacuationRoute={route?.path}
              showLayers={['evacuation']}
              userLocation={{ lat: userLat, lng: userLng }}
              height="100%"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
