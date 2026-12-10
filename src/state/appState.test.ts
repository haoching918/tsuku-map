import { expect, it } from "vitest";
import { appReducer, initialState } from "./appState";
it("keeps route selection through floor changes", () => {
  const s = { ...initialState, selectedRank: 2 };
  expect(appReducer(s, { type: "floor", floor: "2F" })).toMatchObject({
    selectedRank: 2,
    originId: "3A102",
    selectedFloor: "2F",
  });
});
it("resets rank on endpoint change", () =>
  expect(
    appReducer(
      { ...initialState, selectedRank: 2 },
      { type: "destination", id: "3A201", floor: "1F" },
    ),
  ).toMatchObject({
    selectedRank: 1,
    destinationId: "3A201",
    selectedFloor: "1F",
  }));
it("swaps endpoints without reversing a route", () =>
  expect(appReducer(initialState, { type: "swap", floor: "1F" })).toMatchObject(
    { originId: "3A101", destinationId: "3A102" },
  ));
it("opens a changed destination on the origin floor rather than the browsed floor", () =>
  expect(
    appReducer(
      { ...initialState, selectedFloor: "5F" },
      { type: "destination", id: "3A201", floor: "1F" },
    ).selectedFloor,
  ).toBe("1F"));
