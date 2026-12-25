import { useEffect, useState } from 'react';
import { isValidLatLng } from '../utils/latlng';
import { getRescueRoute } from '../services/rescueService';
import { parseTimestamp } from '../utils/timestamp';

export function isStale(stamp) {
  const age = Date.now() - parseTimestamp(stamp)?.getTime();
  return !Number.isFinite(age) || age < -30000 || age >= 300000;
}

// A delayed response must never redraw a stopped, moved or closed incident.
export function useRescueRoute(from, incident, attempt = 0) {
  const [result, setResult] = useState(null);
  const lat = from?.lat, lng = from?.lng, toLat = incident?.lat, toLng = incident?.lng;
  const key = isValidLatLng(lat, lng) && isValidLatLng(toLat, toLng)
    ? [incident.id, lat, lng, toLat, toLng, attempt].join('/') : null;
  useEffect(() => {
    setResult(null);
    if (!key) return;
    let current = true;
    getRescueRoute(lat, lng, toLat, toLng, 'driving').then(route => {
      if (!current) return;
      if (!Number.isFinite(route?.distance_km) || route.distance_km < 0) throw new Error();
      if (route.source === 'osrm' && Array.isArray(route.path) && route.path.length >= 2
          && route.path.every(p => Array.isArray(p) && isValidLatLng(p[0], p[1]))) {
        setResult({ key, route });
      } else throw new Error();
    }).catch(() => {
      if (current) setResult({ key, error: 'Route unavailable. Road routing could not be calculated. Try again later.' });
    });
    return () => { current = false; };
  }, [key, lat, lng, toLat, toLng]);
  return key && result?.key === key ? result : { loading: !!key };
}
