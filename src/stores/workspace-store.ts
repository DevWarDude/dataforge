import { createStore } from "zustand/vanilla";
import type { Dataset } from "@/lib/analytics/dataset-import";

export type WorkspaceState = {
  datasets: Dataset[];
  selectedDatasetId: string | null;

  addDataset: (dataset: Dataset) => void;
  selectDataset: (id: string) => void;
};

export function createWorkspaceStore() {
  return createStore<WorkspaceState>()((set) => ({
    datasets: [],
    selectedDatasetId: null,

    addDataset: (dataset) =>
      set((state) => {
        const exists = state.datasets.some((item) => item.id === dataset.id);

        if (exists) {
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
  }));
}

export function selectActiveDataset(state: WorkspaceState) {
  return (
    state.datasets.find((dataset) => dataset.id === state.selectedDatasetId) ??
    null
  );
}
