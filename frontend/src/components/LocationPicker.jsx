import { useTranslation } from '../hooks/useTranslation';
import { useCallback, useEffect, useRef, useState } from 'react';
import useAppStore from '../store/useAppStore';
import { locate } from '../utils/location';
import { isValidLatLng } from '../utils/latlng';
import MapView from './MapView/MapView';
import { formatAbsoluteTime, parseTimestamp } from '../utils/timestamp';

export default function LocationPicker({ value, onChange, autoLocate = false }) {
  const tr = useTranslation();
  const saved = useAppStore(s => s.userLocation);
  const save = useAppStore(s => s.setUserLocation);
  const previous = isValidLatLng(saved?.lat, saved?.lng) ? saved : null;
  const [manual, setManual] = useState(false);
  const [coords, setCoords] = useState(['', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const valid = coords.every(c => c.trim() !== '') && isValidLatLng(...coords);
  const pin = valid ? {lat: Number(coords[0]), lng: Number(coords[1])} : null;
  const point = manual ? pin : value;
  const center = point || previous;
  const confirm = useCallback((location) => {
    setManual(false);
    setError('');
    onChange(location);
    if (location.source !== 'stored') save(location);
  }, [onChange, save]);
  const getGPS = useCallback(async () => {
    const id = ++request.current;
    onChange(null);
    setManual(false);
    setLoading(true);
    setError('');
    try {
      const location = await locate();
      if (id === request.current) confirm(location);
    } catch (e) {
      if (id === request.current) setError(e.message);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [confirm, onChange]);
  useEffect(() => () => { request.current++; }, []);
  // Holding SOS starts acquisition only if the user has not already chosen a pin.
  useEffect(() => {
    if (autoLocate && !value && !manual && !loading && !error) getGPS();
  }, [autoLocate, value, manual, loading, error, getGPS]);
  useEffect(() => {
    if (value?.source !== 'gps') return;
    const timer = setTimeout(() => {
      onChange(null);
      setError('This fix is over five minutes old. Retry GPS or confirm the previous location.');
    }, Math.max(0, (parseTimestamp(value.confirmedAt)?.getTime() ?? 0) + 300000 - Date.now()));
    return () => clearTimeout(timer);
  }, [value, onChange]);

  return <section className="card p-4 mb-4 space-y-3" aria-label={tr('ui.locationSelection')}>
    <div className="flex flex-wrap gap-2">
      <button type="button" title={tr('ui.useGps')} className="btn btn-primary btn-sm" disabled={loading} onClick={getGPS}>
        {loading ? tr('ui.findingLocation') : error || value?.source === 'gps' ? tr('ui.retryGps') : tr('ui.useMyLocation')}
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
        request.current++;
        setLoading(false);
        setError('');
        onChange(null);
        setCoords(['', '']);
        setManual(!manual);
      }}>{manual ? tr('ui.closeMap') : tr('ui.selectLocationManually')}</button>
    </div>
    {error && <p role="alert" className="text-xs text-amber-400">{tr(error)}</p>}
    {!manual && !value && previous && !loading && <div className="text-xs text-rs-text-3">
      {tr('ui.previouslyConfirmed')} {previous.lat}, {previous.lng} · {previous.confirmedAt ? formatAbsoluteTime(previous.confirmedAt) : tr('ui.timeUnknown')}
      <button type="button" className="btn btn-secondary btn-sm ml-2" onClick={() => confirm({...previous, source:'stored'})}>{tr('ui.confirmStoredLocation')}</button>
    </div>}
    {manual && <>
      <p className="text-xs text-rs-text-3">{tr('ui.zoomInAndTapTheMapTo')}</p>
      <div className="flex gap-2">{['Latitude', 'Longitude'].map((label, i) =>
        <input key={label} className="input min-w-0" type="number" step="any" placeholder={tr(label)} aria-label={tr(label)}
          value={coords[i]} onChange={e => setCoords(coords.map((v, j) => i === j ? e.target.value : v))} />)}</div>
    </>}
    {(manual || value) && <MapView height="220px" center={center ? [center.lat, center.lng] : undefined}
      zoom={center ? 15 : 5} userLocation={point}
      onPick={manual ? ({lat,lng}) => setCoords([String(lat), String(lng)]) : undefined} />}
    {manual && <button type="button" className="btn btn-primary btn-sm" disabled={!valid}
      onClick={() => confirm({...pin, source:'manual', confirmedAt:new Date().toISOString()})}>{tr('ui.confirmLocation')}</button>}
    {value && <div role="status" className="text-xs text-rs-text-2 break-words">
      <strong>{value.source === 'gps' ? tr('ui.currentGps') : value.source === 'stored' ? tr('ui.previouslyConfirmedLocation') : tr('ui.manualSelection')}</strong>
      <p>{tr('ui.confirmed')} {value.lat}, {value.lng}</p>
      <p>{tr('ui.accuracy')} {Number.isFinite(value.accuracy) ? `±${Math.round(value.accuracy)} m` : tr('ui.unavailable')} · {value.confirmedAt ? formatAbsoluteTime(value.confirmedAt) : tr('ui.timeUnknown')}</p>
    </div>}
  </section>;
}
