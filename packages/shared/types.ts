// ============================================================================
// VOIDRUN — Shared Type Definitions
// All TypeScript interfaces and enums used across client and server packages.
// ============================================================================

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export interface Vector2D {
  x: number;
  y: number;
}

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

export interface Entity {
  id: string;
  position: Vector2D;
  velocity: Vector2D;
  rotation: number; // radians, 0 = right, increases counter-clockwise
  radius: number;
  active: boolean;
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

export interface Player extends Entity {
  shieldCharges: number; // 0-3
  shieldCooldowns: [number, number, number]; // ms remaining per charge (0 = ready)
  shieldActive: boolean; // true while shield is absorbing
  shieldActiveTimer: number; // ms remaining on current shield activation
  dashCooldown: number; // ms remaining until dash is available (0 = ready)
  isDashing: boolean;
  dashTimer: number; // ms remaining in current dash
  fireCooldown: number; // ms remaining until next shot (0 = ready)
  score: number;
  multiplier: number; // 1.0 - 5.0
  activePowerUps: ActivePowerUp[];
  alive: boolean;
}

export interface ActivePowerUp {
  type: PowerUpType;
  remainingMs: number;
}

// ---------------------------------------------------------------------------
// Enemies
// ---------------------------------------------------------------------------

export enum EnemyType {
  Drifter = "drifter",
  MiniDrifter = "mini_drifter",
  Seeker = "seeker",
  Orbiter = "orbiter",
  Phaser = "phaser",
  Titan = "titan",
}

export interface Enemy extends Entity {
  type: EnemyType;
  hp: number;
  maxHp: number;
  scoreValue: number;

  // Drifter-specific
  isMini?: boolean;

  // Seeker-specific
  lifetime?: number; // ms remaining before self-destruct

  // Orbiter-specific
  anchorPoint?: Vector2D;
  orbitRadius?: number;
  orbitAngle?: number; // current angle around anchor
  shootCooldown?: number; // ms until next radial shot

  // Phaser-specific
  phaseState?: "visible" | "invisible" | "transitioning";
  phaseTimer?: number; // ms remaining in current phase state

  // Titan-specific
  phase?: 1 | 2 | 3;
  spiralAngle?: number;
  spawnCooldown?: number; // ms until next minion spawn
  burstCooldown?: number; // ms until next burst fire
}

// ---------------------------------------------------------------------------
// Bullets
// ---------------------------------------------------------------------------

export enum BulletOwner {
  Player = "player",
  Enemy = "enemy",
}

export interface Bullet extends Entity {
  owner: BulletOwner;
  lifetime: number; // ms remaining
  damage: number;
}

// ---------------------------------------------------------------------------
// Particles
// ---------------------------------------------------------------------------

export enum ParticleType {
  Explosion = "explosion",
  Thrust = "thrust",
  BulletTrail = "bullet_trail",
  OrbGlow = "orb_glow",
  DashAfterimage = "dash_afterimage",
}

export interface Particle {
  id: string;
  position: Vector2D;
  velocity: Vector2D;
  lifetime: number; // ms remaining
  maxLifetime: number; // ms total (for calculating alpha)
  size: number;
  color: string; // hex color
  type: ParticleType;
  rotation?: number; // for afterimage particles
  opacity?: number; // override calculated opacity
}

// ---------------------------------------------------------------------------
// Power-Ups
// ---------------------------------------------------------------------------

export enum PowerUpType {
  RapidFire = "rapid_fire",
  TripleShot = "triple_shot",
  ShieldRecharge = "shield_recharge",
  TimeSlow = "time_slow",
  Nuke = "nuke",
}

export interface PowerUp extends Entity {
  type: PowerUpType;
  lifetime: number; // ms remaining before despawn
  bobOffset: number; // current bob animation offset
}

// ---------------------------------------------------------------------------
// Game State
// ---------------------------------------------------------------------------

export enum GamePhase {
  Menu = "menu",
  Playing = "playing",
  WaveIntro = "wave_intro",
  WaveComplete = "wave_complete",
  BossIntro = "boss_intro",
  Paused = "paused",
  GameOver = "game_over",
}

export interface Wave {
  number: number;
  totalEnemies: number;
  enemiesSpawned: number;
  enemiesRemaining: number; // alive on screen + not yet spawned
  isBossWave: boolean;
  spawnQueue: EnemyType[];
  spawnTimer: number; // ms until next spawn from queue
}

export interface GameState {
  phase: GamePhase;
  player: Player;
  enemies: Enemy[];
  bullets: Bullet[];
  particles: Particle[];
  powerUps: PowerUp[];
  wave: Wave;
  score: number;
  highScore: number;
  screenShake: ScreenShake;
  timeScale: number; // 1.0 normal, 0.3 during Time Slow
  elapsed: number; // total ms since game start
  deltaTime: number; // ms since last frame
}

export interface ScreenShake {
  magnitude: number; // current pixel offset magnitude
  duration: number; // ms remaining
  maxDuration: number; // ms total (for decay calculation)
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

export interface InputState {
  // Movement (WASD / Arrow keys — 4-directional)
  moveUp: boolean;
  moveDown: boolean;
  moveLeft: boolean;
  moveRight: boolean;

  // Actions
  shoot: boolean;
  shield: boolean;
  dash: boolean;
  pause: boolean;

  // Mouse
  mouseX: number;
  mouseY: number;
  mouseDown: boolean; // left button
  rightMouseDown: boolean;
  middleMouseDown: boolean;
}

// ---------------------------------------------------------------------------
// Scoring & Leaderboard
// ---------------------------------------------------------------------------

export interface ScoreEntry {
  score: number;
  wave: number;
  multiplierPeak: number;
  enemiesKilled: number;
  timestamp: number; // Unix ms
}

export interface LeaderboardEntry extends ScoreEntry {
  id: string;
  playerName: string;
  rank: number;
}

// ---------------------------------------------------------------------------
// Game Config (see config.ts for values)
// ---------------------------------------------------------------------------

export interface EnemyConfig {
  speed: number;
  hp: number;
  radius: number;
  scoreValue: number;
  spawnWeight: number; // relative weight for random selection
  color: string;
}

export interface ParticleConfig {
  count: number;
  lifetime: number; // ms
  speed: [number, number]; // [min, max] units/frame
  size: [number, number]; // [min, max] px
  spread: number; // degrees (full angle)
  color: string;
}

export interface GameConfig {
  canvas: {
    width: number;
    height: number;
    targetFps: number;
  };

  player: {
    speed: number;
    friction: number;
    bulletSpeed: number;
    bulletLifetime: number; // ms
    bulletDamage: number;
    fireRate: number; // ms between shots
    radius: number;
    dashDistance: number;
    dashCooldown: number; // ms
    dashDuration: number; // ms (invulnerability window)
    shieldCharges: number;
    shieldRechargeDuration: number; // ms per charge
    shieldActiveDuration: number; // ms per activation
  };

  enemies: Record<EnemyType, EnemyConfig>;

  powerUp: {
    dropChance: number; // 0-1
    despawnTime: number; // ms
    collectRadius: number; // px
    rapidFireDuration: number; // ms
    rapidFireRate: number; // ms between shots
    tripleShotDuration: number; // ms
    tripleShotSpread: number; // degrees
    timeSlowDuration: number; // ms
    timeSlowScale: number; // 0-1
  };

  scoring: {
    multiplierIncrement: number;
    multiplierMax: number;
    multiplierResetValue: number;
  };

  wave: {
    baseEnemies: number;
    enemiesPerWave: number;
    bossInterval: number; // every N waves
    spawnStaggerMs: number; // ms between each enemy spawn
    waveIntroDurationMs: number; // ms for "WAVE X" display
    waveBreatherMs: number; // ms between waves
  };

  difficulty: {
    speedScalePerWave: number; // multiplier added per wave after 10
    bulletSpeedScalePerWave: number;
    spawnStaggerReduction: number; // ms reduction per wave
    minSpawnStagger: number; // ms
    dropChanceReduction: number; // per wave reduction
    minDropChance: number;
  };

  particles: {
    explosion: ParticleConfig;
    thrust: ParticleConfig;
    bulletTrailPlayer: ParticleConfig;
    bulletTrailEnemy: ParticleConfig;
    orbGlow: ParticleConfig;
    dashAfterimage: {
      count: number;
      lifetime: number;
      startOpacity: number;
    };
  };

  screenShake: {
    playerHit: { magnitude: number; duration: number };
    playerDeath: { magnitude: number; duration: number };
    titanPhaseChange: { magnitude: number; duration: number };
    nuke: { magnitude: number; duration: number };
  };
}
