import { useCallback, useEffect, useSyncExternalStore } from 'react';
import useAppStore from '../store/useAppStore';
import { getMessages, loadMessages, translateUI } from '../utils/uiMessages';

const listeners = new Set();
const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useLanguageCatalog(language) {
  useEffect(() => {
    const refresh = () => {
      loadMessages(language).then(() => {
        for (const notify of listeners) notify();
      }).catch(() => {
        // Stay usable with the bundled English supplement if disconnected.
      });
    };
    refresh();
    window.addEventListener('online', refresh);
    return () => window.removeEventListener('online', refresh);
  }, [language]);
}

export function useTranslation() {
  const language = useAppStore(state => state.language) || 'en';
  const messages = useSyncExternalStore(subscribe, () => getMessages(language));
  return useCallback(value => translateUI(value, language, messages), [language, messages]);
}
