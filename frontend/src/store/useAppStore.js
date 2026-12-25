import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import authService from '../services/authService';
import { api } from '../services/api';
import { DEFAULT_LANGUAGE, LANGUAGES } from '../constants/languages';

const supportedLanguage = code => LANGUAGES.some(l => l.code === code) ? code : DEFAULT_LANGUAGE;

const normalizeAlert = (a) => ({
  ...a,
  name: a.location_name || a.name || a.disaster_type || 'Alert',
  location: a.location_name || a.location || '',
  onsetTime: a.onset_time || a.onsetTime || a.created_at || null,
  expiresAt: a.expires_at || a.expiresAt || null,
  type: a.disaster_type || a.type || 'other',
  affectedPopulation: a.affected_population ?? a.affectedPopulation ?? null,
});

let alertRead = 0;
const useAppStore = create(
  persist(
    (set, get) => ({
      // ---- Auth ----
      user: null,
      isAuthenticated: false,
      isAuthLoading: true,
      setUser: (user) => set({ user, isAuthenticated: !!user }),
      setAuthLoading: (loading) => set({ isAuthLoading: loading }),
      login: (user) => set({ user, isAuthenticated: true }),
      logout: () => {
        alertRead++;
        authService.logout();
        set({
          user: null,
          isAuthenticated: false,
          activeAlerts: [],
          jeevanScore: null,
          userLocation: null,
          activeSOS: null,
          sosStatus: null,
          familyGroup: null,
          familyMembers: [],
        });
      },
      initAuth: async () => {
        try {
          const user = await authService.initAuth();
          set({ user, isAuthenticated: !!user });
        } catch {
          set({ user: null, isAuthenticated: false });
        } finally {
          set({ isAuthLoading: false });
        }
      },

      // ---- User Location ----
      // Default to null - location must be explicitly set via GPS or manual entry
      userLocation: null,
      setUserLocation: (location) => set({ userLocation: location }),

      // ---- Active Alerts (backend authoritative) ----
      activeAlerts: [],
      setActiveAlerts: (alerts) => set({ activeAlerts: alerts }),
      fetchActiveAlerts: async () => {
        const read = ++alertRead;
        try {
          const res = await api.get('/api/alerts', { params: { include_inactive: 'false' } });
          const list = Array.isArray(res.data) ? res.data.map(normalizeAlert) : [];
          if (read === alertRead) set({ activeAlerts: list });
        } catch {
          // Do not retain stale demo alerts; clear so UI shows honest empty/error state.
          if (read === alertRead) set({ activeAlerts: [] });
        }
      },
      criticalAlertCount: () => get().activeAlerts.filter((a) => a.severity === 'critical').length,

      // ---- Language ----
      language: 'en',
      setLanguage: (lang) => set({ language: supportedLanguage(lang) }),

      // ---- Jeevan Risk Score (backend authoritative, 0-100 higher = more risk) ----
      jeevanScore: null,
      setJeevanScore: (score) => set({ jeevanScore: score }),

      // ---- Backend Status ----
      backendStatus: 'unknown', // unknown | online | offline
      setBackendStatus: (status) => set({ backendStatus: status }),

      // ---- Online Status ----
      isOnline: true,
      setIsOnline: (status) => set({ isOnline: status }),
      syncStatus: 'synced', // synced | pending | syncing | error
      pendingActions: 0,
      setSyncStatus: (status) => set({ syncStatus: status }),
      setPendingActions: (count) => set({ pendingActions: count }),
      incrementPending: () => set((state) => ({ pendingActions: state.pendingActions + 1 })),
      decrementPending: () => set((state) => ({ pendingActions: Math.max(0, state.pendingActions - 1) })),

      // ---- SOS Status ----
      sosStatus: null,
      activeSOS: null,
      setSosStatus: (status) => set({ sosStatus: status }),
      setActiveSOS: (sos) => set({ activeSOS: sos }),

      // ---- Family Group ----
      familyGroup: null,
      familyMembers: [],
      setFamilyGroup: (group) => set({ familyGroup: group }),
      setFamilyMembers: (members) => set({ familyMembers: members }),

      // ---- Rescue Teams ----
      rescueTeams: [],
      setRescueTeams: (teams) => set({ rescueTeams: teams }),

      // ---- Map State ----
      mapCenter: [22.5, 82.0],
      mapZoom: 5,
      activeMapLayers: ['risk'],
      setMapCenter: (center) => set({ mapCenter: center }),
      setMapZoom: (zoom) => set({ mapZoom: zoom }),
      toggleMapLayer: (layer) =>
        set((state) => ({
          activeMapLayers: state.activeMapLayers.includes(layer)
            ? state.activeMapLayers.filter((l) => l !== layer)
            : [...state.activeMapLayers, layer],
        })),

      // ---- Loading States ----
      isLoading: false,
      setIsLoading: (loading) => set({ isLoading: loading }),
    }),
    {
      name: 'raksha-store',
      version: 2,
      merge: (persisted, current) => ({
        ...current, ...persisted, language: supportedLanguage(persisted?.language),
      }),
      // Only persist non-operational UI preferences; live alerts/scores always
      // come fresh from the backend so demo data can never be rehydrated.
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        userLocation: state.userLocation && {...state.userLocation, source:'stored'},
        language: state.language,
      }),
      migrate: (persisted) => ({
        user: persisted?.user ?? null,
        isAuthenticated: persisted?.isAuthenticated ?? false,
        userLocation: persisted?.userLocation ?? null,
        language: persisted?.language ?? 'en',
      }),
    }
  )
);

export default useAppStore;
