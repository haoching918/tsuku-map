export const floorLabel = (floor: string) => floor.replace(/([1-5])F/g, "$1階");
export const japaneseLabel = (text: string) =>
  floorLabel(text).replace(/\bEV\b/g, "エレベーター");
