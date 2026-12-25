import { useCallback, useEffect, useRef } from 'react';
import { useSSE } from './useSSE';
import useAppStore from '../store/useAppStore';
import authService, { getToken, setUser } from '../services/authService';

// One stream per tab, with only topic names on the wire. REST enforces scope.
const eventName = 'raksha:update';
export function useUpdates(topics, refresh) {
  const current = useRef(refresh);
  current.current = refresh;
  useEffect(() => {
    const listen = ({detail}) => {
      if (detail.includes('*') || topics.split(' ').some(t => detail.includes(t))) current.current(detail);
    };
    window.addEventListener(eventName, listen);
    return () => window.removeEventListener(eventName, listen);
  }, [topics]);
}

export function useDashboardSync() {
  const id = useAppStore(s => !s.isAuthLoading && s.user?.id);
  const token = id && getToken();
  const pending = useRef(null);
  const update = useCallback(async ({type, topics = []}) => {
    if (!token || getToken() !== token) return;
    const store = useAppStore.getState();
    if (type === 'revoked') return store.logout();
    window.dispatchEvent(new CustomEvent(eventName, {detail:topics}));
    if (topics.includes('*') || topics.includes('alert')) store.fetchActiveAlerts();
    if ((!topics.includes('*') && !topics.includes('account')) || pending.current === token) return;
    pending.current = token;
    try {
      const user = await authService.me();
      if (getToken() !== token) return;
      const previous = useAppStore.getState().user;
      if (JSON.stringify(user) !== JSON.stringify(previous)) {
        setUser(user);
        store.setUser(user);
        if (user.language && user.language !== previous?.language) store.setLanguage(user.language);
      }
    } catch (e) {
      if (getToken() === token && [401, 403].includes(e.response?.status)) store.logout();
    } finally {
      if (pending.current === token) pending.current = null;
    }
  }, [token]);
  const {isConnected} = useSSE('/api/auth/events', {enabled: !!token, onMessage:update});
  useEffect(() => {
    if (!token) return;
    useAppStore.getState().fetchActiveAlerts();
    const changed = e => {
      if (e.key === 'raksha_token' && e.newValue !== token) window.location.reload();
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [token]);
  useEffect(() => {
    if (!token) return;
    const poll = () => update({topics:['*']});
    const interval = setInterval(poll, isConnected ? 60000 : 15000);
    window.addEventListener('online', poll);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', poll);
    };
  }, [token, update, isConnected]);
}
