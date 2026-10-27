import { create } from 'zustand';

const useStore = create((set) => ({
  // Filter States for Executive Dashboard
  selectedDashboardPeriod: 'MONTH', // 'MONTH', '7D', '30D', 'YEAR', 'ALL'
  setDashboardPeriod: (period) => set({ selectedDashboardPeriod: period }),

  // CRM Global Filters
  crmDateFilter: { from: null, to: null },
  setCrmDateFilter: (filter) => set({ crmDateFilter: filter }),

  // Real-time Sync Status
  isSyncing: false,
  setSyncing: (status) => set({ isSyncing: status }),

  // Socket instance (can be populated when connected)
  socketConnected: false,
  setSocketConnected: (status) => set({ socketConnected: status }),
}));

export default useStore;
