import {
  createDefaultPreferences,
  normalizePreferences,
  ALLOWED
} from "../src/shared/preferences-schema";

describe("preferences-schema", () => {
  it("creates a complete default preferences object", () => {
    const prefs = createDefaultPreferences();
    expect(prefs.version).toBe(1);
    expect(ALLOWED.uiDensity).toContain(prefs.ui.density);
    expect(ALLOWED.animationSpeed).toContain(prefs.animation.speed);
    expect(ALLOWED.focusColor).toContain(prefs.accessibility.focusColor);
    expect(ALLOWED.focusThickness).toContain(prefs.accessibility.focusThickness);
    expect(ALLOWED.cardOverlapMode).toContain(prefs.board.cardOverlapMode);
    expect(typeof prefs.board.showCardShadows).toBe("boolean");
    expect(typeof prefs.accessibility.confirmNewGame).toBe("boolean");
    expect(prefs.accessibility.highContrast).toBe(false);
    expect(prefs.accessibility.fourColorSuits).toBe(false);
  });

  it("returns defaults for null/invalid input", () => {
    expect(normalizePreferences(null)).toEqual(createDefaultPreferences());
    expect(normalizePreferences(undefined)).toEqual(createDefaultPreferences());
    expect(normalizePreferences("garbage")).toEqual(createDefaultPreferences());
  });

  it("preserves valid values and replaces invalid ones with defaults", () => {
    const input = {
      ui: { density: "large", fullWidthMode: true },
      animation: { speed: "BOGUS", selectionGlow: false, victoryAnimation: true },
      accessibility: { focusColor: "cyan", focusThickness: "thick", confirmNewGame: false, highContrast: true, fourColorSuits: true },
      board: { cardOverlapMode: "expanded", showCardShadows: false }
    };
    const out = normalizePreferences(input);
    expect(out.ui.density).toBe("large");
    expect(out.ui.fullWidthMode).toBe(true);
    expect(out.animation.speed).toBe("normal"); // invalid → default
    expect(out.animation.selectionGlow).toBe(false);
    expect(out.accessibility.focusColor).toBe("cyan");
    expect(out.accessibility.focusThickness).toBe("thick");
    expect(out.accessibility.confirmNewGame).toBe(false);
    expect(out.accessibility.highContrast).toBe(true);
    expect(out.accessibility.fourColorSuits).toBe(true);
    expect(out.board.cardOverlapMode).toBe("expanded");
    expect(out.board.showCardShadows).toBe(false);
  });

  it("rejects a non-boolean highContrast", () => {
    const out = normalizePreferences({ accessibility: { highContrast: "yes" } });
    expect(out.accessibility.highContrast).toBe(false);
  });

  it("ignores unknown top-level keys", () => {
    const out = normalizePreferences({ malicious: { foo: 1 }, ui: { density: "compact" } });
    expect(out.ui.density).toBe("compact");
    expect(out.malicious).toBeUndefined();
  });
});
