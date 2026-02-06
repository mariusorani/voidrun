// ============================================================================
// VOIDRUN — Player Controller
// Movement, shooting, shield, dash — the full player ship logic.
// ============================================================================

import type {
  Player,
  Bullet,
  Particle,
  InputState,
  GameState,
  ActivePowerUp,
  Vector2D,
} from '../../shared/types';
import { BulletOwner, ParticleType, PowerUpType } from '../../shared/types';
import { GAME_CONFIG } from '../../shared/config';
import { vecFromAngle, vecLen, vecScale, vecNorm, wrapPosition } from './physics';

const CFG = GAME_CONFIG.player;
let nextBulletId = 0;
let nextParticleId = 0;

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function createPlayer(): Player {
  return {
    id: 'player',
    position: { x: GAME_CONFIG.canvas.width / 2, y: GAME_CONFIG.canvas.height / 2 },
    velocity: { x: 0, y: 0 },
    rotation: -Math.PI / 2, // face up
    radius: CFG.radius,
    active: true,
    shieldCharges: CFG.shieldCharges,
    shieldCooldowns: [0, 0, 0],
    shieldActive: false,
    shieldActiveTimer: 0,
    dashCooldown: 0,
    isDashing: false,
    dashTimer: 0,
    fireCooldown: 0,
    score: 0,
    multiplier: 1.0,
    activePowerUps: [],
    alive: true,
  };
}

// ---------------------------------------------------------------------------
// Update — called every frame
// ---------------------------------------------------------------------------

export function updatePlayer(
  state: GameState,
  input: InputState,
  dt: number,
): void {
  const p = state.player;
  if (!p.alive) return;

  const dtScale = dt / 16.667; // normalise to 60fps frame

  // --- 4-directional WASD movement ---
  let moveX = 0;
  let moveY = 0;
  if (input.moveUp) moveY -= 1;
  if (input.moveDown) moveY += 1;
  if (input.moveLeft) moveX -= 1;
  if (input.moveRight) moveX += 1;

  // Normalize diagonal movement so it's not faster
  const moveMag = Math.sqrt(moveX * moveX + moveY * moveY);
  if (moveMag > 0) {
    moveX /= moveMag;
    moveY /= moveMag;
    p.velocity.x += moveX * CFG.speed * 0.15 * dtScale;
    p.velocity.y += moveY * CFG.speed * 0.15 * dtScale;

    // Rotate ship to face movement direction
    p.rotation = Math.atan2(moveY, moveX);

    // Spawn thrust particles
    spawnThrustParticles(state, p);
  }

  // --- Friction ---
  p.velocity.x *= Math.pow(CFG.friction, dtScale);
  p.velocity.y *= Math.pow(CFG.friction, dtScale);

  // --- Speed cap ---
  const speed = vecLen(p.velocity);
  if (speed > CFG.speed) {
    const ratio = CFG.speed / speed;
    p.velocity.x *= ratio;
    p.velocity.y *= ratio;
  }

  // --- Dash ---
  updateDash(p, input, dt, state);

  // --- Move ---
  if (!p.isDashing) {
    p.position.x += p.velocity.x * dtScale;
    p.position.y += p.velocity.y * dtScale;
  }

  // --- Screen wrap ---
  wrapPosition(p.position);

  // --- Shield ---
  updateShield(p, input, dt);

  // --- Shoot ---
  updateShooting(state, input, dt);

  // --- Power-up timers ---
  updatePowerUps(state, dt);
}

// ---------------------------------------------------------------------------
// Dash
// ---------------------------------------------------------------------------

function updateDash(p: Player, input: InputState, dt: number, state: GameState): void {
  // Tick cooldown
  if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);

  // Active dash tick
  if (p.isDashing) {
    p.dashTimer -= dt;
    if (p.dashTimer <= 0) {
      p.isDashing = false;
      p.dashTimer = 0;
    }
    return;
  }

  // Initiate dash
  if (input.dash && p.dashCooldown <= 0) {
    p.isDashing = true;
    p.dashTimer = CFG.dashDuration;
    p.dashCooldown = CFG.dashCooldown;

    // Teleport in facing direction
    const dir = vecFromAngle(p.rotation);
    const startPos = { x: p.position.x, y: p.position.y };
    p.position.x += dir.x * CFG.dashDistance;
    p.position.y += dir.y * CFG.dashDistance;

    // Spawn afterimage particles along path
    spawnDashAfterimages(state, startPos, p.position, p.rotation);
  }
}

// ---------------------------------------------------------------------------
// Shield
// ---------------------------------------------------------------------------

function updateShield(p: Player, input: InputState, dt: number): void {
  // Recharge shield charges
  for (let i = 0; i < 3; i++) {
    if (p.shieldCooldowns[i] > 0) {
      p.shieldCooldowns[i] = Math.max(0, p.shieldCooldowns[i] - dt);
      if (p.shieldCooldowns[i] === 0 && p.shieldCharges < 3) {
        p.shieldCharges++;
      }
    }
  }

  // Active shield tick
  if (p.shieldActive) {
    p.shieldActiveTimer -= dt;
    if (p.shieldActiveTimer <= 0) {
      p.shieldActive = false;
      p.shieldActiveTimer = 0;
    }
  }

  // Activate shield
  if (input.shield && !p.shieldActive && p.shieldCharges > 0) {
    p.shieldActive = true;
    p.shieldActiveTimer = CFG.shieldActiveDuration;
    p.shieldCharges--;
    // Find an available cooldown slot and start recharging
    for (let i = 0; i < 3; i++) {
      if (p.shieldCooldowns[i] === 0 && i >= p.shieldCharges) {
        p.shieldCooldowns[i] = CFG.shieldRechargeDuration;
        break;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Shooting
// ---------------------------------------------------------------------------

function updateShooting(state: GameState, input: InputState, dt: number): void {
  const p = state.player;

  if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);

  if (!input.shoot || p.fireCooldown > 0) return;

  const hasRapidFire = p.activePowerUps.some((pu) => pu.type === PowerUpType.RapidFire);
  const hasTripleShot = p.activePowerUps.some((pu) => pu.type === PowerUpType.TripleShot);

  p.fireCooldown = hasRapidFire ? GAME_CONFIG.powerUp.rapidFireRate : CFG.fireRate;

  const angles: number[] = [p.rotation];
  if (hasTripleShot) {
    const spread = (GAME_CONFIG.powerUp.tripleShotSpread * Math.PI) / 180;
    angles.push(p.rotation - spread, p.rotation + spread);
  }

  for (const angle of angles) {
    const dir = vecFromAngle(angle);
    const bullet: Bullet = {
      id: `pb_${nextBulletId++}`,
      position: {
        x: p.position.x + dir.x * (p.radius + 4),
        y: p.position.y + dir.y * (p.radius + 4),
      },
      velocity: {
        x: dir.x * CFG.bulletSpeed + p.velocity.x * 0.3,
        y: dir.y * CFG.bulletSpeed + p.velocity.y * 0.3,
      },
      rotation: angle,
      radius: 3,
      active: true,
      owner: BulletOwner.Player,
      lifetime: CFG.bulletLifetime,
      damage: CFG.bulletDamage,
    };
    state.bullets.push(bullet);
  }
}

// ---------------------------------------------------------------------------
// Power-Ups
// ---------------------------------------------------------------------------

function updatePowerUps(state: GameState, dt: number): void {
  const p = state.player;
  for (let i = p.activePowerUps.length - 1; i >= 0; i--) {
    p.activePowerUps[i].remainingMs -= dt;
    if (p.activePowerUps[i].remainingMs <= 0) {
      const removed = p.activePowerUps[i];
      p.activePowerUps.splice(i, 1);
      // If time slow ended, restore timeScale
      if (removed.type === PowerUpType.TimeSlow) {
        state.timeScale = 1.0;
      }
    }
  }
}

export function applyPowerUp(state: GameState, type: PowerUpType): void {
  const p = state.player;
  const cfg = GAME_CONFIG.powerUp;

  switch (type) {
    case PowerUpType.RapidFire: {
      const existing = p.activePowerUps.find((pu) => pu.type === PowerUpType.RapidFire);
      if (existing) existing.remainingMs = cfg.rapidFireDuration;
      else p.activePowerUps.push({ type, remainingMs: cfg.rapidFireDuration });
      break;
    }
    case PowerUpType.TripleShot: {
      const existing = p.activePowerUps.find((pu) => pu.type === PowerUpType.TripleShot);
      if (existing) existing.remainingMs = cfg.tripleShotDuration;
      else p.activePowerUps.push({ type, remainingMs: cfg.tripleShotDuration });
      break;
    }
    case PowerUpType.ShieldRecharge:
      p.shieldCharges = CFG.shieldCharges;
      p.shieldCooldowns = [0, 0, 0];
      break;
    case PowerUpType.TimeSlow: {
      const existing = p.activePowerUps.find((pu) => pu.type === PowerUpType.TimeSlow);
      if (existing) existing.remainingMs = cfg.timeSlowDuration;
      else p.activePowerUps.push({ type, remainingMs: cfg.timeSlowDuration });
      state.timeScale = cfg.timeSlowScale;
      break;
    }
    case PowerUpType.Nuke:
      // Kill all enemies — handled by engine collision pass
      // We just mark it; the engine will do the killing
      for (const enemy of state.enemies) {
        if (enemy.active) {
          enemy.hp = 0;
        }
      }
      state.screenShake = {
        magnitude: GAME_CONFIG.screenShake.nuke.magnitude,
        duration: GAME_CONFIG.screenShake.nuke.duration,
        maxDuration: GAME_CONFIG.screenShake.nuke.duration,
      };
      break;
  }
}

// ---------------------------------------------------------------------------
// Particle helpers
// ---------------------------------------------------------------------------

function spawnThrustParticles(state: GameState, p: Player): void {
  const cfg = GAME_CONFIG.particles.thrust;
  const backAngle = p.rotation + Math.PI;
  const spreadRad = (cfg.spread / 2) * (Math.PI / 180);

  for (let i = 0; i < cfg.count; i++) {
    const angle = backAngle + (Math.random() - 0.5) * 2 * spreadRad;
    const speed = cfg.speed[0] + Math.random() * (cfg.speed[1] - cfg.speed[0]);
    const size = cfg.size[0] + Math.random() * (cfg.size[1] - cfg.size[0]);

    state.particles.push({
      id: `tp_${nextParticleId++}`,
      position: { x: p.position.x, y: p.position.y },
      velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
      lifetime: cfg.lifetime,
      maxLifetime: cfg.lifetime,
      size,
      color: cfg.color,
      type: ParticleType.Thrust,
    });
  }
}

function spawnDashAfterimages(
  state: GameState,
  from: Vector2D,
  to: Vector2D,
  rotation: number,
): void {
  const cfg = GAME_CONFIG.particles.dashAfterimage;
  for (let i = 0; i < cfg.count; i++) {
    const t = i / (cfg.count - 1);
    state.particles.push({
      id: `da_${nextParticleId++}`,
      position: {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
      },
      velocity: { x: 0, y: 0 },
      lifetime: cfg.lifetime,
      maxLifetime: cfg.lifetime,
      size: GAME_CONFIG.player.radius * 2,
      color: '#00fff2',
      type: ParticleType.DashAfterimage,
      rotation,
      opacity: cfg.startOpacity,
    });
  }
}

// ---------------------------------------------------------------------------
// Hit handling
// ---------------------------------------------------------------------------

export function playerHit(state: GameState): void {
  const p = state.player;

  if (p.isDashing) return; // invulnerable during dash

  if (p.shieldActive) {
    // Shield absorbs hit but multiplier resets
    p.multiplier = GAME_CONFIG.scoring.multiplierResetValue;
    state.screenShake = {
      magnitude: GAME_CONFIG.screenShake.playerHit.magnitude,
      duration: GAME_CONFIG.screenShake.playerHit.duration,
      maxDuration: GAME_CONFIG.screenShake.playerHit.duration,
    };
    return;
  }

  // Player dies
  p.alive = false;
  p.active = false;
  state.screenShake = {
    magnitude: GAME_CONFIG.screenShake.playerDeath.magnitude,
    duration: GAME_CONFIG.screenShake.playerDeath.duration,
    maxDuration: GAME_CONFIG.screenShake.playerDeath.duration,
  };

  // Spawn death explosion
  spawnExplosion(state, p.position, 40);
}

export function spawnExplosion(state: GameState, pos: Vector2D, count?: number): void {
  const cfg = GAME_CONFIG.particles.explosion;
  const n = count ?? cfg.count;

  for (let i = 0; i < n; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = cfg.speed[0] + Math.random() * (cfg.speed[1] - cfg.speed[0]);
    const size = cfg.size[0] + Math.random() * (cfg.size[1] - cfg.size[0]);

    state.particles.push({
      id: `ex_${nextParticleId++}`,
      position: { x: pos.x, y: pos.y },
      velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
      lifetime: cfg.lifetime,
      maxLifetime: cfg.lifetime,
      size,
      color: cfg.color,
      type: ParticleType.Explosion,
    });
  }
}
