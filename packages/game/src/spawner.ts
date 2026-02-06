// ============================================================================
// VOIDRUN — Wave Spawner
// Manages wave progression, enemy spawning, difficulty scaling.
// ============================================================================

import type { Wave, GameState, Vector2D } from '../../shared/types';
import { EnemyType, GamePhase } from '../../shared/types';
import { GAME_CONFIG } from '../../shared/config';
import { createEnemy } from './enemies';
import { vecDist } from './physics';

const CFG = GAME_CONFIG.wave;
const DIFF = GAME_CONFIG.difficulty;

// ---------------------------------------------------------------------------
// Wave factory
// ---------------------------------------------------------------------------

export function createWave(waveNumber: number): Wave {
  const totalEnemies = CFG.baseEnemies + (waveNumber - 1) * CFG.enemiesPerWave;
  const isBossWave = waveNumber % CFG.bossInterval === 0;
  const spawnQueue = buildSpawnQueue(waveNumber, totalEnemies, isBossWave);

  return {
    number: waveNumber,
    totalEnemies: totalEnemies + (isBossWave ? 1 : 0),
    enemiesSpawned: 0,
    enemiesRemaining: totalEnemies + (isBossWave ? 1 : 0),
    isBossWave,
    spawnQueue,
    spawnTimer: 0, // start spawning immediately
  };
}

// ---------------------------------------------------------------------------
// Build a queue of enemy types to spawn
// ---------------------------------------------------------------------------

function buildSpawnQueue(wave: number, count: number, isBoss: boolean): EnemyType[] {
  const available = getAvailableTypes(wave);
  const queue: EnemyType[] = [];

  // Weighted random selection
  const totalWeight = available.reduce(
    (sum, t) => sum + GAME_CONFIG.enemies[t].spawnWeight,
    0,
  );

  for (let i = 0; i < count; i++) {
    let roll = Math.random() * totalWeight;
    for (const t of available) {
      roll -= GAME_CONFIG.enemies[t].spawnWeight;
      if (roll <= 0) {
        queue.push(t);
        break;
      }
    }
    // Fallback in case of rounding
    if (queue.length <= i) queue.push(available[0]);
  }

  // Boss wave: add Titan at the end
  if (isBoss) {
    queue.push(EnemyType.Titan);
  }

  return queue;
}

function getAvailableTypes(wave: number): EnemyType[] {
  const types: EnemyType[] = [EnemyType.Drifter];
  if (wave >= 3) types.push(EnemyType.Seeker);
  if (wave >= 5) types.push(EnemyType.Orbiter);
  if (wave >= 8) types.push(EnemyType.Phaser);
  return types;
}

// ---------------------------------------------------------------------------
// Spawn position — at screen edges, never too close to player
// ---------------------------------------------------------------------------

function pickSpawnPosition(state: GameState): Vector2D {
  const W = GAME_CONFIG.canvas.width;
  const H = GAME_CONFIG.canvas.height;
  const minDist = 200; // minimum distance from player
  const maxAttempts = 20;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Pick a random edge
    const edge = Math.floor(Math.random() * 4);
    let x: number, y: number;

    switch (edge) {
      case 0: // top
        x = Math.random() * W;
        y = -10;
        break;
      case 1: // right
        x = W + 10;
        y = Math.random() * H;
        break;
      case 2: // bottom
        x = Math.random() * W;
        y = H + 10;
        break;
      default: // left
        x = -10;
        y = Math.random() * H;
        break;
    }

    if (vecDist({ x, y }, state.player.position) > minDist) {
      return { x, y };
    }
  }

  // Fallback: just use top-left corner area
  return { x: 0, y: 0 };
}

// ---------------------------------------------------------------------------
// Spawner update — call every frame during PLAYING
// ---------------------------------------------------------------------------

export function updateSpawner(state: GameState, dt: number): void {
  const wave = state.wave;

  // Tick spawn timer
  if (wave.spawnQueue.length > 0) {
    wave.spawnTimer -= dt;

    if (wave.spawnTimer <= 0) {
      const type = wave.spawnQueue.shift()!;
      const pos = pickSpawnPosition(state);

      // Seekers always spawn in swarms of 5
      if (type === EnemyType.Seeker) {
        for (let i = 0; i < 5; i++) {
          const offset = {
            x: pos.x + (Math.random() - 0.5) * 40,
            y: pos.y + (Math.random() - 0.5) * 40,
          };
          state.enemies.push(createEnemy(EnemyType.Seeker, offset, wave.number));
          wave.enemiesSpawned++;
        }
        // Remove extra seekers from queue if they exist
        // (they count as one queue entry but spawn 5)
      } else {
        state.enemies.push(createEnemy(type, pos, wave.number));
        wave.enemiesSpawned++;
      }

      // Stagger timing scales with difficulty
      const stagger = Math.max(
        DIFF.minSpawnStagger,
        CFG.spawnStaggerMs - (wave.number > 10 ? (wave.number - 10) * DIFF.spawnStaggerReduction : 0),
      );
      wave.spawnTimer = stagger;
    }
  }

  // Check wave completion: all spawned and all dead
  const aliveEnemies = state.enemies.filter((e) => e.active).length;
  wave.enemiesRemaining = aliveEnemies + wave.spawnQueue.length;
}

// ---------------------------------------------------------------------------
// Check if wave is complete
// ---------------------------------------------------------------------------

export function isWaveComplete(state: GameState): boolean {
  return (
    state.wave.spawnQueue.length === 0 &&
    state.enemies.filter((e) => e.active).length === 0
  );
}

// ---------------------------------------------------------------------------
// Advance to next wave
// ---------------------------------------------------------------------------

export function advanceWave(state: GameState): void {
  const next = state.wave.number + 1;
  state.wave = createWave(next);
}
