export const ALLOWED = {
  uiDensity: ["compact", "normal", "large"],
  iconSize: ["small", "normal", "large"],
  cardSize: ["small", "medium", "large"],
  animationSpeed: ["slow", "normal", "fast", "off"],
  focusColor: ["yellow", "green", "cyan", "red"],
  focusThickness: ["thin", "normal", "thick"],
  cardOverlapMode: ["compact", "normal", "expanded"],
  layoutMode: ["classic", "side-rails"],
  hintAutoDelay: [0, 5000, 10000, 20000, 30000],
  victoryAnimationType: [
    'return',
    'waterfall',
    'fanout',
    'royalMarch',
    'reverseBuild',
    'waterwheel',
    'shuffle',
    'random'
  ]
} as const;

export function createDefaultPreferences() {
  return {
    version: 1,
    ui: {
      density: "normal",
      startFullScreen: false,
      iconSize: "normal",
      cardSize: "medium",
      showIconText: true,
      fullWidthMode: false,
      layoutMode: "classic"
    },
    animation: {
      speed: "normal",
      selectionGlow: true,
      victoryAnimation: true,
      victoryAnimationType: "random"
    },
    accessibility: {
      focusColor: "yellow",
      focusThickness: "normal",
      showKeyboardShortcuts: false,
      confirmNewGame: true,
      highContrast: false,
      fourColorSuits: false
    },
    board: {
      cardOverlapMode: "compact",
      showCardShadows: true
    },
    hints: {
      autoHintDelay: 0
    }
  };
}

function pickEnum(value: any, allowed: readonly any[], fallback: any) {
  return allowed.includes(value) ? value : fallback;
}

function pickBool(value: any, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback;
}

export function normalizePreferences(input: any) {
  const defaults = createDefaultPreferences();
  if (!input || typeof input !== 'object') return defaults;

  const inUi = input.ui || {};
  const inAn = input.animation || {};
  const inAcc = input.accessibility || {};
  const inBd = input.board || {};
  const inHt = input.hints || {};

  return {
    version: 1,
    ui: {
      density: pickEnum(inUi.density, ALLOWED.uiDensity, defaults.ui.density),
      fullWidthMode: pickBool(inUi.fullWidthMode, defaults.ui.fullWidthMode),
      startFullScreen: pickBool(inUi.startFullScreen, defaults.ui.startFullScreen),
      iconSize: pickEnum(inUi.iconSize, ALLOWED.iconSize, defaults.ui.iconSize),
      cardSize: pickEnum(inUi.cardSize, ALLOWED.cardSize, defaults.ui.cardSize),
      showIconText: pickBool(inUi.showIconText, defaults.ui.showIconText),
      layoutMode: pickEnum(inUi.layoutMode, ALLOWED.layoutMode, defaults.ui.layoutMode)
    },
    animation: {
      speed: pickEnum(inAn.speed, ALLOWED.animationSpeed, defaults.animation.speed),
      selectionGlow: pickBool(inAn.selectionGlow, defaults.animation.selectionGlow),
      victoryAnimation: pickBool(inAn.victoryAnimation, defaults.animation.victoryAnimation),
      victoryAnimationType: pickEnum(inAn.victoryAnimationType, ALLOWED.victoryAnimationType, defaults.animation.victoryAnimationType)
    },
    accessibility: {
      focusColor: pickEnum(inAcc.focusColor, ALLOWED.focusColor, defaults.accessibility.focusColor),
      focusThickness: pickEnum(inAcc.focusThickness, ALLOWED.focusThickness, defaults.accessibility.focusThickness),
      showKeyboardShortcuts: pickBool(inAcc.showKeyboardShortcuts, defaults.accessibility.showKeyboardShortcuts),
      confirmNewGame: pickBool(inAcc.confirmNewGame, defaults.accessibility.confirmNewGame),
      highContrast: pickBool(inAcc.highContrast, defaults.accessibility.highContrast),
      fourColorSuits: pickBool(inAcc.fourColorSuits, defaults.accessibility.fourColorSuits)
    },
    board: {
      cardOverlapMode: pickEnum(inBd.cardOverlapMode, ALLOWED.cardOverlapMode, defaults.board.cardOverlapMode),
      showCardShadows: pickBool(inBd.showCardShadows, defaults.board.showCardShadows)
    },
    hints: {
      autoHintDelay: ALLOWED.hintAutoDelay.includes(inHt.autoHintDelay) ? inHt.autoHintDelay : defaults.hints.autoHintDelay
    }
  };
}

export default {
  createDefaultPreferences,
  normalizePreferences,
  ALLOWED
};

export type Preferences = ReturnType<typeof createDefaultPreferences>;
export type PreferencesUI = Preferences['ui'];
export type PreferencesAnimation = Preferences['animation'];
export type PreferencesAccessibility = Preferences['accessibility'];
export type PreferencesBoard = Preferences['board'];
export type PreferencesHints = Preferences['hints'];
