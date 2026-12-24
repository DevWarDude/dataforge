import { createStore } from "zustand/vanilla";
import type { Dataset } from "@/lib/analytics/dataset-import";

import type {
  WorkspacePreferenceKey,
  WorkspacePreferences,
} from "@/lib/persistence/workspace-storage";

export type WorkspaceState = {
  datasets: Dataset[];
  selectedDatasetId: string | null;
  preferences: WorkspacePreferences;

  addDataset: (dataset: Dataset) => void;
  selectDataset: (id: string) => void;

  hydrateWorkspace: (
    datasets: Dataset[],
    preferences: WorkspacePreferences,
  ) => void;

  setPreference: (key: WorkspacePreferenceKey, value: unknown) => void;
};

export function createWorkspaceStore() {
  return createStore<WorkspaceState>()((set) => ({
    datasets: [],
    selectedDatasetId: null,
    preferences: {},

    hydrateWorkspace: (datasets, preferences) => {
      const savedSelection = preferences.selectedDatasetId;

      const selectedDatasetId =
        typeof savedSelection === "string" &&
        datasets.some((dataset) => dataset.id === savedSelection)
          ? savedSelection
          : (datasets[0]?.id ?? null);

      set({
        datasets,
        selectedDatasetId,
        preferences,
      });
    },

    addDataset: (dataset) =>
      set((state) => {
        if (state.datasets.some((item) => item.id === dataset.id)) {
          return state;
        }

        return {
          datasets: [...state.datasets, dataset],
          selectedDatasetId: dataset.id,
        };
      }),

    selectDataset: (id) =>
      set((state) => {
        const exists = state.datasets.some((dataset) => dataset.id === id);

        if (!exists || state.selectedDatasetId === id) {
          return state;
        }

        return {
          selectedDatasetId: id,
        };
      }),

    setPreference: (key, value) =>
      set((state) => {
        if (Object.is(state.preferences[key], value)) {
          return state;
        }

        return {
          preferences: {
            ...state.preferences,
            [key]: value,
          },
        };
      }),
  }));
}

export function selectActiveDataset(state: WorkspaceState) {
  return (
    state.datasets.find((dataset) => dataset.id === state.selectedDatasetId) ??
    null
  );
}
