import { useCallback, useEffect, useRef, useState } from 'react';
import { getToken } from '../services/authService';
import { getResponderLocation, stopResponderTracking, updateResponderLocation } from '../services/rescueService';
import { isValidLatLng } from '../utils/latlng';
import { isStale } from './useRescueRoute';

const errors = {
  1: 'Location access denied. Enable location permissions and try again.',
  2: 'Location information is unavailable. Check GPS and try again.',
  3: 'Location request timed out. Try again with a clear view of the sky.',
};

export function useResponderGPS(enabled) {
  const session = useRef(null);
  const [active, setActive] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [fix, setFix] = useState(null);
  const [shared, setShared] = useState(null);
  const [error, setError] = useState(null);

  const stop = useCallback(async (message = null) => {
    const watch = session.current;
    if (!watch) return;
    session.current = null;
    if (watch.id != null) navigator.geolocation.clearWatch(watch.id);
    clearTimeout(watch.timer);
    setActive(false);
    setFix(null);
    setShared(null);
    setError(message);
    if (!watch.sent) return;
    setStopping(true);
    try {
      // Serialize DELETE after an in-flight PUT, even if logout removed the token.
      if (watch.pending) await watch.pending.catch(() => {});
      await stopResponderTracking(watch.token);
    } catch {
      session.current = { token: watch.token, sent: true };
      setActive(true);
      setError('GPS stopped locally. Server stop unconfirmed. Retry Stop Tracking.');
    } finally {
      setStopping(false);
    }
  }, []);

  const start = useCallback(() => {
    if (!enabled || session.current || stopping) return;
    if (!navigator.geolocation) {
      setError('Geolocation is not available in this browser.');
      return;
    }
    const watch = { token: getToken(), sent: false };
    session.current = watch;
    setActive(true);
    setError(null);

    // Send the first fix immediately. During the throttle window retain only
    // the newest reading, without overlapping requests or replaying cached GPS.
    async function upload() {
      watch.timer = null;
      if (!watch.latest || session.current !== watch) return;
      const next = watch.latest;
      watch.latest = null;
      try {
        watch.pending = updateResponderLocation({ ...next, start: !watch.sent });
        watch.sent = true;
        const result = await watch.pending;
        if (session.current !== watch) return;
        if (!result?.is_tracking) throw new Error();
        setShared(result);
        if (!watch.interrupted) setError(null);
      } catch (err) {
        if (session.current !== watch) return;
        if ([401, 403, 409].includes(err.response?.status)) {
          stop('Sharing stopped. Check your team access and incident status.');
          return;
        }
        setShared(null);
        setError('GPS upload failed. Waiting for another fix. Stop and restart to retry.');
      } finally {
        watch.pending = null;
        if (session.current === watch) watch.timer = setTimeout(upload, 5000);
      }
    }

    try {
      watch.id = navigator.geolocation.watchPosition(pos => {
        if (session.current !== watch) return;
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        const stamp = new Date(pos.timestamp ?? Date.now());
        if (!isValidLatLng(lat, lng) || !Number.isFinite(stamp.getTime()) ||
            isStale(stamp.toISOString()) || (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0))) {
          stop('Invalid or stale GPS fix. Try again.');
          return;
        }
        watch.interrupted = false;
        watch.latest = { lat, lng, accuracy, recorded_at: stamp.toISOString() };
        setFix(watch.latest);
        if (!watch.timer && !watch.pending) upload();
      }, err => {
        if (session.current !== watch) return;
        // watchPosition can recover from a temporary provider outage. Keep
        // listening after a valid fix, but never on permission revocation.
        if (watch.sent && (err.code === 2 || err.code === 3)) {
          watch.interrupted = true;
          setError('GPS interrupted. Showing the last fix while waiting for a new reading.');
        } else stop(errors[err.code] || 'Unable to access your location.');
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
      if (session.current !== watch) navigator.geolocation.clearWatch(watch.id);
    } catch {
      stop('Failed to start location tracking.');
    }
  }, [enabled, stop, stopping]);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const token = getToken();
    // A previous page may have exited unexpectedly. Offer a stop without
    // starting a new GPS watch or republishing its last coordinates.
    getResponderLocation().then(data => {
      if (!current || session.current || !data?.is_tracking) return;
      session.current = { token, sent: true };
      setActive(true);
      setError('Sharing was enabled previously. Stop tracking before starting a new GPS watch.');
    }).catch(() => {
      if (current && !session.current) setError('Unable to check server tracking status.');
    });
    const leave = () => { current = false; stop(); };
    const changed = () => { if (getToken() !== token) leave(); };
    window.addEventListener('pagehide', leave);
    window.addEventListener('storage', changed);
    return () => {
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('storage', changed);
      leave();
    };
  }, [enabled, stop]);

  return { active, stopping, fix, shared, error, start, stop };
}
