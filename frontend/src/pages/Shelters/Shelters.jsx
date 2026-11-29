import { useState, useEffect } from 'react';
import MapView from '../../components/MapView/MapView';
import { fetchNearbyShelters } from '../../services/shelterService';
import { getShelterRecommendation } from '../../services/aiService';

const STATES = [
  'All States', 'Assam', 'West Bengal', 'Odisha', 'Maharashtra',
  'Tamil Nadu', 'Kerala', 'Gujarat', 'Uttar Pradesh', 'Bihar',
  'Delhi', 'Andhra Pradesh', 'Karnataka',
];

export default function Shelters() {
  const [selectedState, setSelectedState] = useState('All States');
  const [selectedShelter, setSelectedShelter] = useState(null);
  const [aiRec, setAiRec] = useState(null);
  const [loadingRec, setLoadingRec] = useState(false);
  const [hasElderly, setHasElderly] = useState(false);
  const [familySize, setFamilySize] = useState(2);
  const [shelters, setShelters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [view, setView] = useState('list'); // 'list' | 'map'
  const [userLat, setUserLat] = useState(26.1445);
  const [userLng, setUserLng] = useState(91.7362);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchNearbyShelters(userLat, userLng)
      .then((data) => { if (mounted) setShelters(Array.isArray(data) ? data : []); })
      .catch((err) => { if (mounted) { setError(err.message || 'Unable to load shelters.'); setShelters([]); } })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [userLat, userLng]);

  const handleGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { setUserLat(pos.coords.latitude); setUserLng(pos.coords.longitude); },
        () => {}
      );
    }
  };

  const handleAIRecommend = async () => {
    setLoadingRec(true);
    try {
      const result = await getShelterRecommendation({ hasElderly, familySize, lat: userLat, lng: userLng });
      setAiRec(result);
    } catch {
      setAiRec({ shelter: { name: 'Nearest Shelter', reason: 'AI unavailable — showing nearest option.', distance: '—' }, confidence: 0 });
    } finally {
      setLoadingRec(false);
    }
  };

  const mapMarkers = shelters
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
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="page-title">Shelter Finder</h1>
            <p className="page-subtitle">Locate emergency shelters near you</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleGPS}
              className="btn btn-secondary btn-sm">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              </svg>
              Use My Location
            </button>
            <div className="flex rounded-lg border border-rs-border overflow-hidden">
              {['list', 'map'].map((v) => (
                <button key={v} onClick={() => setView(v)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors capitalize ${
                     view === v ? 'bg-rs-blue text-white' : 'bg-rs-surface-2 text-rs-text-3 hover:bg-rs-border'
                  }`}>
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* AI Recommendation Panel */}
        <div className="card p-5 mb-4 border-blue-800/50 bg-blue-900/20">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-rs-blue mb-2">AI Shelter Recommendation</h3>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm text-rs-text-2 cursor-pointer">
                  <input type="checkbox" checked={hasElderly} onChange={(e) => setHasElderly(e.target.checked)}
                    className="w-4 h-4 rounded border-rs-border text-rs-blue focus:ring-rs-blue" />
                  Elderly / disabled member
                </label>
                <label className="flex items-center gap-2 text-sm text-rs-text-2">
                  <span>Family size:</span>
                  <input type="number" min={1} max={20} value={familySize} onChange={(e) => setFamilySize(+e.target.value)}
                    className="w-16 input-sm text-center" />
                </label>
              </div>
            </div>
            <button onClick={handleAIRecommend} disabled={loadingRec}
              className="btn btn-primary btn-sm flex-shrink-0">
              {loadingRec ? (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
              ) : null}
              Get Recommendation
            </button>
          </div>

          {aiRec && (
            <div className="mt-4 p-3 bg-rs-surface border border-blue-800/50 rounded-lg animate-fade-in">
              <div className="flex items-start gap-3">
                <svg className="w-4 h-4 text-rs-blue mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
                <div>
                  <p className="font-semibold text-sm text-rs-text">{aiRec.shelter?.name || 'Best Match Shelter'}</p>
                  {aiRec.shelter?.distance && <p className="text-xs text-rs-blue font-medium">{aiRec.shelter.distance} away</p>}
                  <p className="text-xs text-rs-text-3 mt-1">{aiRec.shelter?.reason}</p>
                  {aiRec.confidence > 0 && (
                    <span className="text-xs text-rs-text-4 mt-1 inline-block">
                      Confidence: {Math.round(aiRec.confidence * 100)}%
                      {aiRec.confidence < 0.6 && ' — Demo data'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="flex gap-3 mb-4">
          <select value={selectedState} onChange={(e) => setSelectedState(e.target.value)} className="select text-sm w-full sm:w-48">
            {STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <span className="text-sm text-rs-text-3 self-center whitespace-nowrap">
            {loading ? '…' : `${shelters.length} shelter${shelters.length !== 1 ? 's' : ''} found`}
          </span>
        </div>

        {/* Content */}
        {view === 'map' ? (
          <div className="card overflow-hidden" style={{ height: '65vh' }}>
            {loading ? (
              <div className="flex items-center justify-center h-full bg-rs-surface-2">
                <div className="text-center">
                  <svg className="w-6 h-6 animate-spin text-rs-blue mx-auto mb-2" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  <p className="text-sm text-rs-text-3">Loading map…</p>
                </div>
              </div>
            ) : (
              <MapView
                center={[userLat, userLng]}
                zoom={12}
                markers={mapMarkers}
                userLocation={{ lat: userLat, lng: userLng }}
              />
            )}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {loading ? (
              [1,2,3,4,5,6].map((i) => <div key={i} className="skeleton h-32 rounded-lg" />)
            ) : error ? (
              <div className="sm:col-span-2 lg:col-span-3 card p-8 text-center">
                <p className="font-medium text-rs-text mb-1">Unable to load shelters</p>
                <p className="text-sm text-rs-text-3 mb-3">{error}</p>
                <button onClick={() => window.location.reload()} className="btn btn-secondary btn-sm">Retry</button>
              </div>
            ) : shelters.length === 0 ? (
              <div className="sm:col-span-2 lg:col-span-3 card p-10">
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No shelters found</p>
                  <p className="empty-state-desc text-xs">Try using your GPS location or check a different area.</p>
                </div>
              </div>
            ) : (
              shelters.map((shelter, i) => (
                <button key={shelter.id || i} onClick={() => setSelectedShelter(selectedShelter?.id === shelter.id ? null : shelter)}
                  className={`text-left card p-4 transition-all ${selectedShelter?.id === shelter.id ? 'ring-2 ring-rs-blue' : 'hover:shadow-card-md'}`}>
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-blue-900/20 text-rs-blue flex items-center justify-center flex-shrink-0">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                      </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-rs-text truncate">{shelter.name}</p>
                      <p className="text-xs text-rs-text-3 mt-0.5 truncate">{shelter.address || 'Address unavailable'}</p>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {shelter.capacity && (
                          <span className="pill text-[10px]">Capacity: {shelter.capacity}</span>
                        )}
                        {shelter.distance && (
                          <span className="pill text-[10px] text-rs-blue">{shelter.distance}</span>
                        )}
                        {shelter.type && (
                          <span className="pill text-[10px] capitalize">{shelter.type}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expanded details */}
                  {selectedShelter?.id === shelter.id && (
                    <div className="mt-3 pt-3 border-t border-rs-border animate-fade-in">
                      {shelter.facilities?.length > 0 && (
                        <div className="mb-2">
                          <p className="text-xs font-semibold text-rs-text-3 mb-1">Facilities</p>
                          <div className="flex flex-wrap gap-1">
                            {shelter.facilities.map((f) => (
                              <span key={f} className="pill text-[10px] capitalize">{f}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      {shelter.contact && (
                        <a href={`tel:${shelter.contact}`}
                          className="btn btn-secondary btn-sm w-full mt-2 no-underline">
                          Call Shelter: {shelter.contact}
                        </a>
                      )}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
