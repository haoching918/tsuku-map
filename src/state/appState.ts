import type { Floor } from "../data/types";
export interface AppState {
  originId: string;
  destinationId: string;
  selectedRank: number;
  selectedFloor: Floor;
  selectedStepId: string | null;
  selectedPlaceId: string | null;
}
export const initialState: AppState = {
  originId: "3A102",
  destinationId: "3A101",
  selectedRank: 1,
  selectedFloor: "1F",
  selectedStepId: null,
  selectedPlaceId: null,
};
export type AppAction =
  | { type: "clear-place" }
  | { type: "floor" | "landing"; floor: Floor }
  | { type: "origin" | "destination"; id: string; floor: Floor }
  | { type: "swap"; floor: Floor }
  | { type: "rank"; rank: number; floor: Floor }
  | { type: "step"; id: string; floor: Floor }
  | { type: "place"; id: string; floor: Floor };
export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "clear-place":
      return { ...state, selectedPlaceId: null };
    case "landing":
      return { ...state, selectedFloor: action.floor, selectedStepId: null, selectedPlaceId: null };
    case "floor":
      return { ...state, selectedFloor: action.floor };
    case "origin":
      return {
        ...state,
        originId: action.id,
        selectedRank: 1,
        selectedFloor: action.floor,
        selectedStepId: null,
      };
    case "destination":
      return {
        ...state,
        destinationId: action.id,
        selectedRank: 1,
        selectedFloor: action.floor,
        selectedStepId: null,
      };
    case "swap":
      return {
        ...state,
        originId: state.destinationId,
        destinationId: state.originId,
        selectedRank: 1,
        selectedFloor: action.floor,
        selectedStepId: null,
      };
    case "rank":
      return {
        ...state,
        selectedRank: action.rank,
        selectedFloor: action.floor,
        selectedStepId: null,
      };
    case "step":
      return {
        ...state,
        selectedStepId: action.id,
        selectedFloor: action.floor,
      };
    case "place":
      return {
        ...state,
        selectedPlaceId: action.id,
        selectedFloor: action.floor,
      };
  }
}
