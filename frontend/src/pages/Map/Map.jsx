import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect, useRef } from 'react';
import { useUpdates } from '../../hooks/useUpdates';
import { Link } from 'react-router-dom';
import MapView from '../../components/MapView/MapView';
import { fetchRiskMap, fetchEarthquakes, fetchRiskScore } from '../../services/disasterService';
import { isValidLatLng } from '../../utils/latlng';
import { getRiskColor } from '../../utils/riskCalculator';
import useAppStore from '../../store/useAppStore';
import { formatAbsoluteTime } from '../../utils/timestamp';

const DISASTER_FILTER_TYPES = ['flood', 'cyclone', 'earthquake', 'heatwave', 'landslide'];

const formatUpdated = (iso) => formatAbsoluteTime(iso, {
  day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
}) || '—';

export default function MapPage() {
  const tr = useTranslation();
  const [hexagons, setHexagons] = useState([]);
  const [revision, reload] = useState(0);
  useUpdates('alert', () => reload(n => n + 1));
  const [activeFilters, setActiveFilters] = useState(DISASTER_FILTER_TYPES);
  const [loading, setLoading] = useState(true);
  const [riskMapError, setRiskMapError] = useState(null);
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const role = useAppStore((s) => s.user?.role);
  const userLocation = useAppStore((s) => s.userLocation);

  const [earthquakeData, setEarthquakeData] = useState(null);
  const [earthquakeLoading, setEarthquakeLoading] = useState(true);
  const [earthquakeError, setEarthquakeError] = useState(null);

  const hasLocation = userLocation?.lat != null && userLocation?.lng != null;
  const [jeevanData, setJeevanData] = useState(null);
  const [jeevanLoading, setJeevanLoading] = useState(false);
  const [jeevanError, setJeevanError] = useState(null);
  const jeevanSeq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchRiskMap({})
      .then((data) => {
        if (cancelled) return;
        setHexagons(Array.isArray(data) ? data : []);
        setRiskMapError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setHexagons([]);
        setRiskMapError(err?.response?.data?.detail || err?.message || 'Unable to load live risk markers.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  // Fetch USGS-reported earthquakes for the selected location (or India-wide).
  useEffect(() => {
    let cancelled = false;
    const lat = userLocation?.lat ?? null;
    const lng = userLocation?.lng ?? null;
    setEarthquakeLoading(true);
    setEarthquakeError(null);
    fetchEarthquakes(lat, lng)
      .then((res) => {
        if (cancelled) return;
        setEarthquakeData(res);
        setEarthquakeError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        const detail = err?.response?.data?.detail;
        setEarthquakeData(null);
        setEarthquakeError(
          typeof detail === 'string' && detail
            ? detail
            : err?.message || 'Unable to load earthquake data',
        );
      })
      .finally(() => {
        if (!cancelled) setEarthquakeLoading(false);
      });
    return () => { cancelled = true; };
  }, [userLocation?.lat, userLocation?.lng]);

  // Live Jeevan risk score for the user's chosen location (weather, flood,
  // USGS quakes and active alerts). Unavailable inputs are disclosed, never
  // replaced with simulated scores.
  useEffect(() => {
    if (!hasLocation) {
      jeevanSeq.current++;
      setJeevanData(null);
      setJeevanError(null);
      setJeevanLoading(false);
      return undefined;
    }
    const seq = ++jeevanSeq.current;
    setJeevanLoading(true);
    setJeevanError(null);
    fetchRiskScore(userLocation.lat, userLocation.lng)
      .then((data) => {
        if (seq === jeevanSeq.current) setJeevanData(data);
      })
      .catch((err) => {
        if (seq !== jeevanSeq.current) return;
        setJeevanData(null);
        setJeevanError(err?.response?.data?.detail || err.message || 'Risk score unavailable');
      })
      .finally(() => {
        if (seq === jeevanSeq.current) setJeevanLoading(false);
      });
    return () => {};
  }, [hasLocation, userLocation?.lat, userLocation?.lng, revision]);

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
    .filter((a) => a.lat != null && a.lng != null)
    .map((a) => ({
      lat: a.lat,
      lng: a.lng,
      color: 'alert',
      popup: (
        <div className="text-xs">
          <p className="font-bold text-orange-500 mb-1">{a.name}</p>
          <p>{a.location}</p>
          <p>{tr('ui.severity')} {tr(a.severity)}</p>
          {a.source && <p>{tr('ui.source')} {a.source}</p>}
          {a.expires_at && <p>{tr('ui.expires')} {formatAbsoluteTime(a.expires_at)}</p>}
        </div>
      ),
    }));

  const jeevanMarker = hasLocation && jeevanData?.available && jeevanData.score != null
    ? {
        lat: userLocation.lat,
        lng: userLocation.lng,
        score: jeevanData.score,
        level: jeevanData.level,
        location: jeevanData.location,
        sources: jeevanData.sources,
        missing_inputs: jeevanData.missing_inputs,
      }
    : null;


  // USGS earthquake epicenters for the map (filtered by the existing type pill).
  const earthquakeMarkers = (earthquakeData?.events || [])
    .filter((eq) => isValidLatLng(eq.lat, eq.lng));
  const visibleEarthquakeMarkers = activeFilters.includes('earthquake')
    ? earthquakeMarkers
    : [];

  return (
    <div className="page-container bg-rs-bg">
      <div className="page-inner">
        <div className="mb-4">
          <h1 className="page-title">{tr('ui.disasterRiskMap')}</h1>
          <Link to="/evacuate" className="btn btn-secondary btn-sm my-2">{tr('ui.planEvacuation')}</Link>
          <p className="page-subtitle">{tr('ui.riskZonesActiveAlertsAndEarthquakes')}</p>
        </div>

        {/* Live data disclosure */}
        <div className="alert-banner-info mb-4">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>
            {tr('ui.riskMarkersAreDerivedOnlyFromActive')}
          </span>
        </div>
        {riskMapError && (
          <div className="alert-banner-warning mb-4">
            <span>{tr('ui.liveRiskMarkersUnavailable')} {tr(riskMapError)}</span>
          </div>
        )}

        {/* Controls */}
        <div className="card p-4 mb-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <div>
              <span className="section-title mb-2 inline-block">{tr('ui.filterByDisasterType')}</span>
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
                    {tr(type)}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:ml-auto flex flex-wrap gap-3 text-xs text-rs-text-3">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-red-900/20 border border-red-800/50 inline-block" />
{tr('ui.activeAlerts')}{alertMarkers.length})
              </span>
              <a className="text-rs-blue" href={role === 'responder' || role === 'admin' ? '/rescue' : '/sos'}>
                {tr('ui.viewAuthorizedRescueTracking')}
              </a>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-orange-900/20 border border-orange-800/50 inline-block" />
                {tr('ui.usgsEarthquakes2')}{earthquakeMarkers.length})
              </span>
            </div>
          </div>
        </div>

        {/* USGS earthquake data status */}
        <div className="card p-3 mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-rs-text-3">
          {earthquakeLoading ? (
            <span>{tr('ui.loadingEarthquakeData')}</span>
          ) : earthquakeError ? (
            <span className="text-red-400">{tr('ui.earthquakeDataUnavailable2')} {tr(earthquakeError)}</span>
          ) : earthquakeData?.stale ? (
            <span className="text-amber-400">
              {tr('ui.usgsStaleShowingCachedDataFrom')} {formatUpdated(earthquakeData.last_fetched_at)}.
              {earthquakeData.stale_reason ? ` ${tr(earthquakeData.stale_reason)}.` : ''}
            </span>
          ) : earthquakeMarkers.length === 0 ? (
            <span>
              {tr('ui.noReportedEarthquakesInTheLast24')}
              {earthquakeData?.last_fetched_at ? ` ${tr('ui.sourceUsgsLastUpdated')} ${formatUpdated(earthquakeData.last_fetched_at)}` : ''}
            </span>
          ) : (
            <span>
              {tr('ui.usgsReportedEventsAreNotOfficialEmergency')}{' '}
              {formatUpdated(earthquakeData?.last_fetched_at)}
            </span>
          )}
        </div>

        {/* Jeevan Risk Score at the user's location */}
        <div className="card p-4 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
            <div className="flex-1 min-w-0">
              <h2 className="section-title mb-1">{tr('ui.jeevanScoreAtYourLocation')}</h2>
              {!hasLocation ? (
                <p className="text-xs text-rs-text-3">
                  {tr('ui.setYourLocationOnTheDashboardOr')}
                </p>
              ) : jeevanLoading ? (
                <p className="text-xs text-rs-text-3">{tr('ui.calculatingLiveRiskScoreFromWeatherFlood')}</p>
              ) : jeevanError ? (
                <p className="text-xs text-red-400">{tr('ui.jeevanScoreUnavailable')} {tr(jeevanError)}</p>
              ) : jeevanData?.available && jeevanData.score != null ? (
                <div>
                  <div className="flex items-baseline gap-3">
                    <span className="text-3xl font-bold" style={{ color: getRiskColor(jeevanData.score) }}>
                      {jeevanData.score}<span className="text-sm text-rs-text-3">/100</span>
                    </span>
                    <span className="text-sm font-semibold text-rs-text">{tr(jeevanData.level)} {tr('ui.risk2')}</span>
                    <span className="text-xs text-rs-text-3 truncate">{jeevanData.location}</span>
                  </div>
                  {jeevanData.recommendation && (
                    <p className="text-xs text-rs-text-2 mt-1">{tr(jeevanData.recommendation)}</p>
                  )}
                  {jeevanData.missing_inputs?.length > 0 && (
                    <p className="text-[11px] text-amber-500 mt-1">
                      {tr('ui.unavailableInputs')} {jeevanData.missing_inputs.map(tr).join(', ')}
                    </p>
                  )}
                  <p className="text-[10px] text-rs-text-4 mt-1">
                    {tr('ui.sources')} {(jeevanData.sources || []).join(', ') || 'none'} {tr('ui.experimentalRuleBasedScoreNotAnOfficial2')}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-rs-text-3">
                  {tr(jeevanData?.recommendation || 'Live inputs are unavailable; no risk score can be calculated right now.')}
                </p>
              )}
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
                <p className="text-sm text-rs-text-3">{tr('ui.loadingRiskData')}</p>
              </div>
            </div>
          ) : (
            <MapView
              center={[22.5, 82.0]}
              zoom={5}
              hexagons={filteredHex}
              earthquakeMarkers={visibleEarthquakeMarkers}
              markers={alertMarkers}
              jeevanMarker={jeevanMarker}
              showLayers={['risk', 'rescue']}
              height="100%"
            />
          )}
        </div>

        {/* Active alerts list below map */}
        {activeAlerts.length > 0 && (
          <div className="mt-4">
            <h3 className="section-title">{tr('ui.activeAlertsOnMap')}</h3>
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
