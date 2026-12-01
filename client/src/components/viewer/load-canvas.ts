// One shared import promise for the 3D viewer (three.js + R3F, the heaviest chunk).
// The app shell starts it in the background so the twin opens without a download waterfall.

let promise: Promise<typeof import("./facility-canvas")> | null = null;

export function loadFacilityCanvas() {
  promise ??= import("./facility-canvas");
  return promise;
}
