// ============================================================================
// VOIDRUN — Post-Processing Effects & Atmosphere
// CRT overlay, star field, grid, wave announcements, boss warnings, game over.
// ============================================================================

import type { GameState } from "../../../shared/types";
import { GAME_CONFIG } from "../../../shared/config";
import { COLORS, CRT, ANIMATION, FONTS } from "../../../shared/design-tokens";

// ---------------------------------------------------------------------------
// Star field (parallax background)
// ---------------------------------------------------------------------------

interface Star {
  x: number;
  y: number;
  size: number;
  speed: number; // parallax layer speed multiplier
  brightness: number;
}

let stars: Star[] = [];
let starsInitialized = false;

function initStars(w: number, h: number): void {
  stars = [];
  for (let i = 0; i < 100; i++) {
    const layer = Math.random();
    stars.push({
      x: Math.random() * w,
      y: Math.random() * h,
      size: 0.5 + layer * 1.5,
      speed: 0.1 + layer * 0.4,
      brightness: 0.2 + layer * 0.6,
    });
  }
  starsInitialized = true;
}

export function renderStarField(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number,
): void {
  if (!starsInitialized) initStars(w, h);

  for (const star of stars) {
    // Slow vertical drift for subtle parallax feel
    const y = (star.y + elapsed * 0.005 * star.speed) % h;
    const twinkle = 0.7 + 0.3 * Math.sin(elapsed * 0.003 + star.x);

    ctx.globalAlpha = star.brightness * twinkle;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(star.x, y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Background grid (faint cyan, scrolling parallax)
// ---------------------------------------------------------------------------

export function renderGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number,
): void {
  const spacing = 60;
  const scrollSpeed = 0.015;
  const offsetY = (elapsed * scrollSpeed) % spacing;
  const offsetX = (elapsed * scrollSpeed * 0.5) % spacing;

  ctx.strokeStyle = COLORS.ui;
  ctx.globalAlpha = 0.04;
  ctx.lineWidth = 0.5;

  // Vertical lines
  for (let x = -spacing + offsetX; x <= w + spacing; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Horizontal lines
  for (let y = -spacing + offsetY; y <= h + spacing; y += spacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// CRT Overlay (scanlines + vignette — rendered as canvas draws)
// ---------------------------------------------------------------------------

let scanlinePattern: CanvasPattern | null = null;
let vignetteGradient: CanvasGradient | null = null;
let lastVignetteKey = "";

function getScanlinePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (scanlinePattern) return scanlinePattern;

  const c = document.createElement("canvas");
  c.width = 1;
  c.height = CRT.scanlines.spacing * 2;
  const sctx = c.getContext("2d");
  if (!sctx) return null;

  sctx.fillStyle = "transparent";
  sctx.fillRect(0, 0, 1, c.height);
  sctx.fillStyle = CRT.scanlines.color;
  sctx.fillRect(0, 0, 1, CRT.scanlines.spacing);

  scanlinePattern = ctx.createPattern(c, "repeat");
  return scanlinePattern;
}

export function renderCRTOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number,
): void {
  // Scanlines
  if (CRT.scanlines.enabled) {
    const pattern = getScanlinePattern(ctx);
    if (pattern) {
      ctx.globalAlpha = CRT.scanlines.opacity;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  // Vignette
  if (CRT.vignette.enabled) {
    const key = `${w}x${h}`;
    if (key !== lastVignetteKey || !vignetteGradient) {
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.sqrt(cx * cx + cy * cy);
      vignetteGradient = ctx.createRadialGradient(cx, cy, maxR * CRT.vignette.radius, cx, cy, maxR);
      vignetteGradient.addColorStop(0, "rgba(0,0,0,0)");
      vignetteGradient.addColorStop(1, COLORS.vignetteEdge);
      lastVignetteKey = key;
    }
    ctx.fillStyle = vignetteGradient;
    ctx.fillRect(0, 0, w, h);
  }

  // Flicker
  if (CRT.flicker.enabled) {
    const t = elapsed * CRT.flicker.frequency * 0.001;
    const flick = CRT.flicker.minBrightness +
      (CRT.flicker.maxBrightness - CRT.flicker.minBrightness) *
      (0.5 + 0.5 * Math.sin(t * Math.PI * 2));
    if (flick < 1) {
      ctx.globalAlpha = 1 - flick;
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }
}

// ---------------------------------------------------------------------------
// Chromatic Aberration (lightweight: offset fill for red/blue channels)
// ---------------------------------------------------------------------------

export function renderChromaticAberration(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
): void {
  if (!CRT.chromaticAberration.enabled) return;
  const off = CRT.chromaticAberration.offset;

  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.03;

  // Red shift left
  ctx.drawImage(canvas, -off, 0);
  // Blue shift right
  ctx.drawImage(canvas, off, 0);

  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Wave Announcement ("WAVE 5" scale-up + fade)
// ---------------------------------------------------------------------------

export interface WaveAnnouncement {
  text: string;
  startTime: number; // elapsed ms when triggered
  active: boolean;
}

export function createWaveAnnouncement(waveNumber: number, elapsed: number): WaveAnnouncement {
  return {
    text: `WAVE ${waveNumber}`,
    startTime: elapsed,
    active: true,
  };
}

export function renderWaveAnnouncement(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  announcement: WaveAnnouncement,
  elapsed: number,
): void {
  if (!announcement.active) return;

  const anim = ANIMATION.waveAnnounce;
  const totalMs = anim.fadeInMs + anim.holdMs + anim.fadeOutMs;
  const t = elapsed - announcement.startTime;

  if (t > totalMs) {
    announcement.active = false;
    return;
  }

  let alpha = 1;
  let scale = 1;

  if (t < anim.fadeInMs) {
    // Fade in + scale down from large
    const p = t / anim.fadeInMs;
    alpha = p;
    scale = anim.scale - (anim.scale - 1) * p;
  } else if (t < anim.fadeInMs + anim.holdMs) {
    alpha = 1;
    scale = 1;
  } else {
    // Fade out
    const p = (t - anim.fadeInMs - anim.holdMs) / anim.fadeOutMs;
    alpha = 1 - p;
    scale = 1;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);

  // Glow
  ctx.shadowColor = COLORS.ui;
  ctx.shadowBlur = 20;

  ctx.font = `${FONTS.hud.sizes.waveAnnounce}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.ui;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(announcement.text, 0, 0);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Boss Warning ("WARNING" flashing red + border pulse)
// ---------------------------------------------------------------------------

export interface BossWarning {
  startTime: number;
  active: boolean;
}

export function createBossWarning(elapsed: number): BossWarning {
  return { startTime: elapsed, active: true };
}

export function renderBossWarning(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  warning: BossWarning,
  elapsed: number,
): void {
  if (!warning.active) return;

  const anim = ANIMATION.bossIntro;
  const totalMs = anim.warningFlashCount * anim.warningFlashDuration * 2 + anim.zoomInDuration;
  const t = elapsed - warning.startTime;

  if (t > totalMs) {
    warning.active = false;
    return;
  }

  const flashPhase = t / (anim.warningFlashDuration * 2);
  const flashAlpha = Math.sin(flashPhase * Math.PI * 2) * 0.5 + 0.5;

  // Border pulse — red border
  ctx.save();
  ctx.strokeStyle = COLORS.deathFlash;
  ctx.globalAlpha = flashAlpha * 0.6;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  // WARNING text
  ctx.globalAlpha = flashAlpha;
  ctx.shadowColor = COLORS.deathFlash;
  ctx.shadowBlur = 30;
  ctx.font = `${FONTS.hud.sizes.waveAnnounce}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.deathFlash;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(anim.textDisplay, w / 2, h / 2);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Game Over screen (red tint fade + score reveal)
// ---------------------------------------------------------------------------

export interface GameOverEffect {
  startTime: number;
  active: boolean;
  finalScore: number;
  waveReached: number;
  isHighScore: boolean;
}

export function createGameOverEffect(
  elapsed: number,
  score: number,
  wave: number,
  isHighScore: boolean,
): GameOverEffect {
  return {
    startTime: elapsed,
    active: true,
    finalScore: score,
    waveReached: wave,
    isHighScore,
  };
}

export function renderGameOverEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  effect: GameOverEffect,
  elapsed: number,
): void {
  if (!effect.active) return;

  const deathAnim = ANIMATION.playerDeath;
  const t = elapsed - effect.startTime;

  // Red tint overlay — fade in
  const fadeProgress = Math.min(t / deathAnim.fadeToBlackDuration, 1);
  ctx.save();
  ctx.globalAlpha = fadeProgress * 0.6;
  ctx.fillStyle = "#0a0000";
  ctx.fillRect(0, 0, w, h);

  // Score reveal after fade
  if (fadeProgress > 0.4) {
    const textAlpha = Math.min((fadeProgress - 0.4) / 0.3, 1);
    ctx.globalAlpha = textAlpha;

    // GAME OVER
    ctx.shadowColor = COLORS.deathFlash;
    ctx.shadowBlur = 20;
    ctx.font = `${FONTS.hud.sizes.gameOver}px ${FONTS.hud.family}`;
    ctx.fillStyle = COLORS.deathFlash;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("GAME OVER", w / 2, h / 2 - 60);

    // Score with counter animation
    ctx.shadowColor = COLORS.ui;
    ctx.shadowBlur = 12;
    ctx.font = `${FONTS.hud.sizes.score}px ${FONTS.hud.family}`;
    ctx.fillStyle = COLORS.hudScore;

    const counterProgress = Math.min((fadeProgress - 0.5) / 0.4, 1);
    const displayScore = Math.floor(effect.finalScore * counterProgress);
    ctx.fillText(`SCORE: ${displayScore.toLocaleString()}`, w / 2, h / 2);

    // Wave reached
    ctx.font = `${FONTS.hud.sizes.multiplier}px ${FONTS.hud.family}`;
    ctx.fillStyle = COLORS.ui;
    ctx.fillText(`WAVE ${effect.waveReached}`, w / 2, h / 2 + 40);

    // High score badge
    if (effect.isHighScore && counterProgress > 0.5) {
      const blink = Math.sin(elapsed * 0.008) > 0;
      if (blink) {
        ctx.font = `${FONTS.hud.sizes.multiplier}px ${FONTS.hud.family}`;
        ctx.fillStyle = COLORS.hudMultiplier5x;
        ctx.shadowColor = COLORS.hudMultiplier5x;
        ctx.fillText("NEW HIGH SCORE!", w / 2, h / 2 + 80);
      }
    }
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Damage flash (brief red overlay on player hit)
// ---------------------------------------------------------------------------

export function renderDamageFlash(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number, // 0-1
): void {
  if (intensity <= 0) return;
  ctx.save();
  ctx.globalAlpha = intensity * 0.3;
  ctx.fillStyle = COLORS.deathFlash;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Time Slow tint
// ---------------------------------------------------------------------------

export function renderTimeSlowTint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  active: boolean,
): void {
  if (!active) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.timeSlowTint;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Nuke white flash
// ---------------------------------------------------------------------------

export function renderNukeFlash(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number,
): void {
  if (intensity <= 0) return;
  ctx.save();
  ctx.globalAlpha = intensity;
  ctx.fillStyle = COLORS.nukeFlash;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Multiplier display (grows + glows brighter as multiplier increases)
// ---------------------------------------------------------------------------

export function getMultiplierColor(multiplier: number): string {
  if (multiplier >= 5) return COLORS.hudMultiplier5x;
  if (multiplier >= 4) return COLORS.hudMultiplier4x;
  if (multiplier >= 3) return COLORS.hudMultiplier3x;
  if (multiplier >= 2) return COLORS.hudMultiplier2x;
  return COLORS.hudMultiplier1x;
}

export function getMultiplierGlow(multiplier: number): number {
  return 4 + (multiplier / 5) * 16; // 4px at 1x → 20px at 5x
}
