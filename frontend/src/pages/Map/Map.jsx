import { useState, useEffect } from 'react';
import MapView from '../../components/MapView/MapView';
import { fetchRiskMap } from '../../services/disasterService';
import useAppStore from '../../store/useAppStore';

const DISASTER_FILTER_TYPES = ['flood', 'cyclone', 'earthquake', 'heatwave', 'landslide'];

export default function MapPage() {
  const [hexagons, setHexagons] = useState([]);
  const [activeFilters, setActiveFilters] = useState(DISASTER_FILTER_TYPES);
  const [loading, setLoading] = useState(true);
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const rescueTeams = useAppStore((s) => s.rescueTeams);

  useEffect(() => {
    fetchRiskMap({})
      .then(setHexagons)
      .catch(() => setHexagons([]))
      .finally(() => setLoading(false));
  }, []);

  const toggleFilter = (type) => {
    setActiveFilters((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const filteredHex = hexagons.filter((h) =>
    activeFilters.includes(h.type?.toLowerCase())
  );

  // Alert markers from active store alerts
  const alertMarkers = activeAlerts
    .filter((a) => a.lat && a.lng)
    .map((a) => ({
      lat: a.lat,
      lng: a.lng,
      popup: `<strong>${a.name}</strong><br/>${a.location}<br/>Severity: ${a.severity}`,
      color: 'red',
    }));

  // Team markers from store
  const teamMarkers = rescueTeams.filter((t) => t.lat && t.lng);

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner">
        <div className="mb-4">
          <h1 className="page-title">Disaster Risk Map</h1>
          <p className="page-subtitle">Risk zones, active alerts, and rescue team positions</p>
        </div>

        {/* Demo data notice */}
        <div className="alert-banner-warning mb-4">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>Risk zones are simulated demo data. Connect live risk models for real-time assessment.</span>
        </div>

        {/* Controls */}
        <div className="card p-4 mb-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <div>
              <span className="section-title mb-2 inline-block">Filter by disaster type</span>
              <div className="flex flex-wrap gap-2">
                {DISASTER_FILTER_TYPES.map((type) => (
                  <button
                    key={type}
                    onClick={() => toggleFilter(type)}
                    className={`pill capitalize cursor-pointer transition-colors text-xs ${
                      activeFilters.includes(type)
                        ? 'bg-rs-blue text-white border-rs-blue'
                        : 'hover:bg-rs-border'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:ml-auto flex flex-wrap gap-3 text-xs text-rs-text-3">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-red-900/20 border border-red-800/50 inline-block" />
                Active Alerts ({activeAlerts.length})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-900/20 border border-emerald-800/50 inline-block" />
                Rescue Teams ({teamMarkers.length})
              </span>
            </div>
          </div>
        </div>

        {/* Map */}
        <div className="card overflow-hidden" style={{ height: '65vh' }}>
          {loading ? (
            <div className="flex items-center justify-center h-full bg-rs-surface-2">
              <div className="text-center">
                <svg className="w-6 h-6 animate-spin text-rs-blue mx-auto mb-2" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                <p className="text-sm text-rs-text-3">Loading risk data…</p>
              </div>
            </div>
          ) : (
            <MapView
              center={[22.5, 82.0]}
              zoom={5}
              hexagons={filteredHex}
              teamMarkers={teamMarkers}
              markers={alertMarkers}
              showLayers={['risk', 'rescue']}
              height="100%"
            />
          )}
        </div>

        {/* Active alerts list below map */}
        {activeAlerts.length > 0 && (
          <div className="mt-4">
            <h3 className="section-title">Active Alerts on Map</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {activeAlerts.map((alert) => (
                <div key={alert.id} className="card p-3 flex items-start gap-3">
                  <span className={`w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0 ${
                    alert.severity === 'critical' ? 'bg-red-600 animate-pulse' :
                    alert.severity === 'high' ? 'bg-amber-500' : 'bg-orange-400'
                  }`} />
                  <div>
                    <p className="font-medium text-sm text-rs-text">{alert.name}</p>
                    <p className="text-xs text-rs-text-3">{alert.location}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
