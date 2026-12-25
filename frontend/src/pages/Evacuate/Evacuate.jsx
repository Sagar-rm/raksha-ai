import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import LocationPicker from '../../components/LocationPicker';
import { useUpdates } from '../../hooks/useUpdates';
import MapView from '../../components/MapView/MapView';
import { getEvacuationRoute } from '../../services/aiService';
import { fetchNearbyShelters } from '../../services/shelterService';
import { fetchAlerts } from '../../services/alertService';
import { formatAbsoluteTime } from '../../utils/timestamp';

const SEVERITY_RANK = { critical: 4, high: 3, moderate: 2, low: 1 };

export default function Evacuate() {
  const tr = useTranslation();
  const [params] = useSearchParams();
  const [userLocation, setUserLocation] = useState(null);
  const [selected, setSelected] = useState(params.get('shelter') || '');
  const [revision, reload] = useState(0);
  useUpdates('shelter', () => reload(n => n + 1));
  const [alertRevision, reloadAlerts] = useState(0);
  useUpdates('alert', () => reloadAlerts(n => n + 1));
  const [alerts, setAlerts] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState(null);
  const request = useRef(0);
  const [route, setRoute] = useState(null);
  const [routeError, setRouteError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [shelters, setShelters] = useState([]);
  const [sheltersError, setSheltersError] = useState(null);
  const [looking, setLooking] = useState(false);
  const hasLocation = userLocation?.lat != null && userLocation?.lng != null;
  const userLat = hasLocation ? userLocation.lat : null;
  const userLng = hasLocation ? userLocation.lng : null;

  const destination = selected ? shelters.find(s => String(s.id) === selected) : shelters[0];
  useEffect(() => {
    request.current++;
    setRoute(null);
    setLoading(false);
    setRouteError(null);
  }, [userLocation, selected, destination?.id, destination?.lat, destination?.lng]);

  useEffect(() => {
    if (!hasLocation) {
      setShelters([]);
      setSheltersError(null);
      return;
    }
    let cancelled = false;
    setLooking(true);
    setSheltersError(null);
    fetchNearbyShelters(userLat, userLng)
      .then((data) => {
        if (!cancelled) setShelters(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setShelters([]);
        setSheltersError(err?.response?.data?.detail || err?.message || 'Unable to load nearby shelters.');
      }).finally(() => { if (!cancelled) setLooking(false); });
    return () => { cancelled = true; };
  }, [hasLocation, userLat, userLng, revision]);

  // Active alerts recorded within 200 km drive the evacuation advisory. The
  // route itself is only computed after the user asks for it; alerts never
  // issue an official evacuation order.
  useEffect(() => {
    if (!hasLocation) {
      setAlerts([]);
      setAlertsError(null);
      setAlertsLoading(false);
      return undefined;
    }
    let cancelled = false;
    setAlertsLoading(true);
    setAlertsError(null);
    fetchAlerts({
      include_inactive: 'false',
      user_lat: userLat,
      user_lng: userLng,
      nearby_only: 'true',
      radius_km: 200,
    })
      .then((data) => {
        if (!cancelled) setAlerts(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setAlerts([]);
        setAlertsError(err?.response?.data?.detail || err.message || 'Unable to load nearby alerts.');
      })
      .finally(() => {
        if (!cancelled) setAlertsLoading(false);
      });
    return () => { cancelled = true; };
  }, [hasLocation, userLat, userLng, alertRevision]);

  const highestAlert = alerts.reduce((best, alert) => {
    if (!best) return alert;
    return (SEVERITY_RANK[alert.severity] || 0) > (SEVERITY_RANK[best.severity] || 0) ? alert : best;
  }, null);
  const routeDisaster = ['flood', 'cyclone', 'heatwave', 'earthquake', 'landslide', 'storm'].includes(highestAlert?.disaster_type)
    ? highestAlert.disaster_type
    : 'unspecified';

  const alertMarkers = alerts
    .filter((a) => a.lat != null && a.lng != null)
    .map((a) => ({
      lat: a.lat,
      lng: a.lng,
      id: `alert-${a.id}`,
      color: 'alert',
      popup: (
        <div className="text-xs">
          <p className="font-bold text-orange-500 mb-1">{tr(a.disaster_type)} · {a.location_name}</p>
          <p>{tr('ui.severity')} {tr(a.severity)}</p>
          <p>{tr('ui.source')} {a.source || tr('ui.unknown')}</p>
          {a.expires_at && <p>{tr('ui.expires')} {formatAbsoluteTime(a.expires_at)}</p>}
        </div>
      ),
    }));

  const handleFindRoute = async () => {
    if (!destination || !hasLocation || loading) return;
    const id = ++request.current;
    setLoading(true);
    setRouteError(null);
    try {
      const result = await getEvacuationRoute(userLat, userLng, routeDisaster, 'driving', destination.id);
      if (id === request.current) setRoute(result);
    } catch (err) {
      if (id !== request.current) return;
      setRoute(null);
      setRouteError(err?.response?.data?.detail || 'Unable to calculate a road route.');
    } finally {
      if (id === request.current) setLoading(false);
    }
  };

  const shelterMarkers = shelters
    .filter((s) => s.lat != null && s.lng != null)
    .map((s, i) => ({
      lat: s.lat,
      lng: s.lng,
      id: s.id || i,
      name: s.name,
      address: s.address,
      popup: (
        <div className="text-xs">
          <p className="font-bold text-blue-500 mb-1">{s.name}</p>
          <p>{s.address || tr('ui.addressUnavailable')}</p>
          {s.distance_km != null && <p>{s.distance_km} {tr('ui.kmAway')}</p>}
        </div>
      ),
    }));

  const locationLabel = hasLocation
    ? `${userLat.toFixed(4)}, ${userLng.toFixed(4)} (${userLocation.source === 'gps' ? 'GPS' : userLocation.source === 'manual' ? tr('ui.manual') : tr('ui.previouslyConfirmed')})`
    : 'Location not set';

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner">
        <div className="mb-6">
          <h1 className="page-title">{tr('ui.evacuationRouteFinder')}</h1>
          <p className="page-subtitle">{tr('ui.planARoadRouteConfirmShelterAvailability')}</p>
        </div>

        {/* Evacuation advisory + active disaster alerts */}
        <div className="card p-5 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
            <h2 className="section-title mb-0">{tr('ui.evacuationAdvisoryActiveAlerts')}</h2>
            {hasLocation && highestAlert && (
              <span className={`badge text-xs ${highestAlert.severity === 'critical' ? 'badge-critical' : highestAlert.severity === 'high' ? 'badge-high' : 'badge-moderate'}`}>
                {tr(highestAlert.severity)} {tr('ui.alertNearby')}
              </span>
            )}
          </div>
          {!hasLocation ? (
            <p className="text-xs text-rs-text-3">
              {tr('ui.setOrConfirmYourLocationToCheck')}
            </p>
          ) : alertsLoading ? (
            <p className="text-xs text-rs-text-3">{tr('ui.checkingActiveDisasterAlertsNearYourLocation')}</p>
          ) : alertsError ? (
            <p role="alert" className="text-xs text-red-400">{tr('ui.unableToCheckNearbyAlerts')} {tr(alertsError)}</p>
          ) : alerts.length === 0 ? (
            <div>
              <p className="text-sm text-rs-text-2">{tr('ui.noActiveAdministratorOrOfficialAlertsAre')}</p>
              <p className="text-xs text-rs-text-3 mt-1">{tr('ui.thisDoesNotMeanConditionsAreSafe')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-amber-900/20 border border-amber-800/50">
                <p className="text-sm font-semibold text-amber-300">
                  {highestAlert?.severity === 'critical'
                    ? tr('ui.criticalAlertNearYouFollowOfficialEvacuation')
                    : highestAlert?.severity === 'high'
                    ? tr('ui.highSeverityAlertNearYouPrepareTo')
                    : tr('ui.activeAlertRecordedNearYouStayInformed')}
                </p>
                <p className="text-xs text-amber-300 mt-1">
                  {tr('ui.theAdvisoryIsActivatedByActiveAlerts')}
                </p>
              </div>
              <ul className="space-y-2">
                {alerts.slice(0, 5).map((alert) => (
                  <li key={alert.id} className="flex items-start gap-2 p-2 rounded-lg bg-rs-surface-2 border border-rs-border">
                    <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${alert.severity === 'critical' ? 'bg-red-600 animate-pulse' : alert.severity === 'high' ? 'bg-amber-500' : 'bg-orange-400'}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-rs-text truncate">
                        <span className="capitalize">{tr(alert.disaster_type)}</span> · {alert.location_name}
                      </p>
                      <p className="text-[11px] text-rs-text-3">
                        {tr('ui.severity')} {tr(alert.severity)} {tr('ui.source2')} {alert.source || tr('ui.unknown')}
                        {alert.expires_at ? ` ${tr('ui.expires2')} ${formatAbsoluteTime(alert.expires_at)}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Controls */}
          <div className="lg:col-span-2 space-y-4">
            <div className="card p-5">
              <h2 className="section-title">{tr('ui.yourSituation')}</h2>
              <div className="space-y-4">
                <div>
                  <h3 className="label">{tr('ui.yourLocation2')}</h3>
                  <LocationPicker value={userLocation} onChange={setUserLocation} />
                  <p className="text-xs text-rs-text-3">{tr(locationLabel)}</p>
                </div>
                <label className="block text-sm text-rs-text">{tr('ui.destinationShelter')}
                  <select className="select mt-1" value={selected} disabled={!hasLocation || looking}
                    onChange={e => setSelected(e.target.value)}>
                    <option value="">{tr('ui.nearestOpenShelter')}</option>
                    {selected && !destination && <option disabled value={selected}>{tr('ui.selectionUnavailable')}</option>}
                    {shelters.map(s => <option key={s.id} value={s.id}>{s.name} · {s.distance_km} km</option>)}
                  </select>
                </label>
                {destination && <div className="text-sm text-rs-text-2">
                  <strong>{destination.name}</strong><p>{destination.address}</p>
                  <p>{tr('ui.recordedOccupancy')} {destination.occupancy} / {destination.capacity}</p>
                  {destination.contact && <a href={`tel:${destination.contact}`}>{tr('ui.call')} {destination.contact}</a>}
                </div>}
                {selected && hasLocation && !looking && !destination && <p role="alert">{tr('ui.thisShelterIsUnavailableSelectAnotherDestination')}</p>}
                <p className="text-xs text-rs-text-3">{tr('ui.drivingEstimateViaOsrmCalculatingARoute')}</p>
                <button onClick={handleFindRoute} disabled={loading || looking || !hasLocation || !destination} className="btn btn-primary w-full">
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                      </svg>
                      {tr('ui.findingRoute')}
                    </span>
                  ) : tr('ui.findEvacuationRoute')}
                </button>
                {routeError && (
                  <p className="text-xs text-red-400">{tr(routeError)}</p>
                )}
              </div>
            </div>

            {/* Route details */}
            {route && (
              <div className="card p-5 animate-fade-in">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="section-title mb-0">{tr('ui.routeDetails')}</h2>
                  {route.source === 'osrm' ? (
                    <span className="badge bg-emerald-900/30 text-emerald-400 text-xs">OSRM Routing</span>
                  ) : (
                    <span className="badge bg-amber-900/30 text-amber-400 text-xs">{route.source || tr('ui.unknownSource')}</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border text-center">
                    <p className="text-xs text-rs-text-3">{tr('core.distance')}</p>
                    <p className="font-rajdhani font-bold text-lg text-rs-text">{route.distance_km != null ? `${route.distance_km} km` : tr('ui.unavailable2')}</p>
                  </div>
                  <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border text-center">
                    <p className="text-xs text-rs-text-3">{tr('ui.estimatedDrive')}</p>
                    <p className="font-rajdhani font-bold text-lg text-rs-text">{route.duration_min} min</p>
                  </div>
                  <div className="p-3 bg-rs-surface-2 rounded-lg border border-rs-border text-center">
                    <p className="text-xs text-rs-text-3">{tr('ui.roadStatus')}</p>
                    <span className="badge badge-warning text-xs">
                      {tr(route.status === 'clear' ? 'Clear' : route.status === 'unknown' || !route.status ? 'Unverified' : route.status)}
                    </span>
                  </div>
                </div>

                {route.destination && (
                  <p className="mt-2 text-sm text-rs-text-2">
                    {tr('ui.destination')} <span className="font-medium">{route.destination}</span>
                  </p>
                )}

                {route.warning && (
                  <p className="mt-2 text-xs text-amber-400">{tr(route.warning)}</p>
                )}

                {route.warnings?.length > 0 && (
                  <div className="mt-3 p-3 bg-amber-900/20 border border-amber-800/50 rounded-lg">
                    <p className="text-xs font-semibold text-amber-400 mb-1">{tr('ui.warnings')}</p>
                    <ul className="list-disc list-inside text-xs text-amber-300 space-y-0.5">
                      {route.warnings.map((w, i) => <li key={i}>{tr(w)}</li>)}
                    </ul>
                  </div>
                )}

                <button onClick={handleFindRoute}
                  className="btn btn-sm w-full mt-3 bg-amber-900/20 text-amber-400 border border-amber-800/50 hover:bg-amber-800/30 text-xs">
                  {tr('ui.recalculateRoute')}
                </button>
              </div>
            )}

            {/* Nearby shelters list */}
            <div className="card p-5">
              <h2 className="section-title">{tr('core.nearbyShelters')}</h2>
              {!hasLocation ? (
                <p className="text-xs text-rs-text-3 italic">{tr('ui.setYourLocationToLoadNearbyShelters')}</p>
              ) : looking ? <p>{tr('ui.loadingShelters')}</p> : sheltersError ? (
                <p className="text-xs text-red-400">{tr(sheltersError)}</p>
              ) : shelters.length === 0 ? (
                <p className="text-xs text-rs-text-3 italic">{tr('ui.noOpenSheltersAreRecordedForThis')}</p>
              ) : (
                <div className="space-y-2">
                  {shelters.map((s, i) => (
                    <div key={s.id || i} className="flex items-center gap-3 p-3 bg-rs-surface-2 rounded-lg border border-rs-border">
                      <div className="w-7 h-7 rounded-lg bg-blue-900/20 text-rs-blue text-xs flex items-center justify-center font-bold flex-shrink-0">{i + 1}</div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-xs text-rs-text truncate">{s.name}</p>
                        <p className="text-[11px] text-rs-text-3">{s.distance_km != null ? `${s.distance_km} ${tr('ui.kmAway')}` : tr('ui.distanceUnavailable')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Map */}
          <div className="lg:col-span-3 card overflow-hidden" style={{ height: '480px' }}>
            {hasLocation ? (
              <MapView
                center={[userLat, userLng]}
                zoom={12}
                fitPoints={route?.path}
                shelterMarkers={shelterMarkers}
                markers={alertMarkers}
                evacuationRoute={route?.path}
                showLayers={['evacuation']}
                userLocation={{ lat: userLat, lng: userLng }}
                height="100%"
              />
            ) : (
              <div className="h-full flex items-center justify-center bg-rs-surface-2 text-center p-6">
                <p className="text-sm text-rs-text-3">{tr('ui.setYourLocationToViewTheMap')}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
