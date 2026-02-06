// ============================================================================
// VOIDRUN — Visual Design Tokens
// All visual constants: colors, fonts, CRT effects, particle visuals.
// ============================================================================

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

export const COLORS = {
  // Core palette
  background: "#0a0a0f",
  player: "#00fff2",
  ui: "#00fff2",
  enemies: "#ff2d78",
  powerUps: "#39ff14",
  bullets: "#d4f0ff",
  explosions: "#ffa600",

  // Extended enemy colors
  enemyDrifter: "#ff2d78",
  enemyMiniDrifter: "#ff2d78",
  enemySeeker: "#ff1a5e",
  enemyOrbiter: "#ff0066",
  enemyPhaser: "#ff2d78",
  enemyTitanCore: "#cc0044",
  enemyTitanGlow: "#ff2d78",

  // UI colors
  hud: "#00fff2",
  hudScore: "#ffffff",
  hudMultiplier1x: "#ffffff",
  hudMultiplier2x: "#ffff00",
  hudMultiplier3x: "#ffa600",
  hudMultiplier4x: "#ff6600",
  hudMultiplier5x: "#ff0000",
  shieldChargeFull: "#00fff2",
  shieldChargeEmpty: "#1a3a3a",
  dashReady: "#00fff2",
  dashCooldown: "#1a3a3a",
  healthBarBg: "#1a0a0a",
  healthBarFill: "#cc0044",
  healthBarBorder: "#ff2d78",

  // Power-up specific
  powerUpRapidFire: "#00fff2",
  powerUpTripleShot: "#39ff14",
  powerUpShieldRecharge: "#4488ff",
  powerUpTimeSlow: "#aa44ff",
  powerUpNuke: "#ff2222",

  // Particle colors
  particleExplosion: "#ffa600",
  particleExplosionFade: "#ff440000", // fade to transparent amber
  particleThrust: "#00fff2",
  particleBulletPlayer: "#00fff2",
  particleBulletEnemy: "#ff2d78",
  particleOrbGlow: "#39ff14",

  // Effects
  crtScanline: "rgba(0, 0, 0, 0.08)",
  vignetteEdge: "rgba(0, 0, 0, 0.7)",
  nukeFlash: "#ffffff",
  timeSlowTint: "rgba(170, 68, 255, 0.08)",
  deathFlash: "#ff0000",

  // Menu
  menuTitle: "#00fff2",
  menuSubtitle: "#d4f0ff",
  menuText: "#aabbcc",
  menuHighlight: "#00fff2",
  menuDim: "#334455",
} as const;

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------

export const FONTS = {
  // Primary pixel font for HUD / in-game text
  hud: {
    family: '"Press Start 2P", monospace',
    weights: {
      normal: 400,
    },
    sizes: {
      score: 24,
      multiplier: 16,
      waveAnnounce: 32,
      hudLabel: 10,
      hudValue: 14,
      gameOver: 28,
      small: 8,
    },
  },

  // Sci-fi font for menus / titles
  display: {
    family: '"Orbitron", sans-serif',
    weights: {
      regular: 400,
      bold: 700,
      black: 900,
    },
    sizes: {
      title: 64,
      subtitle: 24,
      menuItem: 18,
      body: 14,
      leaderboardEntry: 16,
      buttonLabel: 16,
    },
  },

  // Google Fonts URLs for loading
  googleFontsUrls: [
    "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap",
    "https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&display=swap",
  ],
} as const;

// ---------------------------------------------------------------------------
// CRT Effect Parameters
// ---------------------------------------------------------------------------

export const CRT = {
  scanlines: {
    enabled: true,
    spacing: 2, // px between scanlines
    opacity: 0.08,
    color: "rgba(0, 0, 0, 0.08)",
  },

  vignette: {
    enabled: true,
    strength: 0.3, // 0 = none, 1 = fully black at edges
    radius: 0.75, // normalized (0-1), where gradient starts fading
  },

  chromaticAberration: {
    enabled: true,
    offset: 1.5, // px — red shifts left, blue shifts right
  },

  screenCurvature: {
    enabled: true,
    // Applied as CSS on the canvas container
    borderRadius: "12px",
    perspective: "800px",
    rotateX: "0.5deg", // subtle vertical curvature
    overflow: "hidden",
  },

  flicker: {
    enabled: true,
    minBrightness: 0.98,
    maxBrightness: 1.02,
    frequency: 30, // Hz
  },

  // Glow effect on bright elements (player, bullets, power-ups)
  glow: {
    enabled: true,
    playerGlow: {
      color: "#00fff2",
      blur: 12, // px
      opacity: 0.6,
    },
    bulletGlow: {
      color: "#d4f0ff",
      blur: 6,
      opacity: 0.4,
    },
    powerUpGlow: {
      color: "#39ff14",
      blur: 10,
      opacity: 0.5,
    },
    enemyGlow: {
      color: "#ff2d78",
      blur: 8,
      opacity: 0.3,
    },
    titanGlow: {
      color: "#cc0044",
      blur: 20,
      opacity: 0.5,
    },
  },
} as const;

// ---------------------------------------------------------------------------
// Animation Timing
// ---------------------------------------------------------------------------

export const ANIMATION = {
  // Power-up bob animation
  powerUpBob: {
    amplitude: 4, // px vertical bob
    frequency: 2, // Hz
  },

  // Menu animations
  titlePulse: {
    minScale: 0.98,
    maxScale: 1.02,
    frequency: 0.5, // Hz
  },

  pressStartBlink: {
    onDuration: 800, // ms visible
    offDuration: 400, // ms hidden
  },

  // Wave announcement
  waveAnnounce: {
    fadeInMs: 300,
    holdMs: 2000,
    fadeOutMs: 700,
    scale: 1.5, // starts scaled up, shrinks to 1.0
  },

  // Score popup (floating score text on enemy kill)
  scorePopup: {
    lifetime: 800, // ms
    floatSpeed: 1.5, // px/frame upward
    fadeStart: 0.5, // start fading at 50% lifetime
    fontSize: 12,
  },

  // Death animation
  playerDeath: {
    explosionDelay: 200, // ms before big explosion
    bigExplosionParticles: 50,
    slowMotionDuration: 1000, // ms of slow-mo after death
    slowMotionScale: 0.2,
    fadeToBlackDuration: 1500, // ms
  },

  // Boss intro
  bossIntro: {
    warningFlashCount: 3,
    warningFlashDuration: 300, // ms per flash
    zoomInDuration: 1000, // ms
    textDisplay: "WARNING",
  },
} as const;

// ---------------------------------------------------------------------------
// Layer Z-Indices (render order, lower = behind)
// ---------------------------------------------------------------------------

export const LAYERS = {
  background: 0,
  particles_behind: 1, // thrust, orb glow
  powerUps: 2,
  enemies: 3,
  player: 4,
  bullets: 5,
  particles_front: 6, // explosions, bullet trails
  hud: 7,
  effects: 8, // CRT overlay, screen shake, flash
  menu: 9,
} as const;
