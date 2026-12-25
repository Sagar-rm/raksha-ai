import { isValidLatLng } from './latlng';

export async function locate() {
  if (window.isSecureContext === false) throw new Error('GPS requires HTTPS or localhost. Select a location manually on this connection.');
  if (!navigator.geolocation) throw new Error('This browser does not support location access. Select a location manually.');
  const denied = 'Location permission denied. Allow location in site settings and enable device location, then retry GPS.';
  let permission;
  try { permission = await navigator.permissions?.query({ name: 'geolocation' }); }
  catch { /* Some browsers only support requesting the position directly. */ }
  if (permission?.state === 'denied') throw new Error(denied);
  return new Promise((resolve, reject) => {
    const fail = ({ code }) => reject(new Error(code === 1 ? denied : code === 3
      ? 'Location request timed out. Retry GPS or select a location manually.'
      : 'Position unavailable. Check device location services or select a location manually.'));
    navigator.geolocation.getCurrentPosition(({ coords, timestamp }) => {
      const { latitude: lat, longitude: lng, accuracy } = coords;
      if (!isValidLatLng(lat, lng)) return fail({ code: 2 });
      resolve({ lat, lng, accuracy, source: 'gps', confirmedAt: new Date(timestamp ?? Date.now()).toISOString() });
    }, fail, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}
