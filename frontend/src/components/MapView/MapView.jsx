import { useTranslation } from '../../hooks/useTranslation';
import { useEffect, useRef, useState } from 'react';
import {
  MapContainer, TileLayer, CircleMarker, Popup,
  Polyline, Marker, useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getRiskColor, formatNumber } from '../../utils/riskCalculator';
import { isValidLatLng } from '../../utils/latlng';
import { formatAbsoluteTime } from '../../utils/timestamp';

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
const QUAKE_ICON   = makeDivIcon('#FFF7ED', '#EA580C', '〰️');
const ALERT_ICON   = makeDivIcon('#FFF7ED', '#EA580C', '⚠️');

const formatQuakeDateTime = (iso) => formatAbsoluteTime(iso, {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
}) || '';

function MapController({ center, zoom, fitPoints, onPick }) {
  const map = useMap();
  useEffect(() => {
    if (!onPick) return;
    const pick = e => onPick(e.latlng.wrap());
    map.on('click', pick);
    return () => map.off('click', pick);
  }, [map, onPick]);
  const bounds = fitPoints?.length > 1 ? JSON.stringify(fitPoints) : null;
  const [lat, lng] = center;
  useEffect(() => {
    if (bounds) {
      map.fitBounds(JSON.parse(bounds), { padding: [30, 30], maxZoom: 16, animate: false });
    } else if (isValidLatLng(lat, lng)) {
      map.setView([lat, lng], zoom);
    }
  }, [lat, lng, bounds, zoom, map]);
  return null;
}

// Accept either old-style (sosMarkers/teamMarkers) or new generic markers prop.
// Generic markers use React elements for popup content (no dangerouslySetInnerHTML).
export default function MapView({
  center = [22.5, 82.0],
  zoom = 5,
  fitPoints,
  hexagons = [],
  sosMarkers = [],
  teamMarkers = [],
  shelterMarkers = [],
  earthquakeMarkers = [], // USGS epicenters: [{id, lat, lng, magnitude, location, depth_km, time, url, distance_km?}]
  markers = [],           // generic: [{lat, lng, popup?: ReactNode, color?}]
  jeevanMarker = null,    // optional live Jeevan score: {lat, lng, score, level, location, sources, missing_inputs}
  evacuationRoute = null,
  showLayers = ['risk'],
  height = '100%',
  onZoneClick,
  onPick,
  userLocation = null,
  className = '',
}) {
  const tr = useTranslation();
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
          <p className="text-sm text-rs-text-3">{tr('ui.mapLocationUnavailable')}</p>
        </div>
      ) : (
        <MapContainer
          center={validCenter}
          zoom={zoom}
          style={{ height: '100%', width: '100%' }}
          ref={mapRef}
          zoomControl={true}
        >
          <MapController center={validCenter} zoom={zoom} fitPoints={fitPoints} onPick={onPick} />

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
                    <p>{tr('ui.riskScore')} <strong>{hex.risk}/100</strong></p>
                    {hex.population && <p>{tr('ui.population')} {formatNumber(hex.population)}</p>}
                    {hex.source === 'demo-fallback' && <p className="text-xs text-rs-text-4 mt-1">{tr('ui.demoDataNotLive')}</p>}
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
                    <p className="font-bold text-red-500 mb-1">{tr('ui.sosActive')}</p>
                    <p>{sos.message}</p>
                    {sos.source === 'demo-fallback' && <p className="text-xs text-rs-text-4 mt-1">{tr('ui.demoDataNotLive')}</p>}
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
                    <p>{tr('ui.status')} <strong>{tr(team.status)}</strong></p>
                    {team.task && <p className="mt-1">{team.task}</p>}
                    {team.source === 'demo-fallback' && <p className="text-xs text-rs-text-4 mt-1">{tr('ui.demoDataNotLive')}</p>}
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
                    {shelter.capacity && <p>{tr('ui.capacity')} {shelter.occupancy ?? '?'}/{shelter.capacity}</p>}
                    {shelter.source === 'demo-fallback' && <p className="text-xs text-rs-text-4 mt-1">{tr('ui.demoDataNotLive')}</p>}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* USGS Earthquake Epicenters */}
          {earthquakeMarkers.map((eq) => {
            if (!isValidLatLng(eq.lat, eq.lng)) return null;
            return (
              <Marker key={`quake-${eq.id}`} position={[eq.lat, eq.lng]} icon={QUAKE_ICON}>
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold mb-1" style={{ color: '#EA580C' }}>
                      M {typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '—'} {tr('core.earthquake')}
                    </p>
                    <p>{eq.location}</p>
                    <p>{tr('ui.depth2')} <strong>{eq.depth_km != null ? `${eq.depth_km} km` : tr('ui.unavailable2')}</strong></p>
                    {eq.distance_km != null && <p>{tr('ui.distance')} <strong>{eq.distance_km} km</strong></p>}
                    {eq.time && <p>{formatQuakeDateTime(eq.time)}</p>}
                    {eq.url && (
                      <p className="mt-1">
                        <a href={eq.url} target="_blank" rel="noopener noreferrer" className="text-rs-blue">
                          {tr('ui.usgsEvent')}
                        </a>
                      </p>
                    )}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Live Jeevan risk score marker for the user's chosen location */}
          {jeevanMarker && isValidLatLng(jeevanMarker.lat, jeevanMarker.lng) && typeof jeevanMarker.score === 'number' && (
            <CircleMarker
              center={[jeevanMarker.lat, jeevanMarker.lng]}
              radius={20}
              pathOptions={{
                fillColor: getRiskColor(jeevanMarker.score),
                fillOpacity: 0.45,
                color: getRiskColor(jeevanMarker.score),
                weight: 2,
                opacity: 0.9,
              }}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-bold mb-1">{tr('core.jeevanRiskScore')}</p>
                  <p>{tr('ui.score')} <strong>{jeevanMarker.score}/100</strong> ({tr(jeevanMarker.level || 'Unknown')})</p>
                  {jeevanMarker.location && <p>{jeevanMarker.location}</p>}
                  {jeevanMarker.sources?.length > 0 && <p>{tr('ui.sources')} {jeevanMarker.sources.join(', ')}</p>}
                  {jeevanMarker.missing_inputs?.length > 0 && (
                    <p>{tr('ui.unavailableInputs')} {jeevanMarker.missing_inputs.map(tr).join(', ')}</p>
                  )}
                  <p className="mt-1">{tr('ui.experimentalRuleBasedScoreNotAnOfficial')}</p>
                </div>
              </Popup>
            </CircleMarker>
          )}

          {/* Generic markers (popup content as React elements — no dangerouslySetInnerHTML) */}
          {markers.map((m, i) => {
            if (!isValidLatLng(m.lat, m.lng)) return null;
            const icon = m.color === 'red' ? SOS_ICON : m.color === 'alert' ? ALERT_ICON : m.color === 'team' ? TEAM_ICON : SHELTER_ICON;
            return (
              <Marker key={`m-${m.id ?? i}`} position={[m.lat, m.lng]} icon={icon}>
                {m.popup && <Popup>{m.popup}</Popup>}
              </Marker>
            );
          })}

          {/* User location marker */}
          {userLocation && isValidLatLng(userLocation.lat, userLocation.lng) && (
            <Marker position={[userLocation.lat, userLocation.lng]} icon={USER_ICON}>
              <Popup><div className="text-xs font-bold text-blue-500">{tr('ui.yourLocation')}</div></Popup>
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
      {(sosMarkers.length > 0 || teamMarkers.length > 0 || shelterMarkers.length > 0 || earthquakeMarkers.length > 0 || markers.length > 0 || jeevanMarker) && (
        <div className="absolute bottom-3 left-3 bg-rs-surface border border-rs-border rounded-lg p-2 z-[1000] shadow-card-lg">
          <div className="flex flex-col gap-1 text-[10px]">
            {jeevanMarker && typeof jeevanMarker.score === 'number' && (
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full inline-block" style={{ background: getRiskColor(jeevanMarker.score) }} />
                {tr('ui.jeevanScoreYourLocation')}
              </span>
            )}
            {markers.length > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-orange-500 border border-orange-600 inline-block" />{tr('core.alerts')}</span>
            )}
            {sosMarkers.length > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-500 border border-red-600 inline-block" />SOS</span>
            )}
            {teamMarkers.length > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500 border border-emerald-600 inline-block" />{tr('ui.teams')}</span>
            )}
            {shelterMarkers.length > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-blue-500 border border-blue-600 inline-block" />{tr('core.shelters')}</span>
            )}
            {earthquakeMarkers.length > 0 && (
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-orange-500 border border-orange-600 inline-block" />{tr('ui.usgsEarthquakes')}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
