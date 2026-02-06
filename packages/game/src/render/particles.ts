// ============================================================================
// VOIDRUN — Particle System
// Object-pooled particle manager with preset emitters for all game effects.
// ============================================================================

import type { Vector2D, Particle } from "../../../shared/types";
import { ParticleType } from "../../../shared/types";
import { GAME_CONFIG } from "../../../shared/config";
import { COLORS, CRT } from "../../../shared/design-tokens";

// ---------------------------------------------------------------------------
// Pool Particle — internal representation with pool bookkeeping
// ---------------------------------------------------------------------------

interface PoolParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  sizeEnd: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
  rotation: number;
  type: ParticleType;
}

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = parseInt(hex.replace("#", ""), 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

// ---------------------------------------------------------------------------
// Particle Manager
// ---------------------------------------------------------------------------

const POOL_SIZE = 500;

export class ParticleManager {
  private pool: PoolParticle[] = [];
  private activeCount = 0;

  constructor() {
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool.push(this.createDeadParticle());
    }
  }

  private createDeadParticle(): PoolParticle {
    return {
      active: false,
      x: 0, y: 0, vx: 0, vy: 0,
      life: 0, maxLife: 0,
      size: 0, sizeEnd: 0,
      r: 255, g: 255, b: 255, alpha: 1,
      rotation: 0,
      type: "explosion" as ParticleType,
    };
  }

  private acquire(): PoolParticle | null {
    for (let i = 0; i < POOL_SIZE; i++) {
      if (!this.pool[i].active) {
        this.pool[i].active = true;
        this.activeCount++;
        return this.pool[i];
      }
    }
    // Pool exhausted — steal oldest (first active)
    for (let i = 0; i < POOL_SIZE; i++) {
      if (this.pool[i].active) {
        return this.pool[i]; // reuse it
      }
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Update
  // -------------------------------------------------------------------------

  update(dt: number): void {
    const dtSec = dt / 1000;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.activeCount--;
        continue;
      }

      p.x += p.vx * dt * 0.06; // normalize: ~1 unit per 16ms
      p.y += p.vy * dt * 0.06;
    }
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  render(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      const lifeRatio = p.life / p.maxLife; // 1→0
      const alpha = p.alpha * lifeRatio;
      const size = p.sizeEnd + (p.size - p.sizeEnd) * lifeRatio;

      if (alpha < 0.01 || size < 0.1) continue;

      ctx.globalAlpha = alpha;
      ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;

      // Glow
      ctx.shadowColor = `rgb(${p.r},${p.g},${p.b})`;
      ctx.shadowBlur = size * 2;

      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  // -------------------------------------------------------------------------
  // Emitters
  // -------------------------------------------------------------------------

  /** Radial explosion burst (enemy death, generic explosion). */
  explosion(x: number, y: number, color: string, count?: number): void {
    const cfg = GAME_CONFIG.particles.explosion;
    const n = count ?? cfg.count;
    const rgb = hexToRgb(color);
    const fadeRgb = hexToRgb(COLORS.particleExplosion); // amber fade

    for (let i = 0; i < n; i++) {
      const p = this.acquire();
      if (!p) return;

      const angle = Math.random() * Math.PI * 2;
      const speed = randRange(cfg.speed[0], cfg.speed[1]);

      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = cfg.lifetime * randRange(0.6, 1.0);
      p.maxLife = p.life;
      p.size = randRange(cfg.size[0], cfg.size[1]);
      p.sizeEnd = 0.5;
      // Lerp from enemy color toward amber
      const t = Math.random() * 0.5;
      p.r = Math.round(rgb.r + (fadeRgb.r - rgb.r) * t);
      p.g = Math.round(rgb.g + (fadeRgb.g - rgb.g) * t);
      p.b = Math.round(rgb.b + (fadeRgb.b - rgb.b) * t);
      p.alpha = 1;
      p.rotation = 0;
      p.type = "explosion" as ParticleType;
    }
  }

  /** Thrust trail cone behind ship. */
  thrust(x: number, y: number, shipRotation: number): void {
    const cfg = GAME_CONFIG.particles.thrust;
    const rgb = hexToRgb(COLORS.particleThrust);
    const backAngle = shipRotation + Math.PI; // opposite of facing
    const spreadRad = (cfg.spread / 2) * (Math.PI / 180);

    for (let i = 0; i < cfg.count; i++) {
      const p = this.acquire();
      if (!p) return;

      const angle = backAngle + randRange(-spreadRad, spreadRad);
      const speed = randRange(cfg.speed[0], cfg.speed[1]);

      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = cfg.lifetime * randRange(0.5, 1.0);
      p.maxLife = p.life;
      p.size = randRange(cfg.size[0], cfg.size[1]);
      p.sizeEnd = 0.5;
      p.r = rgb.r;
      p.g = rgb.g;
      p.b = rgb.b;
      p.alpha = 0.8;
      p.rotation = 0;
      p.type = "thrust" as ParticleType;
    }
  }

  /** Bullet trail particles. */
  bulletTrail(x: number, y: number, isPlayer: boolean): void {
    const cfg = isPlayer
      ? GAME_CONFIG.particles.bulletTrailPlayer
      : GAME_CONFIG.particles.bulletTrailEnemy;
    const rgb = hexToRgb(isPlayer ? COLORS.particleBulletPlayer : COLORS.particleBulletEnemy);

    for (let i = 0; i < cfg.count; i++) {
      const p = this.acquire();
      if (!p) return;

      const angle = Math.random() * Math.PI * 2;
      const speed = randRange(cfg.speed[0], cfg.speed[1]);

      p.x = x + randRange(-2, 2);
      p.y = y + randRange(-2, 2);
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = cfg.lifetime;
      p.maxLife = cfg.lifetime;
      p.size = randRange(cfg.size[0], cfg.size[1]);
      p.sizeEnd = 0.3;
      p.r = rgb.r;
      p.g = rgb.g;
      p.b = rgb.b;
      p.alpha = 0.7;
      p.rotation = 0;
      p.type = "bullet_trail" as ParticleType;
    }
  }

  /** Hit spark — brief white flash + small radial burst. */
  hitSpark(x: number, y: number): void {
    const white = { r: 255, g: 255, b: 255 };
    // Flash
    for (let i = 0; i < 6; i++) {
      const p = this.acquire();
      if (!p) return;

      const angle = Math.random() * Math.PI * 2;
      const speed = randRange(1, 4);

      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = 120;
      p.maxLife = 120;
      p.size = randRange(1.5, 3);
      p.sizeEnd = 0;
      p.r = white.r;
      p.g = white.g;
      p.b = white.b;
      p.alpha = 1;
      p.rotation = 0;
      p.type = "explosion" as ParticleType;
    }
  }

  /** Power-up collect — spiral particles converging on player. */
  powerUpCollect(targetX: number, targetY: number, sourceX: number, sourceY: number, color: string): void {
    const rgb = hexToRgb(color);
    const count = 12;

    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      if (!p) return;

      const angle = (Math.PI * 2 * i) / count;
      const dist = randRange(30, 60);
      p.x = sourceX + Math.cos(angle) * dist;
      p.y = sourceY + Math.sin(angle) * dist;

      // Velocity toward target
      const dx = targetX - p.x;
      const dy = targetY - p.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const speed = randRange(3, 6);
      p.vx = (dx / len) * speed;
      p.vy = (dy / len) * speed;

      p.life = 400;
      p.maxLife = 400;
      p.size = randRange(2, 4);
      p.sizeEnd = 0.5;
      p.r = rgb.r;
      p.g = rgb.g;
      p.b = rgb.b;
      p.alpha = 0.9;
      p.rotation = 0;
      p.type = "orb_glow" as ParticleType;
    }
  }

  /** Boss death — massive radial explosion. */
  bossDeath(x: number, y: number): void {
    // Multi-wave explosion for dramatic effect
    this.explosion(x, y, COLORS.enemyTitanCore, 40);
    this.explosion(x, y, COLORS.enemyTitanGlow, 40);
    this.explosion(x, y, COLORS.particleExplosion, 30);
    // Extra white flash core
    const white = { r: 255, g: 255, b: 255 };
    for (let i = 0; i < 15; i++) {
      const p = this.acquire();
      if (!p) return;

      const angle = Math.random() * Math.PI * 2;
      const speed = randRange(1, 8);

      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = randRange(300, 600);
      p.maxLife = p.life;
      p.size = randRange(3, 7);
      p.sizeEnd = 0;
      p.r = white.r;
      p.g = white.g;
      p.b = white.b;
      p.alpha = 1;
      p.rotation = 0;
      p.type = "explosion" as ParticleType;
    }
  }

  /** Shield hit — expanding ring of particles from impact point. */
  shieldHit(x: number, y: number, playerX: number, playerY: number): void {
    const rgb = hexToRgb(COLORS.shieldChargeFull);
    const count = 16;

    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      if (!p) return;

      // Ring expands outward from impact
      const angle = (Math.PI * 2 * i) / count;
      const speed = randRange(2, 5);

      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = 250;
      p.maxLife = 250;
      p.size = randRange(2, 4);
      p.sizeEnd = 0.5;
      p.r = rgb.r;
      p.g = rgb.g;
      p.b = rgb.b;
      p.alpha = 0.9;
      p.rotation = 0;
      p.type = "explosion" as ParticleType;
    }
  }

  /** Orb/power-up ambient glow. */
  orbGlow(x: number, y: number, color: string): void {
    const cfg = GAME_CONFIG.particles.orbGlow;
    const rgb = hexToRgb(color);

    for (let i = 0; i < cfg.count; i++) {
      const p = this.acquire();
      if (!p) return;

      const angle = Math.random() * Math.PI * 2;
      const speed = randRange(cfg.speed[0], cfg.speed[1]);

      p.x = x + randRange(-6, 6);
      p.y = y + randRange(-6, 6);
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = cfg.lifetime * randRange(0.5, 1.0);
      p.maxLife = p.life;
      p.size = randRange(cfg.size[0], cfg.size[1]);
      p.sizeEnd = 0;
      p.r = rgb.r;
      p.g = rgb.g;
      p.b = rgb.b;
      p.alpha = 0.5;
      p.rotation = 0;
      p.type = "orb_glow" as ParticleType;
    }
  }

  /** Nuke screen-wide flash particles. */
  nukeFlash(canvasW: number, canvasH: number): void {
    const white = { r: 255, g: 255, b: 255 };
    for (let i = 0; i < 60; i++) {
      const p = this.acquire();
      if (!p) return;

      p.x = randRange(0, canvasW);
      p.y = randRange(0, canvasH);
      p.vx = randRange(-3, 3);
      p.vy = randRange(-3, 3);
      p.life = randRange(200, 500);
      p.maxLife = p.life;
      p.size = randRange(3, 8);
      p.sizeEnd = 0;
      p.r = white.r;
      p.g = white.g;
      p.b = white.b;
      p.alpha = 1;
      p.rotation = 0;
      p.type = "explosion" as ParticleType;
    }
  }

  /** Dash afterimage trail particles. */
  dashAfterimage(x: number, y: number, rotation: number): void {
    const cfg = GAME_CONFIG.particles.dashAfterimage;
    const rgb = hexToRgb(COLORS.player);

    for (let i = 0; i < cfg.count; i++) {
      const p = this.acquire();
      if (!p) return;

      p.x = x + randRange(-4, 4);
      p.y = y + randRange(-4, 4);
      p.vx = 0;
      p.vy = 0;
      p.life = cfg.lifetime;
      p.maxLife = cfg.lifetime;
      p.size = 8;
      p.sizeEnd = 2;
      p.r = rgb.r;
      p.g = rgb.g;
      p.b = rgb.b;
      p.alpha = cfg.startOpacity;
      p.rotation = rotation;
      p.type = "dash_afterimage" as ParticleType;
    }
  }

  get count(): number {
    return this.activeCount;
  }
}
