const { resolveWindowBounds } = require("../src/main/window-bounds");

const PRIMARY_WORK_AREA = { x: 0, y: 0, width: 1920, height: 1080 };

describe("resolveWindowBounds", () => {
  it("keeps bounds unchanged when they overlap a display's work area", () => {
    const bounds = { x: 100, y: 100, width: 1366, height: 900 };
    const displays = [{ workArea: PRIMARY_WORK_AREA }];

    const result = resolveWindowBounds(bounds, displays, PRIMARY_WORK_AREA);

    expect(result).toEqual(bounds);
  });

  it("keeps bounds that mostly overlap a secondary display", () => {
    const bounds = { x: 1900, y: 100, width: 1366, height: 900 };
    const displays = [
      { workArea: PRIMARY_WORK_AREA },
      { workArea: { x: 1920, y: 0, width: 1920, height: 1080 } }
    ];

    const result = resolveWindowBounds(bounds, displays, PRIMARY_WORK_AREA);

    expect(result).toEqual(bounds);
  });

  it("re-centers and clamps when bounds don't intersect any display (disconnected monitor)", () => {
    // Saved while a secondary monitor to the right was connected; it's now gone.
    const bounds = { x: 2200, y: 100, width: 1366, height: 900 };
    const displays = [{ workArea: PRIMARY_WORK_AREA }];

    const result = resolveWindowBounds(bounds, displays, PRIMARY_WORK_AREA);

    expect(result.x).toBeUndefined();
    expect(result.y).toBeUndefined();
    expect(result.width).toBeLessThanOrEqual(PRIMARY_WORK_AREA.width);
    expect(result.height).toBeLessThanOrEqual(PRIMARY_WORK_AREA.height);
  });

  it("re-centers when bounds only barely intersect a display", () => {
    const bounds = { x: 1910, y: 100, width: 1366, height: 900 };
    const displays = [{ workArea: PRIMARY_WORK_AREA }];

    const result = resolveWindowBounds(bounds, displays, PRIMARY_WORK_AREA);

    expect(result.x).toBeUndefined();
    expect(result.y).toBeUndefined();
  });

  it("clamps width/height to the primary work area when re-centering", () => {
    const bounds = { x: -5000, y: -5000, width: 2200, height: 1300 };
    const displays = [{ workArea: PRIMARY_WORK_AREA }];

    const result = resolveWindowBounds(bounds, displays, PRIMARY_WORK_AREA);

    expect(result.width).toBe(PRIMARY_WORK_AREA.width);
    expect(result.height).toBe(PRIMARY_WORK_AREA.height);
  });

  it("treats no displays as off-screen", () => {
    const bounds = { x: 100, y: 100, width: 1366, height: 900 };

    const result = resolveWindowBounds(bounds, [], PRIMARY_WORK_AREA);

    expect(result.x).toBeUndefined();
    expect(result.y).toBeUndefined();
  });
});
