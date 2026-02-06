// ============================================================================
// VOIDRUN — Game Configuration
// All tunable constants in a single config object.
// ============================================================================

import { EnemyType, type GameConfig } from "./types";

export const GAME_CONFIG: GameConfig = {
  // --------------------------------------------------------------------------
  // Canvas
  // --------------------------------------------------------------------------
  canvas: {
    width: 1200,
    height: 800,
    targetFps: 60,
  },

  // --------------------------------------------------------------------------
  // Player
  // --------------------------------------------------------------------------
  player: {
    speed: 4,
    friction: 0.97,
    bulletSpeed: 8,
    bulletLifetime: 1500, // 90 frames at 60fps
    bulletDamage: 1,
    fireRate: 150,
    radius: 14,
    dashDistance: 120,
    dashCooldown: 2000,
    dashDuration: 100, // invulnerable for 100ms during dash
    shieldCharges: 3,
    shieldRechargeDuration: 10_000,
    shieldActiveDuration: 500,
  },

  // --------------------------------------------------------------------------
  // Enemies
  // --------------------------------------------------------------------------
  enemies: {
    [EnemyType.Drifter]: {
      speed: 1.0,
      hp: 1,
      radius: 24,
      scoreValue: 10,
      spawnWeight: 10,
      color: "#ff2d78",
    },
    [EnemyType.MiniDrifter]: {
      speed: 1.5,
      hp: 1,
      radius: 12,
      scoreValue: 5,
      spawnWeight: 0, // never spawned directly, only from Drifter split
      color: "#ff2d78",
    },
    [EnemyType.Seeker]: {
      speed: 3.5,
      hp: 1,
      radius: 10,
      scoreValue: 15,
      spawnWeight: 6,
      color: "#ff1a5e",
    },
    [EnemyType.Orbiter]: {
      speed: 2.0,
      hp: 3,
      radius: 18,
      scoreValue: 30,
      spawnWeight: 4,
      color: "#ff0066",
    },
    [EnemyType.Phaser]: {
      speed: 0,
      hp: 2,
      radius: 16,
      scoreValue: 50,
      spawnWeight: 2,
      color: "#ff2d78",
    },
    [EnemyType.Titan]: {
      speed: 0.5,
      hp: 50, // base HP; actual = 50 + wave * 10
      radius: 60,
      scoreValue: 100, // base; actual = 100 * wave_number
      spawnWeight: 0, // spawned explicitly on boss waves
      color: "#cc0044",
    },
  },

  // --------------------------------------------------------------------------
  // Power-Ups
  // --------------------------------------------------------------------------
  powerUp: {
    dropChance: 0.15,
    despawnTime: 10_000,
    collectRadius: 40,
    rapidFireDuration: 8000,
    rapidFireRate: 50,
    tripleShotDuration: 8000,
    tripleShotSpread: 15, // degrees
    timeSlowDuration: 5000,
    timeSlowScale: 0.3,
  },

  // --------------------------------------------------------------------------
  // Scoring
  // --------------------------------------------------------------------------
  scoring: {
    multiplierIncrement: 0.1,
    multiplierMax: 5.0,
    multiplierResetValue: 1.0,
  },

  // --------------------------------------------------------------------------
  // Wave System
  // --------------------------------------------------------------------------
  wave: {
    baseEnemies: 5,
    enemiesPerWave: 3,
    bossInterval: 5,
    spawnStaggerMs: 400,
    waveIntroDurationMs: 3000,
    waveBreatherMs: 2000,
  },

  // --------------------------------------------------------------------------
  // Difficulty Scaling (applied per wave beyond wave 10)
  // --------------------------------------------------------------------------
  difficulty: {
    speedScalePerWave: 0.02,
    bulletSpeedScalePerWave: 0.015,
    spawnStaggerReduction: 50,
    minSpawnStagger: 500,
    dropChanceReduction: 0.005,
    minDropChance: 0.05,
  },

  // --------------------------------------------------------------------------
  // Particles
  // --------------------------------------------------------------------------
  particles: {
    explosion: {
      count: 20,
      lifetime: 300,
      speed: [2, 6],
      size: [2, 5],
      spread: 360,
      color: "#ffa600",
    },
    thrust: {
      count: 5,
      lifetime: 200,
      speed: [1, 3],
      size: [2, 4],
      spread: 40, // ±20° backward cone
      color: "#00fff2",
    },
    bulletTrailPlayer: {
      count: 2,
      lifetime: 100,
      speed: [0.5, 1.5],
      size: [1, 2],
      spread: 30,
      color: "#00fff2",
    },
    bulletTrailEnemy: {
      count: 2,
      lifetime: 100,
      speed: [0.5, 1.5],
      size: [1, 2],
      spread: 30,
      color: "#ff2d78",
    },
    orbGlow: {
      count: 3,
      lifetime: 400,
      speed: [0.3, 0.8],
      size: [1, 3],
      spread: 360,
      color: "#39ff14",
    },
    dashAfterimage: {
      count: 5,
      lifetime: 300,
      startOpacity: 0.6,
    },
  },

  // --------------------------------------------------------------------------
  // Screen Shake
  // --------------------------------------------------------------------------
  screenShake: {
    playerHit: { magnitude: 4, duration: 200 },
    playerDeath: { magnitude: 12, duration: 500 },
    titanPhaseChange: { magnitude: 6, duration: 300 },
    nuke: { magnitude: 10, duration: 400 },
  },
};
