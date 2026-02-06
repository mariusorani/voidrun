// ============================================================================
// VOIDRUN — Heads-Up Display
// Score, multiplier, wave counter, shield charges, dash cooldown, power-ups.
// ============================================================================

import type { GameState, Player, ActivePowerUp } from "../../../shared/types";
import { EnemyType } from "../../../shared/types";
import { GAME_CONFIG } from "../../../shared/config";
import { COLORS, FONTS, ANIMATION } from "../../../shared/design-tokens";
import { getMultiplierColor, getMultiplierGlow } from "./effects";

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------

const PAD = 20;
const PAD_INNER = 8;

// ---------------------------------------------------------------------------
// HUD entrance animation state
// ---------------------------------------------------------------------------

let hudAnimStart = -1;
const HUD_ANIM_DURATION = 600; // ms for elements to slide in

function getHudAlpha(elapsed: number): number {
  if (hudAnimStart < 0) hudAnimStart = elapsed;
  const t = elapsed - hudAnimStart;
  return Math.min(t / HUD_ANIM_DURATION, 1);
}

export function resetHudAnimation(): void {
  hudAnimStart = -1;
}

// ---------------------------------------------------------------------------
// Main render
// ---------------------------------------------------------------------------

export function renderHUD(ctx: CanvasRenderingContext2D, state: GameState): void {
  const { player, wave, score, elapsed } = state;
  const w = GAME_CONFIG.canvas.width;
  const h = GAME_CONFIG.canvas.height;
  const alpha = getHudAlpha(elapsed);

  ctx.save();
  ctx.globalAlpha = alpha;

  renderScore(ctx, score, player.multiplier, elapsed);
  renderWaveInfo(ctx, w, wave.number, wave.enemiesRemaining);
  renderShieldCharges(ctx, h, player);
  renderDashCooldown(ctx, w, h, player, elapsed);
  renderActivePowerUps(ctx, w, h, player.activePowerUps, elapsed);
  renderBossHealthBar(ctx, w, state);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Top-left: Score + multiplier
// ---------------------------------------------------------------------------

function renderScore(
  ctx: CanvasRenderingContext2D,
  score: number,
  multiplier: number,
  elapsed: number,
): void {
  const x = PAD;
  const y = PAD;

  // Score label
  ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.hud;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.shadowColor = COLORS.hud;
  ctx.shadowBlur = 6;
  ctx.fillText("SCORE", x, y);

  // Score value
  ctx.font = `${FONTS.hud.sizes.score}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.hudScore;
  ctx.shadowBlur = 8;
  ctx.fillText(score.toLocaleString(), x, y + 16);

  // Multiplier badge
  const mulColor = getMultiplierColor(multiplier);
  const mulGlow = getMultiplierGlow(multiplier);
  const pulse = 1 + 0.05 * Math.sin(elapsed * 0.008 * multiplier);

  ctx.save();
  const mulX = x;
  const mulY = y + 50;
  ctx.translate(mulX, mulY);
  ctx.scale(pulse, pulse);

  ctx.font = `${FONTS.hud.sizes.multiplier}px ${FONTS.hud.family}`;
  ctx.fillStyle = mulColor;
  ctx.shadowColor = mulColor;
  ctx.shadowBlur = mulGlow;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`x${multiplier.toFixed(1)}`, 0, 0);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Top-right: Wave counter + enemy count
// ---------------------------------------------------------------------------

function renderWaveInfo(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  waveNumber: number,
  enemiesRemaining: number,
): void {
  const x = canvasW - PAD;
  const y = PAD;

  ctx.textAlign = "right";
  ctx.textBaseline = "top";

  // Wave label
  ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.hud;
  ctx.shadowColor = COLORS.hud;
  ctx.shadowBlur = 6;
  ctx.fillText("WAVE", x, y);

  // Wave number
  ctx.font = `${FONTS.hud.sizes.hudValue}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.hudScore;
  ctx.shadowBlur = 8;
  ctx.fillText(`${waveNumber}`, x, y + 16);

  // Enemies remaining
  ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.hud;
  ctx.shadowBlur = 4;
  ctx.fillText(`ENEMIES: ${enemiesRemaining}`, x, y + 38);
}

// ---------------------------------------------------------------------------
// Bottom-left: Shield charges (3 diamond icons)
// ---------------------------------------------------------------------------

function renderShieldCharges(
  ctx: CanvasRenderingContext2D,
  canvasH: number,
  player: Player,
): void {
  const x = PAD;
  const y = canvasH - PAD - 16;
  const diamondSize = 8;
  const gap = 24;

  ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.hud;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.shadowColor = COLORS.hud;
  ctx.shadowBlur = 4;
  ctx.fillText("SHIELD", x, y - 6);

  for (let i = 0; i < GAME_CONFIG.player.shieldCharges; i++) {
    const cx = x + 12 + i * gap;
    const cy = y + 6;
    const charged = i < player.shieldCharges;
    const cooldown = player.shieldCooldowns[i] || 0;

    ctx.save();

    if (charged) {
      ctx.fillStyle = COLORS.shieldChargeFull;
      ctx.shadowColor = COLORS.shieldChargeFull;
      ctx.shadowBlur = 8;
    } else {
      ctx.fillStyle = COLORS.shieldChargeEmpty;
      ctx.shadowBlur = 0;
    }

    // Diamond shape
    ctx.beginPath();
    ctx.moveTo(cx, cy - diamondSize);
    ctx.lineTo(cx + diamondSize, cy);
    ctx.lineTo(cx, cy + diamondSize);
    ctx.lineTo(cx - diamondSize, cy);
    ctx.closePath();
    ctx.fill();

    // Recharge progress overlay (partial fill from bottom)
    if (!charged && cooldown > 0) {
      const maxCd = GAME_CONFIG.player.shieldRechargeDuration;
      const progress = 1 - cooldown / maxCd; // 0→1 as it recharges
      const fillHeight = diamondSize * 2 * progress;

      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - diamondSize, cy + diamondSize - fillHeight, diamondSize * 2, fillHeight);
      ctx.clip();

      ctx.fillStyle = COLORS.shieldChargeFull;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - diamondSize);
      ctx.lineTo(cx + diamondSize, cy);
      ctx.lineTo(cx, cy + diamondSize);
      ctx.lineTo(cx - diamondSize, cy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Bottom-right: Dash cooldown (circular progress indicator)
// ---------------------------------------------------------------------------

function renderDashCooldown(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  player: Player,
  elapsed: number,
): void {
  const cx = canvasW - PAD - 20;
  const cy = canvasH - PAD - 20;
  const outerR = 18;
  const innerR = 12;

  const maxCd = GAME_CONFIG.player.dashCooldown;
  const ready = player.dashCooldown <= 0;
  const progress = ready ? 1 : 1 - player.dashCooldown / maxCd;

  // Label
  ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.hud;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.shadowColor = COLORS.hud;
  ctx.shadowBlur = 4;
  ctx.fillText("DASH", cx, cy - outerR - 4);

  // Background ring
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.dashCooldown;
  ctx.fill();

  // Progress arc
  if (progress > 0) {
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + Math.PI * 2 * progress;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerR, startAngle, endAngle);
    ctx.closePath();

    ctx.fillStyle = ready ? COLORS.dashReady : COLORS.ui;
    ctx.shadowColor = ready ? COLORS.dashReady : COLORS.ui;
    ctx.shadowBlur = ready ? 10 : 4;
    ctx.fill();
  }

  // Inner circle (cut-out for ring look)
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.background;
  ctx.shadowBlur = 0;
  ctx.fill();

  // "E" key hint
  if (ready) {
    ctx.font = `${FONTS.hud.sizes.small}px ${FONTS.hud.family}`;
    ctx.fillStyle = COLORS.hudScore;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("E", cx, cy);
  }
}

// ---------------------------------------------------------------------------
// Center-bottom: Active power-up timer bars
// ---------------------------------------------------------------------------

const POWER_UP_COLORS: Record<string, string> = {
  rapid_fire: COLORS.powerUpRapidFire,
  triple_shot: COLORS.powerUpTripleShot,
  shield_recharge: COLORS.powerUpShieldRecharge,
  time_slow: COLORS.powerUpTimeSlow,
  nuke: COLORS.powerUpNuke,
};

const POWER_UP_DURATIONS: Record<string, number> = {
  rapid_fire: GAME_CONFIG.powerUp.rapidFireDuration,
  triple_shot: GAME_CONFIG.powerUp.tripleShotDuration,
  time_slow: GAME_CONFIG.powerUp.timeSlowDuration,
};

const POWER_UP_LABELS: Record<string, string> = {
  rapid_fire: "RAPID",
  triple_shot: "TRIPLE",
  time_slow: "SLOW",
  shield_recharge: "SHIELD+",
  nuke: "NUKE",
};

function renderActivePowerUps(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  powerUps: ActivePowerUp[],
  elapsed: number,
): void {
  if (powerUps.length === 0) return;

  const barW = 120;
  const barH = 10;
  const gap = 18;
  const totalH = powerUps.length * (barH + gap);
  const startX = canvasW / 2 - barW / 2;
  const startY = canvasH - PAD - totalH;

  for (let i = 0; i < powerUps.length; i++) {
    const pu = powerUps[i];
    const color = POWER_UP_COLORS[pu.type] || COLORS.powerUps;
    const maxDuration = POWER_UP_DURATIONS[pu.type] || 8000;
    const progress = Math.max(0, pu.remainingMs / maxDuration);
    const label = POWER_UP_LABELS[pu.type] || pu.type.toUpperCase();

    const y = startY + i * (barH + gap);

    // Label
    ctx.font = `${FONTS.hud.sizes.small}px ${FONTS.hud.family}`;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.fillText(label, canvasW / 2, y - 2);

    // Bar background
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.shadowBlur = 0;
    ctx.fillRect(startX, y, barW, barH);

    // Bar fill
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillRect(startX, y, barW * progress, barH);

    // Pulse when low
    if (progress < 0.25) {
      const pulse = Math.sin(elapsed * 0.015) * 0.5 + 0.5;
      ctx.globalAlpha = pulse * 0.3;
      ctx.fillStyle = color;
      ctx.fillRect(startX, y, barW * progress, barH);
      ctx.globalAlpha = 1;
    }

    ctx.shadowBlur = 0;
  }
}

// ---------------------------------------------------------------------------
// Boss health bar (top center, only during boss fights)
// ---------------------------------------------------------------------------

function renderBossHealthBar(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  state: GameState,
): void {
  // Find titan
  const titan = state.enemies.find((e) => e.type === EnemyType.Titan && e.active);
  if (!titan) return;

  const barW = 300;
  const barH = 12;
  const x = canvasW / 2 - barW / 2;
  const y = 50;
  const hpRatio = titan.hp / titan.maxHp;

  // Label
  ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.enemyTitanGlow;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.shadowColor = COLORS.enemyTitanGlow;
  ctx.shadowBlur = 8;
  ctx.fillText("TITAN", canvasW / 2, y - 4);

  // Border
  ctx.strokeStyle = COLORS.healthBarBorder;
  ctx.lineWidth = 1;
  ctx.shadowBlur = 4;
  ctx.strokeRect(x - 1, y - 1, barW + 2, barH + 2);

  // Background
  ctx.fillStyle = COLORS.healthBarBg;
  ctx.shadowBlur = 0;
  ctx.fillRect(x, y, barW, barH);

  // Fill
  ctx.fillStyle = COLORS.healthBarFill;
  ctx.shadowColor = COLORS.healthBarFill;
  ctx.shadowBlur = 6;
  ctx.fillRect(x, y, barW * hpRatio, barH);

  ctx.shadowBlur = 0;
}
