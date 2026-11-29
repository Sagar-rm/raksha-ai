import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import authService from '../services/authService';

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
      logout: () => set({ user: null, isAuthenticated: false }),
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
      userLocation: { lat: 26.1445, lng: 91.7362, city: 'Guwahati' },
      setUserLocation: (location) => set({ userLocation: location }),

      // ---- Active Alerts ----
      activeAlerts: [],
      setActiveAlerts: (alerts) => set({ activeAlerts: alerts }),
      criticalAlertCount: () => get().activeAlerts.filter((a) => a.severity === 'critical').length,

      // ---- Language ----
      language: 'en',
      setLanguage: (lang) => set({ language: lang }),

      // ---- Jeevan Score ----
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

      // ---- ASTRA Engine Status ----
      astraStatus: {
        online: true,
        modelVersion: 'ASTRA v2.4.1',
        confidence: 94.2,
        lastRun: new Date().toISOString(),
        dataSources: ['OpenWeatherMap', 'USGS', 'IMD', 'Crowd Intel'],
      },
      setAstraStatus: (status) => set({ astraStatus: status }),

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

      // ---- Demo data seed ----
      seedDemoData: () =>
        set({
          activeAlerts: [
            {
              id: 'alert-001',
              type: 'flood',
              name: 'Brahmaputra Basin Flood',
              severity: 'critical',
              location: 'Guwahati, Assam',
              lat: 26.1445,
              lng: 91.7362,
              onsetTime: new Date(Date.now() - 31 * 3600000).toISOString(),
              affectedPopulation: 2400000,
              description:
                'Severe flooding due to continuous rainfall. Water levels rising rapidly in Brahmaputra River.',
              status: 'active',
              source: 'IMD + ASTRA',
            },
            {
              id: 'alert-002',
              type: 'cyclone',
              name: 'Cyclone DANA',
              severity: 'high',
              location: 'Bay of Bengal \u2192 Odisha Coast',
              lat: 19.8,
              lng: 86.5,
              onsetTime: new Date(Date.now() + 18 * 3600000).toISOString(),
              affectedPopulation: 8500000,
              description:
                'Category 3 cyclone approaching Odisha coast. Expected landfall in 18 hours.',
              status: 'active',
              source: 'IMD + ASTRA',
            },
            {
              id: 'alert-003',
              type: 'heatwave',
              name: 'Severe Heatwave',
              severity: 'moderate',
              location: 'Rajasthan & Gujarat',
              lat: 26.9,
              lng: 75.8,
              onsetTime: new Date(Date.now() - 48 * 3600000).toISOString(),
              affectedPopulation: 15000000,
              description:
                'Temperatures exceeding 47\u00b0C across western Rajasthan. Heat index dangerously high.',
              status: 'active',
              source: 'OpenWeatherMap',
            },
          ],
          rescueTeams: [
            { id: 'team-001', name: 'NDRF Alpha', agency: 'NDRF', members: 25, lat: 26.18, lng: 91.72, status: 'active', task: 'Rescuing stranded families in Kamrup district' },
            { id: 'team-002', name: 'NDRF Bravo', agency: 'NDRF', members: 30, lat: 26.10, lng: 91.80, status: 'en-route', task: 'Moving towards Sonitpur flood zone' },
            { id: 'team-003', name: 'SDRF Unit 4', agency: 'SDRF Assam', members: 18, lat: 26.20, lng: 91.65, status: 'active', task: 'Distributing relief supplies at Zone B' },
            { id: 'team-004', name: 'IAF Rescue Wing', agency: 'Indian Air Force', members: 12, lat: 19.85, lng: 86.40, status: 'standby', task: 'On standby for cyclone response' },
            { id: 'team-005', name: 'Navy Flood Relief', agency: 'Indian Navy', members: 40, lat: 26.05, lng: 91.90, status: 'active', task: 'Boat rescue operations in Morigaon' },
          ],
          jeevanScore: { score: 73, location: 'Guwahati, Assam', updatedAt: new Date().toISOString() },
        }),
    }),
    { name: 'raksha-store' }
  )
);

export default useAppStore;
