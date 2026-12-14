import { useEffect, useRef, useState } from 'react';
import {
  MapContainer, TileLayer, CircleMarker, Popup,
  Polyline, Marker, useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getRiskColor, formatNumber } from '../../utils/riskCalculator';
import { isValidLatLng } from '../../utils/latlng';

// Leaflet default marker icons served from local package assets (no CDN).
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const makeDivIcon = (bg, border, emoji) =>
  L.divIcon({
    html: `<div style="width:30px;height:30px;background:${bg};border:2px solid ${border};border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,0.4);">${emoji}</div>`,
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

const SOS_ICON     = makeDivIcon('#FEF2F2', '#DC2626', '🆘');
const TEAM_ICON    = makeDivIcon('#F0FDF4', '#16A34A', '🚁');
const SHELTER_ICON = makeDivIcon('#EFF6FF', '#3B82F6', '🏠');
const USER_ICON    = makeDivIcon('#EFF6FF', '#3B82F6', '📍');

function MapController({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center && isValidLatLng(center[0], center[1])) {
      map.setView(center, zoom);
    }
  }, [center, zoom, map]);
  return null;
}

// Accept either old-style (sosMarkers/teamMarkers) or new generic markers prop.
// Generic markers use React elements for popup content (no dangerouslySetInnerHTML).
export default function MapView({
  center = [22.5, 82.0],
  zoom = 5,
  hexagons = [],
  sosMarkers = [],
  teamMarkers = [],
  shelterMarkers = [],
  markers = [],           // generic: [{lat, lng, popup?: ReactNode, color?}]
  evacuationRoute = null,
  showLayers = ['risk'],
  height = '100%',
  onZoneClick,
  userLocation = null,
  className = '',
}) {
  const mapRef = useRef(null);

  // Primary: OpenStreetMap Standard tiles (no API key required)
  const OSM_TILE = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  
  // Fallback: CARTO Dark Matter (no API key required for reasonable usage)
  const CARTO_TILE = 'https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png';
  const CARTO_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

  const validCenter = isValidLatLng(center[0], center[1]) ? center : [22.5, 82.0];

  // State to track tile layer fallback
  const [useFallback, setUseFallback] = useState(false);

  return (
    <div className={`relative overflow-hidden rounded-lg border border-rs-border ${className}`} style={{ height }}>
      {!isValidLatLng(center[0], center[1]) ? (
        <div className="absolute inset-0 flex items-center justify-center bg-rs-surface-2">
          <p className="text-sm text-rs-text-3">Map location unavailable.</p>
        </div>
      ) : (
        <MapContainer
          center={validCenter}
          zoom={zoom}
          style={{ height: '100%', width: '100%' }}
          ref={mapRef}
          zoomControl={true}
        >
          <MapController center={validCenter} zoom={zoom} />

          {/* Primary: OpenStreetMap Standard tiles */}
          {!useFallback && (
            <TileLayer
              url={OSM_TILE}
              attribution={OSM_ATTR}
              onTileError={(e) => {
                console.warn('OSM tile failed, falling back to CARTO Dark Matter:', e);
                setUseFallback(true);
              }}
            />
          )}
          
          {/* Fallback: CARTO Dark Matter */}
          {useFallback && (
            <TileLayer
              url={CARTO_TILE}
              attribution={CARTO_ATTR}
              onTileError={(e) => {
                console.error('CARTO fallback tile also failed:', e);
              }}
            />
          )}

          {/* Risk Hexagons */}
          {showLayers.includes('risk') && hexagons.map((hex, i) => {
            if (!isValidLatLng(hex.lat, hex.lng)) return null;
            return (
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
                    <p className="font-bold mb-1" style={{ color: getRiskColor(hex.risk) }}>{hex.name}</p>
                    <p>Risk Score: <strong>{hex.risk}/100</strong></p>
                    {hex.population && <p>Population: {formatNumber(hex.population)}</p>}
                    {hex.source === 'demo-fallback' && <p className="text-xs text-rs-text-4 mt-1">Demo data — not live</p>}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

          {/* SOS Markers */}
          {showLayers.includes('rescue') && sosMarkers.map((sos) => {
            if (!isValidLatLng(sos.lat, sos.lng)) return null;
            return (
              <Marker key={`sos-${sos.id}`} position={[sos.lat, sos.lng]} icon={SOS_ICON}>
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-red-500 mb-1">SOS Active</p>
                    <p>{sos.message}</p>
                    {sos.source === 'demo-fallback' && <p className="text-xs text-rs-text-4 mt-1">Demo data — not live</p>}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Rescue Team Markers */}
          {showLayers.includes('rescue') && teamMarkers.map((team) => {
            if (!isValidLatLng(team.lat, team.lng)) return null;
            return (
              <Marker key={`team-${team.id}`} position={[team.lat, team.lng]} icon={TEAM_ICON}>
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-emerald-500 mb-1">{team.name}</p>
                    <p>{team.agency}</p>
                    <p>Status: <strong>{team.status}</strong></p>
                    {team.task && <p className="mt-1">{team.task}</p>}
                    {team.source === 'demo-fallback' && <p className="text-xs text-rs-text-4 mt-1">Demo data — not live</p>}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Shelter Markers */}
          {showLayers.includes('evacuation') && shelterMarkers.map((shelter) => {
            if (!isValidLatLng(shelter.lat, shelter.lng)) return null;
            return (
              <Marker key={`shelter-${shelter.id}`} position={[shelter.lat, shelter.lng]} icon={SHELTER_ICON}>
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-blue-500 mb-1">{shelter.name}</p>
                    <p>{shelter.address}</p>
                    {shelter.capacity && <p>Capacity: {shelter.occupancy ?? '?'}/{shelter.capacity}</p>}
                    {shelter.source === 'demo-fallback' && <p className="text-xs text-rs-text-4 mt-1">Demo data — not live</p>}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Generic markers (popup content as React elements — no dangerouslySetInnerHTML) */}
          {markers.map((m, i) => {
            if (!isValidLatLng(m.lat, m.lng)) return null;
            const icon = m.color === 'red' ? SOS_ICON : SHELTER_ICON;
            return (
              <Marker key={`m-${i}`} position={[m.lat, m.lng]} icon={icon}>
                {m.popup && <Popup>{m.popup}</Popup>}
              </Marker>
            );
          })}

          {/* User location marker */}
          {userLocation && isValidLatLng(userLocation.lat, userLocation.lng) && (
            <Marker position={[userLocation.lat, userLocation.lng]} icon={USER_ICON}>
              <Popup><div className="text-xs font-bold text-blue-500">Your Location</div></Popup>
            </Marker>
          )}

          {/* Evacuation Route */}
        {evacuationRoute && Array.isArray(evacuationRoute) && evacuationRoute.length > 0 && (
          <Polyline
            positions={evacuationRoute.filter((p) => isValidLatLng(p[0], p[1]))}
            pathOptions={{ color: '#3B82F6', weight: 3, dashArray: '8 4', opacity: 0.9 }}
          />
        )}
        </MapContainer>
      )}

      {/* Legend */}
      {(sosMarkers.length > 0 || teamMarkers.length > 0 || shelterMarkers.length > 0) && (
        <div className="absolute bottom-3 left-3 bg-rs-surface border border-rs-border rounded-lg p-2 z-[1000] shadow-card-lg">
          <div className="flex flex-col gap-1 text-[10px]">
            {sosMarkers.length > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-500 border border-red-600 inline-block" />SOS</span>
            )}
            {teamMarkers.length > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500 border border-emerald-600 inline-block" />Teams</span>
            )}
            {shelterMarkers.length > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-blue-500 border border-blue-600 inline-block" />Shelters</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
