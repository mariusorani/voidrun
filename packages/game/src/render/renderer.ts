// ============================================================================
// VOIDRUN — Canvas Rendering System
// Layered rendering pipeline: background → entities → particles → HUD → CRT
// ============================================================================

import type {
  GameState,
  Player,
  Enemy,
  Bullet,
  PowerUp,
  Vector2D,
} from "../../../shared/types";
import {
  EnemyType,
  BulletOwner,
  GamePhase,
  PowerUpType,
} from "../../../shared/types";
import { GAME_CONFIG } from "../../../shared/config";
import { COLORS, CRT, FONTS, ANIMATION } from "../../../shared/design-tokens";
import { ParticleManager } from "./particles";
import {
  renderStarField,
  renderGrid,
  renderCRTOverlay,
  renderChromaticAberration,
  renderDamageFlash,
  renderTimeSlowTint,
  renderNukeFlash,
  renderWaveAnnouncement,
  renderBossWarning,
  renderGameOverEffect,
  getMultiplierColor,
  getMultiplierGlow,
  type WaveAnnouncement,
  type BossWarning,
  type GameOverEffect,
  createWaveAnnouncement,
  createBossWarning,
  createGameOverEffect,
} from "./effects";
import { renderHUD, resetHudAnimation } from "./hud";

// ---------------------------------------------------------------------------
// Renderer state
// ---------------------------------------------------------------------------

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  readonly particles: ParticleManager;

  // Effect state
  private waveAnnouncement: WaveAnnouncement | null = null;
  private bossWarning: BossWarning | null = null;
  private gameOverEffect: GameOverEffect | null = null;
  private damageFlashIntensity = 0;
  private nukeFlashIntensity = 0;
  private lastWave = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Failed to get 2D context");
    this.ctx = ctx;
    this.particles = new ParticleManager();
  }

  // -----------------------------------------------------------------------
  // Public effect triggers
  // -----------------------------------------------------------------------

  triggerDamageFlash(): void {
    this.damageFlashIntensity = 1;
  }

  triggerNukeFlash(): void {
    this.nukeFlashIntensity = 1;
  }

  triggerWaveAnnouncement(waveNumber: number, elapsed: number): void {
    this.waveAnnouncement = createWaveAnnouncement(waveNumber, elapsed);
  }

  triggerBossWarning(elapsed: number): void {
    this.bossWarning = createBossWarning(elapsed);
  }

  triggerGameOver(elapsed: number, score: number, wave: number, isHighScore: boolean): void {
    this.gameOverEffect = createGameOverEffect(elapsed, score, wave, isHighScore);
  }

  resetForNewGame(): void {
    this.waveAnnouncement = null;
    this.bossWarning = null;
    this.gameOverEffect = null;
    this.damageFlashIntensity = 0;
    this.nukeFlashIntensity = 0;
    this.lastWave = 0;
    resetHudAnimation();
  }

  // -----------------------------------------------------------------------
  // Main render — called every frame
  // -----------------------------------------------------------------------

  render(state: GameState): void {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    const dt = state.deltaTime;

    // Auto-trigger wave announcement
    if (state.wave.number !== this.lastWave && state.wave.number > 0) {
      this.lastWave = state.wave.number;
      if (state.phase === GamePhase.WaveIntro) {
        this.triggerWaveAnnouncement(state.wave.number, state.elapsed);
        if (state.wave.isBossWave) {
          this.triggerBossWarning(state.elapsed);
        }
      }
    }

    // Decay flash effects
    this.damageFlashIntensity = Math.max(0, this.damageFlashIntensity - dt * 0.005);
    this.nukeFlashIntensity = Math.max(0, this.nukeFlashIntensity - dt * 0.004);

    // Update particles
    this.particles.update(dt);

    // --- Screen shake transform ---
    ctx.save();
    if (state.screenShake.duration > 0) {
      const decay = state.screenShake.duration / state.screenShake.maxDuration;
      const mag = state.screenShake.magnitude * decay;
      const ox = (Math.random() - 0.5) * 2 * mag;
      const oy = (Math.random() - 0.5) * 2 * mag;
      ctx.translate(ox, oy);
    }

    // --- Layer 0: Background ---
    // Slight trail effect (motion blur / ghosting)
    ctx.fillStyle = COLORS.background;
    ctx.globalAlpha = 0.15;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;

    renderStarField(ctx, w, h, state.elapsed);
    renderGrid(ctx, w, h, state.elapsed);

    // --- Layer 1: Power-ups ---
    this.renderPowerUps(ctx, state.powerUps, state.elapsed);

    // --- Layer 2: Enemies ---
    this.renderEnemies(ctx, state.enemies, state.elapsed);

    // --- Layer 3: Player ---
    if (state.player.alive) {
      this.renderPlayer(ctx, state.player, state.elapsed);
    }

    // --- Layer 4: Bullets ---
    this.renderBullets(ctx, state.bullets);

    // --- Layer 5: Particles (front) ---
    this.particles.render(ctx);

    // --- Restore screen shake ---
    ctx.restore();

    // --- Layer 6: HUD ---
    if (state.phase === GamePhase.Playing || state.phase === GamePhase.BossIntro) {
      renderHUD(ctx, state);
    }

    // --- Layer 7: Effects overlay ---
    // Time slow tint
    renderTimeSlowTint(ctx, w, h, state.timeScale < 1);

    // Damage & nuke flash
    renderDamageFlash(ctx, w, h, this.damageFlashIntensity);
    renderNukeFlash(ctx, w, h, this.nukeFlashIntensity);

    // Wave announcement
    if (this.waveAnnouncement?.active) {
      renderWaveAnnouncement(ctx, w, h, this.waveAnnouncement, state.elapsed);
    }

    // Boss warning
    if (this.bossWarning?.active) {
      renderBossWarning(ctx, w, h, this.bossWarning, state.elapsed);
    }

    // Game over
    if (this.gameOverEffect?.active) {
      renderGameOverEffect(ctx, w, h, this.gameOverEffect, state.elapsed);
    }

    // --- Layer 8: CRT post-processing ---
    renderCRTOverlay(ctx, w, h, state.elapsed);
    renderChromaticAberration(ctx, canvas);
  }

  // -----------------------------------------------------------------------
  // Player ship
  // -----------------------------------------------------------------------

  private renderPlayer(ctx: CanvasRenderingContext2D, player: Player, elapsed: number): void {
    const { position: pos, rotation: rot, radius: r } = player;

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(rot);

    // Neon glow
    ctx.shadowColor = CRT.glow.playerGlow.color;
    ctx.shadowBlur = CRT.glow.playerGlow.blur;

    // Ship body — geometric triangle/arrow
    ctx.fillStyle = COLORS.player;
    ctx.strokeStyle = COLORS.player;
    ctx.lineWidth = 2;

    ctx.beginPath();
    // Nose
    ctx.moveTo(r * 1.2, 0);
    // Right wing
    ctx.lineTo(-r * 0.8, -r * 0.7);
    // Inner notch
    ctx.lineTo(-r * 0.3, 0);
    // Left wing
    ctx.lineTo(-r * 0.8, r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Thrust flame animation (flickers when thrusting — we always show a subtle idle flame)
    const flameLen = 4 + Math.sin(elapsed * 0.03) * 3;
    const flameW = r * 0.3;
    ctx.fillStyle = COLORS.particleThrust;
    ctx.shadowColor = COLORS.particleThrust;
    ctx.shadowBlur = 10;
    ctx.globalAlpha = 0.6 + Math.sin(elapsed * 0.05) * 0.3;

    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -flameW);
    ctx.lineTo(-r * 0.3 - flameLen - Math.random() * 4, 0);
    ctx.lineTo(-r * 0.3, flameW);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 1;

    // Shield visual (pulsing ring)
    if (player.shieldActive) {
      const pulseR = r * 1.8 + Math.sin(elapsed * 0.02) * 3;
      ctx.strokeStyle = COLORS.shieldChargeFull;
      ctx.shadowColor = COLORS.shieldChargeFull;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.7 + Math.sin(elapsed * 0.015) * 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Dash visual (brighter glow)
    if (player.isDashing) {
      ctx.strokeStyle = COLORS.player;
      ctx.shadowColor = COLORS.player;
      ctx.shadowBlur = 25;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  // -----------------------------------------------------------------------
  // Enemies
  // -----------------------------------------------------------------------

  private renderEnemies(ctx: CanvasRenderingContext2D, enemies: Enemy[], elapsed: number): void {
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      this.renderEnemy(ctx, enemy, elapsed);
    }
  }

  private renderEnemy(ctx: CanvasRenderingContext2D, enemy: Enemy, elapsed: number): void {
    const { position: pos, radius: r, type } = enemy;

    ctx.save();
    ctx.translate(pos.x, pos.y);

    switch (type) {
      case EnemyType.Drifter:
      case EnemyType.MiniDrifter:
        this.renderDrifter(ctx, r, elapsed, type === EnemyType.MiniDrifter);
        break;
      case EnemyType.Seeker:
        this.renderSeeker(ctx, r, enemy.rotation, elapsed);
        break;
      case EnemyType.Orbiter:
        this.renderOrbiter(ctx, r, elapsed);
        break;
      case EnemyType.Phaser:
        this.renderPhaser(ctx, r, elapsed, enemy.phaseState);
        break;
      case EnemyType.Titan:
        this.renderTitan(ctx, r, elapsed, enemy);
        break;
    }

    ctx.restore();
  }

  /** Drifter: hexagon, magenta glow */
  private renderDrifter(
    ctx: CanvasRenderingContext2D,
    r: number,
    elapsed: number,
    isMini: boolean,
  ): void {
    const color = COLORS.enemyDrifter;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = CRT.glow.enemyGlow.blur;

    const sides = 6;
    const rotOffset = elapsed * 0.001; // slow rotation
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = rotOffset + (Math.PI * 2 * i) / sides;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner detail
    if (!isMini) {
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const angle = -rotOffset + (Math.PI * 2 * i) / sides;
        const x = Math.cos(angle) * r * 0.5;
        const y = Math.sin(angle) * r * 0.5;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /** Seeker: small diamond, bright magenta, faint trail */
  private renderSeeker(
    ctx: CanvasRenderingContext2D,
    r: number,
    rotation: number,
    elapsed: number,
  ): void {
    const color = COLORS.enemySeeker;
    ctx.rotate(rotation);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.shadowColor = color;
    ctx.shadowBlur = CRT.glow.enemyGlow.blur + 4;

    // Diamond
    ctx.beginPath();
    ctx.moveTo(r * 1.3, 0);
    ctx.lineTo(0, -r * 0.7);
    ctx.lineTo(-r * 0.8, 0);
    ctx.lineTo(0, r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Faint trail (small glow behind)
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(-r, 0, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** Orbiter: pentagon with ring, pulsating glow */
  private renderOrbiter(ctx: CanvasRenderingContext2D, r: number, elapsed: number): void {
    const color = COLORS.enemyOrbiter;
    const pulse = 1 + 0.15 * Math.sin(elapsed * 0.005);

    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = CRT.glow.enemyGlow.blur * pulse;

    // Pentagon
    const sides = 5;
    const rotOffset = elapsed * 0.002;
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = rotOffset + (Math.PI * 2 * i) / sides - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Orbit ring
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Phaser: triangle that fades in/out with alpha */
  private renderPhaser(
    ctx: CanvasRenderingContext2D,
    r: number,
    elapsed: number,
    phaseState?: "visible" | "invisible" | "transitioning",
  ): void {
    const color = COLORS.enemyPhaser;
    let alpha = 1;

    if (phaseState === "invisible") {
      alpha = 0.08; // barely visible shimmer
    } else if (phaseState === "transitioning") {
      // Glitch/flicker effect
      alpha = Math.random() > 0.5 ? 0.7 : 0.15;
    }

    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = phaseState === "visible" ? CRT.glow.enemyGlow.blur : 2;

    const rot = elapsed * 0.003;
    ctx.rotate(rot);

    // Triangle
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.87, r * 0.5);
    ctx.lineTo(-r * 0.87, r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Static noise overlay for phaser
    if (phaseState === "transitioning" || phaseState === "invisible") {
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < 6; i++) {
        const nx = (Math.random() - 0.5) * r * 2;
        const ny = (Math.random() - 0.5) * r * 2;
        ctx.globalAlpha = Math.random() * 0.3;
        ctx.fillRect(nx, ny, 2, 1);
      }
    }

    ctx.globalAlpha = 1;
  }

  /** Titan: large octagon with rotating inner geometry, multi-color shifting glow */
  private renderTitan(
    ctx: CanvasRenderingContext2D,
    r: number,
    elapsed: number,
    enemy: Enemy,
  ): void {
    const coreColor = COLORS.enemyTitanCore;
    const glowColor = COLORS.enemyTitanGlow;

    // Color shift based on HP phase
    const hpRatio = enemy.hp / enemy.maxHp;
    let currentGlow: string = glowColor;
    if (hpRatio < 0.3) {
      // Phase 3: flash red intensely
      const flash = Math.sin(elapsed * 0.015) > 0;
      currentGlow = flash ? "#ff0000" : glowColor;
    }

    ctx.shadowColor = currentGlow;
    ctx.shadowBlur = CRT.glow.titanGlow.blur;

    // Outer octagon
    const sides = 8;
    const rotOuter = elapsed * 0.0008;
    ctx.fillStyle = coreColor;
    ctx.strokeStyle = currentGlow;
    ctx.lineWidth = 2;

    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = rotOuter + (Math.PI * 2 * i) / sides;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner rotating geometry — counter-rotating smaller octagon
    const rotInner = -elapsed * 0.002;
    ctx.strokeStyle = currentGlow;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.6;

    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = rotInner + (Math.PI * 2 * i) / sides;
      const x = Math.cos(angle) * r * 0.55;
      const y = Math.sin(angle) * r * 0.55;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    // Inner cross / star pattern
    ctx.globalAlpha = 0.35;
    const crossRot = elapsed * 0.003;
    for (let i = 0; i < 4; i++) {
      const angle = crossRot + (Math.PI * i) / 4;
      ctx.beginPath();
      ctx.moveTo(
        Math.cos(angle) * r * 0.3,
        Math.sin(angle) * r * 0.3,
      );
      ctx.lineTo(
        Math.cos(angle + Math.PI) * r * 0.3,
        Math.sin(angle + Math.PI) * r * 0.3,
      );
      ctx.stroke();
    }

    // Core glow center circle
    ctx.globalAlpha = 0.4 + 0.2 * Math.sin(elapsed * 0.006);
    ctx.fillStyle = currentGlow;
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  // -----------------------------------------------------------------------
  // Bullets
  // -----------------------------------------------------------------------

  private renderBullets(ctx: CanvasRenderingContext2D, bullets: Bullet[]): void {
    for (const bullet of bullets) {
      if (!bullet.active) continue;

      const isPlayer = bullet.owner === BulletOwner.Player;
      const color = isPlayer ? COLORS.particleBulletPlayer : COLORS.particleBulletEnemy;
      const glowCfg = CRT.glow.bulletGlow;

      ctx.fillStyle = isPlayer ? COLORS.bullets : COLORS.enemies;
      ctx.shadowColor = color;
      ctx.shadowBlur = glowCfg.blur;

      // Bullet circle
      ctx.beginPath();
      ctx.arc(bullet.position.x, bullet.position.y, bullet.radius, 0, Math.PI * 2);
      ctx.fill();

      // Emit trail particles
      this.particles.bulletTrail(bullet.position.x, bullet.position.y, isPlayer);
    }

    ctx.shadowBlur = 0;
  }

  // -----------------------------------------------------------------------
  // Power-ups
  // -----------------------------------------------------------------------

  private renderPowerUps(ctx: CanvasRenderingContext2D, powerUps: PowerUp[], elapsed: number): void {
    for (const pu of powerUps) {
      if (!pu.active) continue;
      this.renderPowerUp(ctx, pu, elapsed);
    }
  }

  private renderPowerUp(ctx: CanvasRenderingContext2D, pu: PowerUp, elapsed: number): void {
    const { position: pos, radius: r, type, bobOffset } = pu;
    const bobY = Math.sin(elapsed * 0.001 * ANIMATION.powerUpBob.frequency * Math.PI * 2 + bobOffset)
      * ANIMATION.powerUpBob.amplitude;

    ctx.save();
    ctx.translate(pos.x, pos.y + bobY);

    // Rotation
    const rot = elapsed * 0.002;
    ctx.rotate(rot);

    // Glow
    ctx.shadowColor = CRT.glow.powerUpGlow.color;
    ctx.shadowBlur = CRT.glow.powerUpGlow.blur;
    ctx.fillStyle = COLORS.powerUps;
    ctx.strokeStyle = COLORS.powerUps;
    ctx.lineWidth = 1.5;

    // Different shape per type
    switch (type) {
      case PowerUpType.RapidFire:
        // Lightning bolt shape
        ctx.fillStyle = COLORS.powerUpRapidFire;
        ctx.shadowColor = COLORS.powerUpRapidFire;
        ctx.beginPath();
        ctx.moveTo(-r * 0.3, -r);
        ctx.lineTo(r * 0.3, -r * 0.1);
        ctx.lineTo(-r * 0.1, r * 0.1);
        ctx.lineTo(r * 0.3, r);
        ctx.lineTo(-r * 0.3, r * 0.1);
        ctx.lineTo(r * 0.1, -r * 0.1);
        ctx.closePath();
        ctx.fill();
        break;

      case PowerUpType.TripleShot:
        // Triple arrow
        ctx.fillStyle = COLORS.powerUpTripleShot;
        ctx.shadowColor = COLORS.powerUpTripleShot;
        for (let i = -1; i <= 1; i++) {
          const ox = i * r * 0.4;
          ctx.beginPath();
          ctx.moveTo(ox, -r * 0.8);
          ctx.lineTo(ox + r * 0.2, r * 0.3);
          ctx.lineTo(ox - r * 0.2, r * 0.3);
          ctx.closePath();
          ctx.fill();
        }
        break;

      case PowerUpType.ShieldRecharge:
        // Shield + symbol
        ctx.fillStyle = COLORS.powerUpShieldRecharge;
        ctx.shadowColor = COLORS.powerUpShieldRecharge;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
        ctx.stroke();
        // Plus sign
        ctx.fillRect(-r * 0.3, -r * 0.1, r * 0.6, r * 0.2);
        ctx.fillRect(-r * 0.1, -r * 0.3, r * 0.2, r * 0.6);
        break;

      case PowerUpType.TimeSlow:
        // Clock icon
        ctx.fillStyle = COLORS.powerUpTimeSlow;
        ctx.shadowColor = COLORS.powerUpTimeSlow;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
        ctx.stroke();
        // Clock hands
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r * 0.5);
        ctx.moveTo(0, 0);
        ctx.lineTo(r * 0.3, r * 0.1);
        ctx.stroke();
        break;

      case PowerUpType.Nuke:
        // Skull-like circle with X
        ctx.fillStyle = COLORS.powerUpNuke;
        ctx.shadowColor = COLORS.powerUpNuke;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
        // X eyes
        ctx.strokeStyle = COLORS.background;
        ctx.lineWidth = 2;
        const eyeR = r * 0.15;
        // Left eye
        ctx.beginPath();
        ctx.moveTo(-r * 0.25 - eyeR, -r * 0.15 - eyeR);
        ctx.lineTo(-r * 0.25 + eyeR, -r * 0.15 + eyeR);
        ctx.moveTo(-r * 0.25 + eyeR, -r * 0.15 - eyeR);
        ctx.lineTo(-r * 0.25 - eyeR, -r * 0.15 + eyeR);
        ctx.stroke();
        // Right eye
        ctx.beginPath();
        ctx.moveTo(r * 0.25 - eyeR, -r * 0.15 - eyeR);
        ctx.lineTo(r * 0.25 + eyeR, -r * 0.15 + eyeR);
        ctx.moveTo(r * 0.25 + eyeR, -r * 0.15 - eyeR);
        ctx.lineTo(r * 0.25 - eyeR, -r * 0.15 + eyeR);
        ctx.stroke();
        break;

      default:
        // Fallback: circle
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();

    // Ambient glow particles
    this.particles.orbGlow(pos.x, pos.y + bobY, COLORS.powerUps);
  }

  // -----------------------------------------------------------------------
  // First-frame clear (fully opaque to avoid trails on first render)
  // -----------------------------------------------------------------------

  clearFull(): void {
    this.ctx.fillStyle = COLORS.background;
    this.ctx.globalAlpha = 1;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
