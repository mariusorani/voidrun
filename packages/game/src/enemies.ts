// ============================================================================
// VOIDRUN — Enemy Types & AI
// Drifter, Seeker, Orbiter, Phaser, Titan
// ============================================================================

import type { Enemy, Bullet, GameState, Vector2D } from '../../shared/types';
import { EnemyType, BulletOwner, ParticleType } from '../../shared/types';
import { GAME_CONFIG } from '../../shared/config';
import {
  vecFromAngle,
  vecSub,
  vecNorm,
  vecLen,
  vecScale,
  vecAdd,
  wrapPosition,
  clampPosition,
} from './physics';
import { spawnExplosion } from './player';

let nextEnemyId = 0;
let nextBulletId = 0;

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function createEnemy(type: EnemyType, position: Vector2D, waveNumber: number): Enemy {
  const cfg = GAME_CONFIG.enemies[type];
  const diffScale = getDifficultyScale(waveNumber);

  const base: Enemy = {
    id: `e_${nextEnemyId++}`,
    position: { ...position },
    velocity: { x: 0, y: 0 },
    rotation: Math.random() * Math.PI * 2,
    radius: cfg.radius,
    active: true,
    type,
    hp: cfg.hp,
    maxHp: cfg.hp,
    scoreValue: cfg.scoreValue,
  };

  switch (type) {
    case EnemyType.Drifter:
    case EnemyType.MiniDrifter:
      base.isMini = type === EnemyType.MiniDrifter;
      // Random drift direction
      base.velocity = vecScale(vecFromAngle(Math.random() * Math.PI * 2), cfg.speed * diffScale);
      break;

    case EnemyType.Seeker:
      base.lifetime = 5000; // 5 second self-destruct
      break;

    case EnemyType.Orbiter:
      base.anchorPoint = { ...position };
      base.orbitRadius = 80 + Math.random() * 70; // 80-150
      base.orbitAngle = Math.random() * Math.PI * 2;
      base.shootCooldown = 3000;
      break;

    case EnemyType.Phaser:
      base.phaseState = 'visible';
      base.phaseTimer = 2000;
      break;

    case EnemyType.Titan: {
      const titanHp = 50 + waveNumber * 10;
      base.hp = titanHp;
      base.maxHp = titanHp;
      base.scoreValue = 100 * waveNumber;
      base.phase = 1;
      base.spiralAngle = 0;
      base.spawnCooldown = 5000;
      base.burstCooldown = 2000;
      break;
    }
  }

  return base;
}

function getDifficultyScale(wave: number): number {
  if (wave <= 10) return 1.0;
  return 1.0 + (wave - 10) * GAME_CONFIG.difficulty.speedScalePerWave;
}

function getBulletSpeedScale(wave: number): number {
  if (wave <= 10) return 1.0;
  return 1.0 + (wave - 10) * GAME_CONFIG.difficulty.bulletSpeedScalePerWave;
}

// ---------------------------------------------------------------------------
// Update dispatcher
// ---------------------------------------------------------------------------

export function updateEnemy(enemy: Enemy, state: GameState, dt: number): void {
  if (!enemy.active) return;

  const dtScale = dt / 16.667;

  switch (enemy.type) {
    case EnemyType.Drifter:
    case EnemyType.MiniDrifter:
      updateDrifter(enemy, state, dt, dtScale);
      break;
    case EnemyType.Seeker:
      updateSeeker(enemy, state, dt, dtScale);
      break;
    case EnemyType.Orbiter:
      updateOrbiter(enemy, state, dt, dtScale);
      break;
    case EnemyType.Phaser:
      updatePhaser(enemy, state, dt, dtScale);
      break;
    case EnemyType.Titan:
      updateTitan(enemy, state, dt, dtScale);
      break;
  }
}

// ---------------------------------------------------------------------------
// Drifter — wander toward player with random drift
// ---------------------------------------------------------------------------

function updateDrifter(e: Enemy, state: GameState, _dt: number, dtScale: number): void {
  const cfg = GAME_CONFIG.enemies[e.type];
  const player = state.player;

  if (player.alive) {
    // Drift toward player with some random wobble
    const toPlayer = vecNorm(vecSub(player.position, e.position));
    const wobble = vecFromAngle(e.rotation + (Math.random() - 0.5) * 0.5);

    e.velocity.x += (toPlayer.x * 0.4 + wobble.x * 0.6) * 0.05 * dtScale;
    e.velocity.y += (toPlayer.y * 0.4 + wobble.y * 0.6) * 0.05 * dtScale;
  }

  // Clamp speed
  const speed = vecLen(e.velocity);
  if (speed > cfg.speed) {
    e.velocity = vecScale(e.velocity, cfg.speed / speed);
  }

  e.position.x += e.velocity.x * dtScale;
  e.position.y += e.velocity.y * dtScale;
  e.rotation += 0.02 * dtScale; // slow visual spin

  wrapPosition(e.position);
}

// ---------------------------------------------------------------------------
// Seeker — homing missile with turn-rate limit
// ---------------------------------------------------------------------------

function updateSeeker(e: Enemy, state: GameState, dt: number, dtScale: number): void {
  const cfg = GAME_CONFIG.enemies[e.type];
  const player = state.player;

  // Self-destruct timer
  e.lifetime! -= dt;
  if (e.lifetime! <= 0) {
    e.active = false;
    spawnExplosion(state, e.position, 8);
    return;
  }

  if (player.alive) {
    // Aim toward player with slight lead prediction
    const targetPos = {
      x: player.position.x + player.velocity.x * 10,
      y: player.position.y + player.velocity.y * 10,
    };
    const desired = Math.atan2(
      targetPos.y - e.position.y,
      targetPos.x - e.position.x,
    );

    // Max turn rate: 3 degrees/frame
    const maxTurn = (3 * Math.PI) / 180 * dtScale;
    let diff = desired - e.rotation;
    // Normalize to [-PI, PI]
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(diff) < maxTurn) {
      e.rotation = desired;
    } else {
      e.rotation += Math.sign(diff) * maxTurn;
    }
  }

  const dir = vecFromAngle(e.rotation);
  const diffScale = getDifficultyScale(state.wave.number);
  e.velocity.x = dir.x * cfg.speed * diffScale;
  e.velocity.y = dir.y * cfg.speed * diffScale;

  e.position.x += e.velocity.x * dtScale;
  e.position.y += e.velocity.y * dtScale;

  wrapPosition(e.position);
}

// ---------------------------------------------------------------------------
// Orbiter — circular orbit + radial bullet burst
// ---------------------------------------------------------------------------

function updateOrbiter(e: Enemy, state: GameState, dt: number, dtScale: number): void {
  const cfg = GAME_CONFIG.enemies[e.type];
  const diffScale = getDifficultyScale(state.wave.number);

  // Orbital motion
  const orbitalSpeed = (cfg.speed * diffScale) / (e.orbitRadius || 100);
  e.orbitAngle = (e.orbitAngle || 0) + orbitalSpeed * dtScale;

  e.position.x = (e.anchorPoint?.x || 0) + Math.cos(e.orbitAngle!) * (e.orbitRadius || 100);
  e.position.y = (e.anchorPoint?.y || 0) + Math.sin(e.orbitAngle!) * (e.orbitRadius || 100);

  e.rotation = e.orbitAngle! + Math.PI / 2; // face tangent direction

  // Shooting cooldown
  e.shootCooldown = (e.shootCooldown || 0) - dt;
  if (e.shootCooldown! <= 0) {
    e.shootCooldown = 3000;
    // Fire 8 radial bullets
    const bulletSpeed = 3.0 * getBulletSpeedScale(state.wave.number);
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI * 2) / 8;
      const dir = vecFromAngle(angle);
      state.bullets.push({
        id: `eb_${nextBulletId++}`,
        position: { x: e.position.x, y: e.position.y },
        velocity: { x: dir.x * bulletSpeed, y: dir.y * bulletSpeed },
        rotation: angle,
        radius: 4,
        active: true,
        owner: BulletOwner.Enemy,
        lifetime: 3000,
        damage: 1,
      });
    }
  }

  wrapPosition(e.position);
}

// ---------------------------------------------------------------------------
// Phaser — teleport + appear + shoot
// ---------------------------------------------------------------------------

function updatePhaser(e: Enemy, state: GameState, dt: number, _dtScale: number): void {
  e.phaseTimer = (e.phaseTimer || 0) - dt;

  if (e.phaseTimer! <= 0) {
    switch (e.phaseState) {
      case 'visible':
        // Become invisible
        e.phaseState = 'invisible';
        e.phaseTimer = 1000;
        break;

      case 'invisible':
        // Teleport and become visible
        e.phaseState = 'transitioning';
        e.phaseTimer = 200; // brief glitch
        // Teleport to random position
        e.position.x = 60 + Math.random() * (GAME_CONFIG.canvas.width - 120);
        e.position.y = 60 + Math.random() * (GAME_CONFIG.canvas.height - 120);
        break;

      case 'transitioning':
        e.phaseState = 'visible';
        e.phaseTimer = 2000;
        // Fire 3 aimed bullets at player on appear
        if (state.player.alive) {
          const toPlayer = vecNorm(vecSub(state.player.position, e.position));
          const bulletSpeed = 4.0 * getBulletSpeedScale(state.wave.number);
          const baseAngle = Math.atan2(toPlayer.y, toPlayer.x);

          for (let i = -1; i <= 1; i++) {
            const angle = baseAngle + i * 0.15; // slight spread
            const dir = vecFromAngle(angle);
            state.bullets.push({
              id: `eb_${nextBulletId++}`,
              position: { x: e.position.x, y: e.position.y },
              velocity: { x: dir.x * bulletSpeed, y: dir.y * bulletSpeed },
              rotation: angle,
              radius: 4,
              active: true,
              owner: BulletOwner.Enemy,
              lifetime: 3000,
              damage: 1,
            });
          }
        }
        break;
    }
  }
}

// ---------------------------------------------------------------------------
// Titan — multi-phase boss
// ---------------------------------------------------------------------------

function updateTitan(e: Enemy, state: GameState, dt: number, dtScale: number): void {
  const cfg = GAME_CONFIG.enemies[EnemyType.Titan];
  const wave = state.wave.number;

  // Determine phase from HP percentage
  const hpPct = e.hp / e.maxHp;
  const prevPhase = e.phase;
  if (hpPct > 0.6) e.phase = 1;
  else if (hpPct > 0.3) e.phase = 2;
  else e.phase = 3;

  // Phase transition shake
  if (prevPhase !== e.phase) {
    state.screenShake = {
      magnitude: GAME_CONFIG.screenShake.titanPhaseChange.magnitude,
      duration: GAME_CONFIG.screenShake.titanPhaseChange.duration,
      maxDuration: GAME_CONFIG.screenShake.titanPhaseChange.duration,
    };
  }

  // Slow movement toward player
  if (state.player.alive) {
    const toPlayer = vecNorm(vecSub(state.player.position, e.position));
    const speed = e.phase! >= 2 ? 1.0 : cfg.speed;
    e.velocity.x = toPlayer.x * speed;
    e.velocity.y = toPlayer.y * speed;
  }

  e.position.x += e.velocity.x * dtScale;
  e.position.y += e.velocity.y * dtScale;
  clampPosition(e.position, e.radius); // Titan can't go off screen

  // --- Attack patterns per phase ---
  const bulletSpeed = getBulletSpeedScale(wave);

  // Spiral bullets (phase 1 & 3)
  if (e.phase === 1 || e.phase === 3) {
    e.spiralAngle = (e.spiralAngle || 0) + 0.08 * dtScale;
    // Fire spiral bullets every few frames
    if (Math.floor(e.spiralAngle! * 10) % 3 === 0) {
      for (let arm = 0; arm < 2; arm++) {
        const angle = e.spiralAngle! + arm * Math.PI;
        const dir = vecFromAngle(angle);
        state.bullets.push({
          id: `eb_${nextBulletId++}`,
          position: { x: e.position.x, y: e.position.y },
          velocity: { x: dir.x * 2.5 * bulletSpeed, y: dir.y * 2.5 * bulletSpeed },
          rotation: angle,
          radius: 5,
          active: true,
          owner: BulletOwner.Enemy,
          lifetime: 4000,
          damage: 1,
        });
      }
    }
  }

  // Aimed burst fire (phase 2 & 3)
  if (e.phase === 2 || e.phase === 3) {
    e.burstCooldown = (e.burstCooldown || 0) - dt;
    if (e.burstCooldown! <= 0 && state.player.alive) {
      e.burstCooldown = 2000;
      const toPlayer = vecNorm(vecSub(state.player.position, e.position));
      const baseAngle = Math.atan2(toPlayer.y, toPlayer.x);

      for (let i = -2; i <= 2; i++) {
        const angle = baseAngle + i * 0.12;
        const dir = vecFromAngle(angle);
        state.bullets.push({
          id: `eb_${nextBulletId++}`,
          position: { x: e.position.x, y: e.position.y },
          velocity: { x: dir.x * 3.5 * bulletSpeed, y: dir.y * 3.5 * bulletSpeed },
          rotation: angle,
          radius: 5,
          active: true,
          owner: BulletOwner.Enemy,
          lifetime: 3000,
          damage: 1,
        });
      }
    }
  }

  // Minion spawning
  e.spawnCooldown = (e.spawnCooldown || 0) - dt;
  if (e.spawnCooldown! <= 0) {
    switch (e.phase) {
      case 1:
        e.spawnCooldown = 5000;
        // Spawn 2 Drifters
        for (let i = 0; i < 2; i++) {
          const offset = vecFromAngle(Math.random() * Math.PI * 2);
          const spawnPos = vecAdd(e.position, vecScale(offset, e.radius + 40));
          state.enemies.push(createEnemy(EnemyType.Drifter, spawnPos, wave));
        }
        break;

      case 2:
        e.spawnCooldown = 8000;
        // Spawn 5 Seekers
        for (let i = 0; i < 5; i++) {
          const offset = vecFromAngle((i / 5) * Math.PI * 2);
          const spawnPos = vecAdd(e.position, vecScale(offset, e.radius + 30));
          state.enemies.push(createEnemy(EnemyType.Seeker, spawnPos, wave));
        }
        break;

      case 3:
        e.spawnCooldown = 6000;
        // Spawn 1 Phaser
        const phaserPos = {
          x: 60 + Math.random() * (GAME_CONFIG.canvas.width - 120),
          y: 60 + Math.random() * (GAME_CONFIG.canvas.height - 120),
        };
        state.enemies.push(createEnemy(EnemyType.Phaser, phaserPos, wave));
        break;
    }
  }
}

// ---------------------------------------------------------------------------
// Death / split
// ---------------------------------------------------------------------------

export function onEnemyDeath(enemy: Enemy, state: GameState): void {
  spawnExplosion(state, enemy.position);

  // Drifter splits into 2 Mini-Drifters
  if (enemy.type === EnemyType.Drifter && !enemy.isMini) {
    for (let i = 0; i < 2; i++) {
      const offset = vecFromAngle(Math.random() * Math.PI * 2);
      const pos = vecAdd(enemy.position, vecScale(offset, 15));
      const mini = createEnemy(EnemyType.MiniDrifter, pos, state.wave.number);
      state.enemies.push(mini);
    }
  }

  // Score
  const points = Math.floor(enemy.scoreValue * state.player.multiplier);
  state.score += points;
  state.player.score += points;

  // Multiplier increment
  state.player.multiplier = Math.min(
    GAME_CONFIG.scoring.multiplierMax,
    state.player.multiplier + GAME_CONFIG.scoring.multiplierIncrement,
  );
}

/** Check if a phaser is currently damageable. */
export function isPhaserDamageable(enemy: Enemy): boolean {
  if (enemy.type !== EnemyType.Phaser) return true;
  return enemy.phaseState === 'visible' || enemy.phaseState === 'transitioning';
}
