// ============================================================================
// VOIDRUN — Main Game Engine
// Fixed-timestep 60fps loop, state machine, collision, entity management.
// ============================================================================

import type {
  GameState,
  Bullet,
  Particle,
  PowerUp,
  Enemy,
  ScreenShake,
  InputState,
  Vector2D,
} from '../../shared/types';
import {
  GamePhase,
  BulletOwner,
  PowerUpType,
  EnemyType,
  ParticleType,
} from '../../shared/types';
import { GAME_CONFIG } from '../../shared/config';
import { initInput, pollInput, consumeKey } from './input';
import { createPlayer, updatePlayer, playerHit, applyPowerUp, spawnExplosion } from './player';
import { updateEnemy, onEnemyDeath, isPhaserDamageable } from './enemies';
import { createWave, updateSpawner, isWaveComplete, advanceWave } from './spawner';
import {
  SpatialGrid,
  circlesOverlap,
  collisionResponse,
  applyKnockback,
  wrapPosition,
  vecDist,
} from './physics';

const CFG = GAME_CONFIG;

// ---------------------------------------------------------------------------
// Engine class
// ---------------------------------------------------------------------------

export class GameEngine {
  state: GameState;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private grid: SpatialGrid;
  private lastTime: number = 0;
  private accumulator: number = 0;
  private running: boolean = false;
  private frameId: number = 0;

  // Transition timers
  private waveIntroTimer: number = 0;
  private waveBreatherTimer: number = 0;
  private gameOverTimer: number = 0;

  // Fixed timestep
  private readonly FIXED_DT: number = 1000 / CFG.canvas.targetFps; // ~16.667ms

  // Callback for renderer
  onRender: ((state: GameState) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.grid = new SpatialGrid();
    this.state = this.createInitialState();

    canvas.width = CFG.canvas.width;
    canvas.height = CFG.canvas.height;

    initInput(canvas);
  }

  // ---------------------------------------------------------------------------
  // State factory
  // ---------------------------------------------------------------------------

  private createInitialState(): GameState {
    return {
      phase: GamePhase.Menu,
      player: createPlayer(),
      enemies: [],
      bullets: [],
      particles: [],
      powerUps: [],
      wave: createWave(1),
      score: 0,
      highScore: this.loadHighScore(),
      screenShake: { magnitude: 0, duration: 0, maxDuration: 0 },
      timeScale: 1.0,
      elapsed: 0,
      deltaTime: 0,
    };
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.loop(this.lastTime);
  }

  stop(): void {
    this.running = false;
    if (this.frameId) cancelAnimationFrame(this.frameId);
  }

  startGame(): void {
    this.state = this.createInitialState();
    this.state.phase = GamePhase.WaveIntro;
    this.waveIntroTimer = CFG.wave.waveIntroDurationMs;
  }

  getState(): GameState {
    return this.state;
  }

  // ---------------------------------------------------------------------------
  // Main loop — fixed timestep with interpolation
  // ---------------------------------------------------------------------------

  private loop = (now: number): void => {
    if (!this.running) return;

    const elapsed = now - this.lastTime;
    this.lastTime = now;
    this.accumulator += Math.min(elapsed, 100); // cap to avoid spiral of death

    while (this.accumulator >= this.FIXED_DT) {
      this.fixedUpdate(this.FIXED_DT);
      this.accumulator -= this.FIXED_DT;
    }

    // Render
    if (this.onRender) {
      this.onRender(this.state);
    }

    this.frameId = requestAnimationFrame(this.loop);
  };

  // ---------------------------------------------------------------------------
  // Fixed update — one simulation step
  // ---------------------------------------------------------------------------

  private fixedUpdate(dt: number): void {
    const input = pollInput();
    const state = this.state;

    // Apply time scale (for TimeSlow power-up). Player input is unaffected.
    const scaledDt = dt * state.timeScale;
    state.deltaTime = scaledDt;
    state.elapsed += scaledDt;

    // Always update particles and screen shake regardless of phase
    this.updateParticles(scaledDt);
    this.updateScreenShake(scaledDt);

    switch (state.phase) {
      case GamePhase.Menu:
        this.updateMenu(input);
        break;

      case GamePhase.WaveIntro:
        this.updateWaveIntro(dt, input);
        break;

      case GamePhase.Playing:
        this.updatePlaying(dt, scaledDt, input);
        break;

      case GamePhase.WaveComplete:
        this.updateWaveComplete(dt);
        break;

      case GamePhase.BossIntro:
        this.updateBossIntro(dt);
        break;

      case GamePhase.Paused:
        this.updatePaused(input);
        break;

      case GamePhase.GameOver:
        this.updateGameOver(input);
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Phase: Menu
  // ---------------------------------------------------------------------------

  private updateMenu(input: InputState): void {
    if (input.shoot || consumeKey('Enter') || consumeKey('Space')) {
      this.startGame();
    }
  }

  // ---------------------------------------------------------------------------
  // Phase: Wave Intro ("WAVE X" display)
  // ---------------------------------------------------------------------------

  private updateWaveIntro(dt: number, input: InputState): void {
    this.waveIntroTimer -= dt;

    // Allow player to move during intro
    updatePlayer(this.state, input, dt);

    if (this.waveIntroTimer <= 0) {
      // Boss waves get a special intro
      if (this.state.wave.isBossWave) {
        this.state.phase = GamePhase.BossIntro;
        this.waveIntroTimer = 1500; // dramatic boss intro
        this.state.screenShake = {
          magnitude: 8,
          duration: 1500,
          maxDuration: 1500,
        };
      } else {
        this.state.phase = GamePhase.Playing;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Phase: Boss Intro (dramatic screen flash)
  // ---------------------------------------------------------------------------

  private updateBossIntro(dt: number): void {
    this.waveIntroTimer -= dt;
    if (this.waveIntroTimer <= 0) {
      this.state.phase = GamePhase.Playing;
    }
  }

  // ---------------------------------------------------------------------------
  // Phase: Playing — the core game
  // ---------------------------------------------------------------------------

  private updatePlaying(dt: number, scaledDt: number, input: InputState): void {
    const state = this.state;

    // Pause check
    if (consumeKey('Escape') || consumeKey('KeyP')) {
      state.phase = GamePhase.Paused;
      return;
    }

    // Update player (unscaled dt — player ignores time slow)
    updatePlayer(state, input, dt);

    // Update enemies (scaled dt)
    for (const enemy of state.enemies) {
      if (enemy.active) {
        updateEnemy(enemy, state, scaledDt);
      }
    }

    // Update bullets
    this.updateBullets(scaledDt);

    // Update power-ups
    this.updatePowerUps(scaledDt);

    // Spawner
    updateSpawner(state, scaledDt);

    // Collision detection
    this.handleCollisions();

    // Cleanup dead entities
    this.cleanup();

    // Check if player died
    if (!state.player.alive) {
      state.phase = GamePhase.GameOver;
      this.gameOverTimer = 2000;
      if (state.score > state.highScore) {
        state.highScore = state.score;
        this.saveHighScore(state.score);
      }
      return;
    }

    // Check wave completion
    if (isWaveComplete(state)) {
      state.phase = GamePhase.WaveComplete;
      this.waveBreatherTimer = CFG.wave.waveBreatherMs;
    }
  }

  // ---------------------------------------------------------------------------
  // Phase: Wave Complete (breather pause)
  // ---------------------------------------------------------------------------

  private updateWaveComplete(dt: number): void {
    this.waveBreatherTimer -= dt;
    if (this.waveBreatherTimer <= 0) {
      advanceWave(this.state);
      this.state.phase = GamePhase.WaveIntro;
      this.waveIntroTimer = CFG.wave.waveIntroDurationMs;
    }
  }

  // ---------------------------------------------------------------------------
  // Phase: Paused
  // ---------------------------------------------------------------------------

  private updatePaused(input: InputState): void {
    if (consumeKey('Escape') || consumeKey('KeyP')) {
      this.state.phase = GamePhase.Playing;
    }
  }

  // ---------------------------------------------------------------------------
  // Phase: Game Over
  // ---------------------------------------------------------------------------

  private updateGameOver(input: InputState): void {
    this.gameOverTimer -= this.FIXED_DT;
    // Allow restart after short delay
    if (this.gameOverTimer <= 0 && (input.shoot || consumeKey('Enter') || consumeKey('Space'))) {
      this.startGame();
    }
  }

  // ---------------------------------------------------------------------------
  // Bullet updates
  // ---------------------------------------------------------------------------

  private updateBullets(dt: number): void {
    const dtScale = dt / 16.667;
    const state = this.state;

    for (const b of state.bullets) {
      if (!b.active) continue;

      b.position.x += b.velocity.x * dtScale;
      b.position.y += b.velocity.y * dtScale;
      b.lifetime -= dt;

      if (b.lifetime <= 0) {
        b.active = false;
        continue;
      }

      // Off-screen check (bullets don't wrap, they die)
      const margin = 20;
      if (
        b.position.x < -margin ||
        b.position.x > CFG.canvas.width + margin ||
        b.position.y < -margin ||
        b.position.y > CFG.canvas.height + margin
      ) {
        b.active = false;
        continue;
      }

      // Bullet trail particles
      const trailCfg =
        b.owner === BulletOwner.Player
          ? CFG.particles.bulletTrailPlayer
          : CFG.particles.bulletTrailEnemy;

      for (let i = 0; i < trailCfg.count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = trailCfg.speed[0] + Math.random() * (trailCfg.speed[1] - trailCfg.speed[0]);
        const size = trailCfg.size[0] + Math.random() * (trailCfg.size[1] - trailCfg.size[0]);

        state.particles.push({
          id: `bt_${Math.random().toString(36).slice(2, 8)}`,
          position: { x: b.position.x, y: b.position.y },
          velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
          lifetime: trailCfg.lifetime,
          maxLifetime: trailCfg.lifetime,
          size,
          color: trailCfg.color,
          type: ParticleType.BulletTrail,
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Power-up entity updates (bob, despawn, collect)
  // ---------------------------------------------------------------------------

  private updatePowerUps(dt: number): void {
    const state = this.state;

    for (const pu of state.powerUps) {
      if (!pu.active) continue;

      pu.lifetime -= dt;
      pu.bobOffset += dt * 0.003; // gentle bob

      if (pu.lifetime <= 0) {
        pu.active = false;
        continue;
      }

      // Auto-collect when player is close
      if (
        state.player.alive &&
        vecDist(pu.position, state.player.position) < CFG.powerUp.collectRadius
      ) {
        applyPowerUp(state, pu.type);
        pu.active = false;

        // Orb glow particles
        const orbCfg = CFG.particles.orbGlow;
        for (let i = 0; i < orbCfg.count * 3; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = orbCfg.speed[0] + Math.random() * (orbCfg.speed[1] - orbCfg.speed[0]);
          const size = orbCfg.size[0] + Math.random() * (orbCfg.size[1] - orbCfg.size[0]);
          state.particles.push({
            id: `og_${Math.random().toString(36).slice(2, 8)}`,
            position: { x: pu.position.x, y: pu.position.y },
            velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
            lifetime: orbCfg.lifetime,
            maxLifetime: orbCfg.lifetime,
            size,
            color: orbCfg.color,
            type: ParticleType.OrbGlow,
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Collision detection using spatial grid
  // ---------------------------------------------------------------------------

  private handleCollisions(): void {
    const state = this.state;
    this.grid.clear();

    // Insert all active entities into the grid
    if (state.player.alive) this.grid.insert(state.player);
    for (const e of state.enemies) if (e.active) this.grid.insert(e);
    for (const b of state.bullets) if (b.active) this.grid.insert(b);

    // Player bullets → enemies
    for (const b of state.bullets) {
      if (!b.active || b.owner !== BulletOwner.Player) continue;

      const candidates = this.grid.query(b);
      for (const cand of candidates) {
        // Check if candidate is an enemy
        const enemy = state.enemies.find((e) => e.id === cand.id && e.active);
        if (!enemy) continue;

        if (circlesOverlap(b, enemy) && isPhaserDamageable(enemy)) {
          b.active = false;
          enemy.hp -= b.damage;
          applyKnockback(enemy, b.position, 2);

          if (enemy.hp <= 0) {
            enemy.active = false;
            onEnemyDeath(enemy, state);
            this.tryDropPowerUp(enemy.position);
          }
          break;
        }
      }
    }

    // Enemy bullets → player
    if (state.player.alive) {
      for (const b of state.bullets) {
        if (!b.active || b.owner !== BulletOwner.Enemy) continue;

        if (circlesOverlap(b, state.player)) {
          b.active = false;
          playerHit(state);
          break;
        }
      }
    }

    // Enemies → player (contact damage)
    if (state.player.alive && !state.player.isDashing) {
      for (const enemy of state.enemies) {
        if (!enemy.active) continue;
        // Phasers can't collide while invisible
        if (enemy.type === EnemyType.Phaser && enemy.phaseState === 'invisible') continue;

        if (circlesOverlap(enemy, state.player)) {
          playerHit(state);
          break;
        }
      }
    }

    // Drifter-Drifter bounce (collision response)
    for (let i = 0; i < state.enemies.length; i++) {
      const a = state.enemies[i];
      if (
        !a.active ||
        (a.type !== EnemyType.Drifter && a.type !== EnemyType.MiniDrifter)
      )
        continue;

      const candidates = this.grid.query(a);
      for (const cand of candidates) {
        const b = state.enemies.find(
          (e) =>
            e.id === cand.id &&
            e.active &&
            (e.type === EnemyType.Drifter || e.type === EnemyType.MiniDrifter),
        );
        if (!b || a.id >= b.id) continue; // avoid double-checking

        if (circlesOverlap(a, b)) {
          const push = collisionResponse(a, b);
          a.position.x += push.x;
          a.position.y += push.y;
          b.position.x -= push.x;
          b.position.y -= push.y;
          // Swap velocity components along collision normal
          const tx = a.velocity.x;
          const ty = a.velocity.y;
          a.velocity.x = b.velocity.x;
          a.velocity.y = b.velocity.y;
          b.velocity.x = tx;
          b.velocity.y = ty;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Power-up drops
  // ---------------------------------------------------------------------------

  private tryDropPowerUp(position: Vector2D): void {
    const wave = this.state.wave.number;
    let chance = CFG.powerUp.dropChance;
    if (wave > 10) {
      chance = Math.max(
        GAME_CONFIG.difficulty.minDropChance,
        chance - (wave - 10) * GAME_CONFIG.difficulty.dropChanceReduction,
      );
    }

    if (Math.random() > chance) return;

    const types = [
      PowerUpType.RapidFire,
      PowerUpType.TripleShot,
      PowerUpType.ShieldRecharge,
      PowerUpType.TimeSlow,
      PowerUpType.Nuke,
    ];
    const type = types[Math.floor(Math.random() * types.length)];

    const pu: PowerUp = {
      id: `pu_${Math.random().toString(36).slice(2, 8)}`,
      position: { ...position },
      velocity: { x: 0, y: 0 },
      rotation: 0,
      radius: 12,
      active: true,
      type,
      lifetime: CFG.powerUp.despawnTime,
      bobOffset: 0,
    };

    this.state.powerUps.push(pu);
  }

  // ---------------------------------------------------------------------------
  // Particles
  // ---------------------------------------------------------------------------

  private updateParticles(dt: number): void {
    const dtScale = dt / 16.667;

    for (const p of this.state.particles) {
      p.lifetime -= dt;
      p.position.x += p.velocity.x * dtScale;
      p.position.y += p.velocity.y * dtScale;
      // Shrink
      if (p.type !== ParticleType.DashAfterimage) {
        p.size *= 0.98;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Screen shake
  // ---------------------------------------------------------------------------

  private updateScreenShake(dt: number): void {
    const shake = this.state.screenShake;
    if (shake.duration > 0) {
      shake.duration -= dt;
      if (shake.duration <= 0) {
        shake.magnitude = 0;
        shake.duration = 0;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Cleanup — remove inactive entities
  // ---------------------------------------------------------------------------

  private cleanup(): void {
    const s = this.state;
    s.enemies = s.enemies.filter((e) => e.active);
    s.bullets = s.bullets.filter((b) => b.active);
    s.powerUps = s.powerUps.filter((p) => p.active);
    s.particles = s.particles.filter((p) => p.lifetime > 0);
  }

  // ---------------------------------------------------------------------------
  // High score persistence
  // ---------------------------------------------------------------------------

  private loadHighScore(): number {
    try {
      return parseInt(localStorage.getItem('voidrun_highscore') || '0', 10);
    } catch {
      return 0;
    }
  }

  private saveHighScore(score: number): void {
    try {
      localStorage.setItem('voidrun_highscore', String(score));
    } catch {
      // ignore storage errors
    }
  }
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export { createPlayer, updatePlayer, playerHit, applyPowerUp, spawnExplosion } from './player';
export { createEnemy, updateEnemy, onEnemyDeath, isPhaserDamageable } from './enemies';
export { createWave, updateSpawner, isWaveComplete, advanceWave } from './spawner';
export { initInput, pollInput, consumeKey } from './input';
export {
  SpatialGrid,
  circlesOverlap,
  collisionResponse,
  applyKnockback,
  wrapPosition,
  clampPosition,
  vecFromAngle,
  vecAdd,
  vecSub,
  vecScale,
  vecNorm,
  vecLen,
  vecDist,
  vecDot,
  vec,
} from './physics';
