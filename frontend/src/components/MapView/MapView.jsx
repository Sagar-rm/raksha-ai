import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Polyline, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getRiskColor } from '../../utils/riskCalculator';
import { formatNumber } from '../../utils/riskCalculator';

// Fix Leaflet default marker icon issue with Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const createDivIcon = (html, className = '') =>
  L.divIcon({ html, className: `custom-map-icon ${className}`, iconSize: [32, 32], iconAnchor: [16, 16] });

const SOSIcon = createDivIcon(`
  <div style="width:28px;height:28px;background:rgba(255,59,92,0.9);border:2px solid #ff3b5c;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 0 12px rgba(255,59,92,0.6);">
    🆘
  </div>`, 'sos-icon');

const TeamIcon = createDivIcon(`
  <div style="width:28px;height:28px;background:rgba(0,229,160,0.9);border:2px solid #00e5a0;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 0 10px rgba(0,229,160,0.4);">
    🚁
  </div>`, 'team-icon');

const ShelterIcon = createDivIcon(`
  <div style="width:28px;height:28px;background:rgba(45,212,245,0.9);border:2px solid #2dd4f5;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 0 10px rgba(45,212,245,0.4);">
    🏠
  </div>`, 'shelter-icon');

// Map recenter helper
function MapController({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center) map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

export default function MapView({
  center = [22.5, 82.0],
  zoom = 5,
  hexagons = [],
  sosMarkers = [],
  teamMarkers = [],
  shelterMarkers = [],
  evacuationRoute = null,
  showLayers = ['risk'],
  height = '100%',
  onZoneClick,
  className = '',
}) {
  const mapRef = useRef(null);

  const DARK_TILE = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
  const DARK_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

  return (
    <div className={`relative overflow-hidden rounded-xl ${className}`} style={{ height }}>
      <MapContainer
        center={center}
        zoom={zoom}
        style={{ height: '100%', width: '100%', background: '#080c14' }}
        ref={mapRef}
        zoomControl={true}
      >
        <MapController center={center} zoom={zoom} />

        {/* Dark tile layer */}
        <TileLayer url={DARK_TILE} attribution={DARK_ATTR} />

        {/* Risk Hexagons (shown as circles for demo) */}
        {showLayers.includes('risk') && hexagons.map((hex, i) => (
          <CircleMarker
            key={`hex-${i}`}
            center={[hex.lat, hex.lng]}
            radius={22}
            pathOptions={{
              fillColor: getRiskColor(hex.risk),
              fillOpacity: 0.35,
              color: getRiskColor(hex.risk),
              weight: 1,
              opacity: 0.7,
            }}
            eventHandlers={{ click: () => onZoneClick && onZoneClick(hex) }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-bold mb-1" style={{ color: getRiskColor(hex.risk) }}>
                  {hex.name}
                </p>
                <p>Risk Score: <strong>{hex.risk}/100</strong></p>
                {hex.population && <p>Population: {formatNumber(hex.population)}</p>}
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {/* SOS Markers */}
        {showLayers.includes('rescue') && sosMarkers.map((sos) => (
          <Marker key={`sos-${sos.id}`} position={[sos.lat, sos.lng]} icon={SOSIcon}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-red-400 mb-1">🆘 SOS Active</p>
                <p>{sos.message}</p>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Rescue Team Markers */}
        {showLayers.includes('rescue') && teamMarkers.map((team) => (
          <Marker key={`team-${team.id}`} position={[team.lat, team.lng]} icon={TeamIcon}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-green-400 mb-1">🚁 {team.name}</p>
                <p>{team.agency}</p>
                <p>Status: <strong>{team.status}</strong></p>
                {team.task && <p className="mt-1">{team.task}</p>}
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Shelter Markers */}
        {showLayers.includes('evacuation') && shelterMarkers.map((shelter) => (
          <Marker key={`shelter-${shelter.id}`} position={[shelter.lat, shelter.lng]} icon={ShelterIcon}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-cyan-400 mb-1">🏠 {shelter.name}</p>
                <p>{shelter.address}</p>
                <p>Capacity: {shelter.occupancy}/{shelter.capacity}</p>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Evacuation Route */}
        {showLayers.includes('evacuation') && evacuationRoute && (
          <Polyline
            positions={evacuationRoute}
            pathOptions={{ color: '#00e5a0', weight: 3, dashArray: '8 4', opacity: 0.9 }}
          />
        )}
      </MapContainer>

      {/* Map overlay style tag */}
      <style>{`
        .custom-map-icon { background: none !important; border: none !important; }
        .leaflet-pane { z-index: 400; }
        .leaflet-control-container { z-index: 500; }
      `}</style>
    </div>
  );
}
