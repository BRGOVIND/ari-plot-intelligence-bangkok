// MR33 clause 1: "ตั้งแต่" includes the threshold itself.
export function classifyBuilding(heightM: number, floorAreaM2: number) {
  const highRise = heightM >= 23;
  const extraLarge = floorAreaM2 >= 10000;
  return { highRise, extraLarge, subjectToMR50: highRise || extraLarge };
}

// MR50 clause 5: "มากกว่า 30,000" is strictly greater than 30,000 m².
export function requiredMR50RoadWidth(floorAreaM2: number): number {
  return floorAreaM2 > 30000 ? 18 : 10;
}
