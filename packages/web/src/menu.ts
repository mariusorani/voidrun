// ============================================================================
// VOIDRUN — Menu System
// Title screen, pause overlay, game over, leaderboard — all rendered on canvas.
// ============================================================================

import type { GameState, LeaderboardEntry, ScoreEntry } from '../../shared/types';
import { GamePhase } from '../../shared/types';
import { GAME_CONFIG } from '../../shared/config';
import { COLORS, FONTS, ANIMATION } from '../../shared/design-tokens';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type MenuScreen = 'title' | 'playing' | 'paused' | 'gameover' | 'leaderboard';

export interface MenuState {
  screen: MenuScreen;
  // Title screen
  titleGlitchTimer: number;
  blinkTimer: number;
  blinkVisible: boolean;
  titleSelectedIndex: number; // 0 = Start, 1 = Leaderboard
  bgParticles: TitleParticle[];
  // Game over
  scoreCountUp: number;
  scoreCountUpDone: boolean;
  nameChars: [number, number, number]; // ASCII offset from 'A' (0-25)
  nameCharIndex: number; // 0-2, which char is selected
  isNewHighScore: boolean;
  gameOverStats: GameOverStats | null;
  scoreSubmitted: boolean;
  // Leaderboard
  leaderboardData: LeaderboardEntry[];
  leaderboardLoading: boolean;
}

interface TitleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

interface GameOverStats {
  finalScore: number;
  enemiesKilled: number;
  waveReached: number;
  maxMultiplier: number;
  timeSurvivedMs: number;
}

// ---------------------------------------------------------------------------
// Callbacks
// ---------------------------------------------------------------------------

export interface MenuCallbacks {
  onStartGame: () => void;
  onResumeGame: () => void;
  onQuitToTitle: () => void;
  onSubmitScore: (entry: ScoreEntry & { playerName: string }) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const { width: CW, height: CH } = GAME_CONFIG.canvas;
const TITLE_OPTIONS = ['START GAME', 'LEADERBOARD'];
const GAMEOVER_OPTIONS = ['PLAY AGAIN', 'SUBMIT SCORE', 'LEADERBOARD'];
const PAUSE_OPTIONS = ['RESUME', 'QUIT TO TITLE'];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ';

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function createMenuState(): MenuState {
  return {
    screen: 'title',
    titleGlitchTimer: 0,
    blinkTimer: 0,
    blinkVisible: true,
    titleSelectedIndex: 0,
    bgParticles: initBgParticles(),
    scoreCountUp: 0,
    scoreCountUpDone: false,
    nameChars: [0, 0, 0],
    nameCharIndex: 0,
    isNewHighScore: false,
    gameOverStats: null,
    scoreSubmitted: false,
    leaderboardData: [],
    leaderboardLoading: false,
  };
}

function initBgParticles(): TitleParticle[] {
  const particles: TitleParticle[] = [];
  for (let i = 0; i < 80; i++) {
    particles.push({
      x: Math.random() * CW,
      y: Math.random() * CH,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      size: Math.random() * 2 + 0.5,
      alpha: Math.random() * 0.5 + 0.1,
    });
  }
  return particles;
}

// ---------------------------------------------------------------------------
// Update (call each frame)
// ---------------------------------------------------------------------------

export function updateMenu(menu: MenuState, dt: number): void {
  // Blink timer for "Press ENTER"
  menu.blinkTimer += dt;
  const blinkCycle = ANIMATION.pressStartBlink.onDuration + ANIMATION.pressStartBlink.offDuration;
  const blinkPos = menu.blinkTimer % blinkCycle;
  menu.blinkVisible = blinkPos < ANIMATION.pressStartBlink.onDuration;

  // Title glitch
  menu.titleGlitchTimer += dt;

  // Background particles
  for (const p of menu.bgParticles) {
    p.x += p.vx;
    p.y += p.vy;
    if (p.x < 0) p.x = CW;
    if (p.x > CW) p.x = 0;
    if (p.y < 0) p.y = CH;
    if (p.y > CH) p.y = 0;
  }

  // Score count-up on game over
  if (menu.screen === 'gameover' && menu.gameOverStats && !menu.scoreCountUpDone) {
    const target = menu.gameOverStats.finalScore;
    const increment = Math.max(1, Math.ceil(target / 90)); // ~1.5s at 60fps
    menu.scoreCountUp = Math.min(menu.scoreCountUp + increment, target);
    if (menu.scoreCountUp >= target) {
      menu.scoreCountUpDone = true;
    }
  }
}

// ---------------------------------------------------------------------------
// Input Handling
// ---------------------------------------------------------------------------

export function handleMenuKeyDown(
  menu: MenuState,
  key: string,
  callbacks: MenuCallbacks,
): void {
  switch (menu.screen) {
    case 'title':
      handleTitleInput(menu, key, callbacks);
      break;
    case 'paused':
      handlePauseInput(menu, key, callbacks);
      break;
    case 'gameover':
      handleGameOverInput(menu, key, callbacks);
      break;
    case 'leaderboard':
      handleLeaderboardInput(menu, key);
      break;
  }
}

function handleTitleInput(menu: MenuState, key: string, callbacks: MenuCallbacks): void {
  if (key === 'ArrowUp' || key === 'KeyW') {
    menu.titleSelectedIndex = Math.max(0, menu.titleSelectedIndex - 1);
  } else if (key === 'ArrowDown' || key === 'KeyS') {
    menu.titleSelectedIndex = Math.min(TITLE_OPTIONS.length - 1, menu.titleSelectedIndex + 1);
  } else if (key === 'Enter' || key === 'Space') {
    if (menu.titleSelectedIndex === 0) {
      callbacks.onStartGame();
    } else if (menu.titleSelectedIndex === 1) {
      menu.screen = 'leaderboard';
    }
  }
}

function handlePauseInput(menu: MenuState, key: string, callbacks: MenuCallbacks): void {
  if (key === 'Escape' || key === 'KeyP') {
    callbacks.onResumeGame();
    return;
  }
  if (key === 'ArrowUp' || key === 'KeyW') {
    menu.titleSelectedIndex = Math.max(0, menu.titleSelectedIndex - 1);
  } else if (key === 'ArrowDown' || key === 'KeyS') {
    menu.titleSelectedIndex = Math.min(PAUSE_OPTIONS.length - 1, menu.titleSelectedIndex + 1);
  } else if (key === 'Enter' || key === 'Space') {
    if (menu.titleSelectedIndex === 0) {
      callbacks.onResumeGame();
    } else if (menu.titleSelectedIndex === 1) {
      callbacks.onQuitToTitle();
    }
  }
}

function handleGameOverInput(menu: MenuState, key: string, callbacks: MenuCallbacks): void {
  const inNameInput = menu.isNewHighScore && !menu.scoreSubmitted;

  // Name character input (arcade-style) — arrows only when in name input mode
  if (inNameInput) {
    if (key === 'ArrowUp') {
      menu.nameChars[menu.nameCharIndex] =
        (menu.nameChars[menu.nameCharIndex] + 1) % ALPHABET.length;
      return;
    } else if (key === 'ArrowDown') {
      menu.nameChars[menu.nameCharIndex] =
        (menu.nameChars[menu.nameCharIndex] - 1 + ALPHABET.length) % ALPHABET.length;
      return;
    } else if (key === 'ArrowRight') {
      menu.nameCharIndex = Math.min(2, menu.nameCharIndex + 1);
      return;
    } else if (key === 'ArrowLeft') {
      menu.nameCharIndex = Math.max(0, menu.nameCharIndex - 1);
      return;
    }
  }

  // Menu option navigation — W/S always work, arrows work when not in name input
  if (key === 'KeyW' || (!inNameInput && key === 'ArrowUp')) {
    menu.titleSelectedIndex = Math.max(0, menu.titleSelectedIndex - 1);
  } else if (key === 'KeyS' || (!inNameInput && key === 'ArrowDown')) {
    menu.titleSelectedIndex = Math.min(GAMEOVER_OPTIONS.length - 1, menu.titleSelectedIndex + 1);
  } else if (key === 'Tab') {
    menu.titleSelectedIndex = (menu.titleSelectedIndex + 1) % GAMEOVER_OPTIONS.length;
  }

  // Confirm selection
  if (key === 'Enter' || key === 'Space') {
    if (menu.titleSelectedIndex === 0) {
      // Play Again
      callbacks.onStartGame();
    } else if (menu.titleSelectedIndex === 1 && !menu.scoreSubmitted && menu.gameOverStats) {
      // Submit Score
      const name = menu.nameChars.map((i) => ALPHABET[i]).join('');
      const stats = menu.gameOverStats;
      menu.scoreSubmitted = true;
      callbacks.onSubmitScore({
        playerName: name,
        score: stats.finalScore,
        wave: stats.waveReached,
        multiplierPeak: stats.maxMultiplier,
        enemiesKilled: stats.enemiesKilled,
        timestamp: Date.now(),
      });
    } else if (menu.titleSelectedIndex === 2) {
      menu.screen = 'leaderboard';
    }
  }
}

function handleLeaderboardInput(menu: MenuState, key: string): void {
  if (key === 'Escape' || key === 'Enter' || key === 'Space') {
    menu.screen = 'title';
  }
}

// ---------------------------------------------------------------------------
// Transition Helpers
// ---------------------------------------------------------------------------

export function transitionToGameOver(
  menu: MenuState,
  gameState: GameState,
  maxMultiplier: number,
  enemiesKilled: number,
): void {
  menu.screen = 'gameover';
  menu.scoreCountUp = 0;
  menu.scoreCountUpDone = false;
  menu.nameChars = [0, 0, 0];
  menu.nameCharIndex = 0;
  menu.scoreSubmitted = false;
  menu.titleSelectedIndex = 0;

  const finalScore = gameState.score;
  menu.isNewHighScore = finalScore > gameState.highScore;

  menu.gameOverStats = {
    finalScore,
    enemiesKilled,
    waveReached: gameState.wave.number,
    maxMultiplier,
    timeSurvivedMs: gameState.elapsed,
  };
}

export function transitionToPause(menu: MenuState): void {
  menu.screen = 'paused';
  menu.titleSelectedIndex = 0;
}

export function transitionToTitle(menu: MenuState): void {
  menu.screen = 'title';
  menu.titleSelectedIndex = 0;
}

export function transitionToPlaying(menu: MenuState): void {
  menu.screen = 'playing';
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

export function renderMenu(ctx: CanvasRenderingContext2D, menu: MenuState): void {
  switch (menu.screen) {
    case 'title':
      renderTitleScreen(ctx, menu);
      break;
    case 'paused':
      renderPauseOverlay(ctx, menu);
      break;
    case 'gameover':
      renderGameOverScreen(ctx, menu);
      break;
    case 'leaderboard':
      renderLeaderboardScreen(ctx, menu);
      break;
  }
}

// ---------------------------------------------------------------------------
// Title Screen
// ---------------------------------------------------------------------------

function renderTitleScreen(ctx: CanvasRenderingContext2D, menu: MenuState): void {
  // Background
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, CW, CH);

  // Background particles
  for (const p of menu.bgParticles) {
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = COLORS.ui;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Title text with glitch effect
  const titleY = CH * 0.32;
  const glitchActive = Math.sin(menu.titleGlitchTimer * 0.005) > 0.97;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Glow layer
  ctx.shadowColor = COLORS.menuTitle;
  ctx.shadowBlur = 30;
  ctx.fillStyle = COLORS.menuTitle;
  ctx.font = `900 ${FONTS.display.sizes.title}px ${FONTS.display.family}`;

  if (glitchActive) {
    // Glitch: offset red/cyan channels
    ctx.fillStyle = '#ff000080';
    ctx.fillText('VOIDRUN', CW / 2 - 3, titleY);
    ctx.fillStyle = '#00fff280';
    ctx.fillText('VOIDRUN', CW / 2 + 3, titleY);
  }

  ctx.fillStyle = COLORS.menuTitle;
  ctx.fillText('VOIDRUN', CW / 2, titleY);
  ctx.shadowBlur = 0;

  // Subtitle
  ctx.font = `400 ${FONTS.display.sizes.subtitle}px ${FONTS.display.family}`;
  ctx.fillStyle = COLORS.menuSubtitle;
  ctx.fillText('SURVIVE THE VOID', CW / 2, titleY + 55);

  // Pulsing "Press ENTER" / menu options
  const menuY = CH * 0.58;
  const optionSpacing = 44;

  for (let i = 0; i < TITLE_OPTIONS.length; i++) {
    const y = menuY + i * optionSpacing;
    const selected = i === menu.titleSelectedIndex;

    ctx.font = `700 ${FONTS.display.sizes.menuItem}px ${FONTS.display.family}`;
    ctx.fillStyle = selected ? COLORS.menuHighlight : COLORS.menuDim;

    if (selected) {
      ctx.shadowColor = COLORS.menuHighlight;
      ctx.shadowBlur = 12;
    }

    ctx.fillText(TITLE_OPTIONS[i], CW / 2, y);
    ctx.shadowBlur = 0;

    // Selection arrow
    if (selected) {
      const textWidth = ctx.measureText(TITLE_OPTIONS[i]).width;
      ctx.fillText('►', CW / 2 - textWidth / 2 - 28, y);
    }
  }

  // Blinking prompt
  if (menu.blinkVisible) {
    ctx.font = `${FONTS.hud.sizes.small}px ${FONTS.hud.family}`;
    ctx.fillStyle = COLORS.menuText;
    ctx.globalAlpha = 0.6;
    ctx.fillText('PRESS ENTER TO SELECT', CW / 2, CH * 0.82);
    ctx.globalAlpha = 1;
  }

  // Controls hint
  ctx.font = `${FONTS.hud.sizes.small}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.menuDim;
  ctx.globalAlpha = 0.4;
  ctx.fillText('W/S OR ARROWS TO NAVIGATE', CW / 2, CH * 0.92);
  ctx.globalAlpha = 1;

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Pause Overlay
// ---------------------------------------------------------------------------

function renderPauseOverlay(ctx: CanvasRenderingContext2D, menu: MenuState): void {
  // Semi-transparent dark overlay
  ctx.fillStyle = 'rgba(10, 10, 15, 0.75)';
  ctx.fillRect(0, 0, CW, CH);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // PAUSED text
  ctx.shadowColor = COLORS.menuTitle;
  ctx.shadowBlur = 20;
  ctx.fillStyle = COLORS.menuTitle;
  ctx.font = `900 ${FONTS.display.sizes.title}px ${FONTS.display.family}`;
  ctx.fillText('PAUSED', CW / 2, CH * 0.35);
  ctx.shadowBlur = 0;

  // Options
  const menuY = CH * 0.55;
  const optionSpacing = 44;

  for (let i = 0; i < PAUSE_OPTIONS.length; i++) {
    const y = menuY + i * optionSpacing;
    const selected = i === menu.titleSelectedIndex;

    ctx.font = `700 ${FONTS.display.sizes.menuItem}px ${FONTS.display.family}`;
    ctx.fillStyle = selected ? COLORS.menuHighlight : COLORS.menuDim;

    if (selected) {
      ctx.shadowColor = COLORS.menuHighlight;
      ctx.shadowBlur = 12;
    }

    ctx.fillText(PAUSE_OPTIONS[i], CW / 2, y);
    ctx.shadowBlur = 0;

    if (selected) {
      const tw = ctx.measureText(PAUSE_OPTIONS[i]).width;
      ctx.fillText('►', CW / 2 - tw / 2 - 28, y);
    }
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Game Over Screen
// ---------------------------------------------------------------------------

function renderGameOverScreen(ctx: CanvasRenderingContext2D, menu: MenuState): void {
  // Background
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, CW, CH);

  // Background particles (reuse title particles)
  for (const p of menu.bgParticles) {
    ctx.globalAlpha = p.alpha * 0.4;
    ctx.fillStyle = COLORS.enemies;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // GAME OVER
  ctx.shadowColor = COLORS.enemies;
  ctx.shadowBlur = 20;
  ctx.fillStyle = COLORS.enemies;
  ctx.font = `900 48px ${FONTS.display.family}`;
  ctx.fillText('GAME OVER', CW / 2, 80);
  ctx.shadowBlur = 0;

  const stats = menu.gameOverStats;
  if (!stats) {
    ctx.restore();
    return;
  }

  // Score count-up
  ctx.fillStyle = COLORS.hudScore;
  ctx.font = `${FONTS.hud.sizes.score}px ${FONTS.hud.family}`;
  ctx.fillText(String(Math.floor(menu.scoreCountUp)).padStart(8, '0'), CW / 2, 145);

  // NEW HIGH SCORE flash
  if (menu.isNewHighScore && menu.scoreCountUpDone) {
    const flash = Math.sin(Date.now() * 0.006) > 0;
    if (flash) {
      ctx.shadowColor = '#ffff00';
      ctx.shadowBlur = 15;
      ctx.fillStyle = '#ffff00';
      ctx.font = `${FONTS.hud.sizes.multiplier}px ${FONTS.hud.family}`;
      ctx.fillText('NEW HIGH SCORE!', CW / 2, 185);
      ctx.shadowBlur = 0;
    }
  }

  // Stats grid
  const statsY = 230;
  const statsSpacing = 32;
  ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.menuText;

  const statLines = [
    ['ENEMIES DESTROYED', String(stats.enemiesKilled)],
    ['WAVES SURVIVED', String(stats.waveReached)],
    ['MAX MULTIPLIER', `${stats.maxMultiplier.toFixed(1)}x`],
    ['TIME SURVIVED', formatTime(stats.timeSurvivedMs)],
  ];

  for (let i = 0; i < statLines.length; i++) {
    const y = statsY + i * statsSpacing;
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.menuDim;
    ctx.fillText(statLines[i][0], CW / 2 - 20, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.menuSubtitle;
    ctx.fillText(statLines[i][1], CW / 2 + 20, y);
  }

  ctx.textAlign = 'center';

  // Name input (arcade-style 3 character selector)
  if (menu.isNewHighScore && !menu.scoreSubmitted) {
    const nameY = statsY + statLines.length * statsSpacing + 40;
    ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
    ctx.fillStyle = COLORS.menuText;
    ctx.fillText('ENTER YOUR NAME', CW / 2, nameY);

    ctx.font = `${FONTS.hud.sizes.score}px ${FONTS.hud.family}`;
    const charSpacing = 40;
    const nameStartX = CW / 2 - charSpacing;

    for (let i = 0; i < 3; i++) {
      const x = nameStartX + i * charSpacing;
      const y = nameY + 40;
      const char = ALPHABET[menu.nameChars[i]];
      const isActive = i === menu.nameCharIndex;

      ctx.fillStyle = isActive ? COLORS.menuHighlight : COLORS.menuSubtitle;
      if (isActive) {
        ctx.shadowColor = COLORS.menuHighlight;
        ctx.shadowBlur = 10;
        // Draw arrows
        ctx.font = `${FONTS.hud.sizes.hudValue}px ${FONTS.hud.family}`;
        ctx.fillText('▲', x, y - 26);
        ctx.fillText('▼', x, y + 26);
        ctx.font = `${FONTS.hud.sizes.score}px ${FONTS.hud.family}`;
      }

      ctx.fillText(char, x, y);
      ctx.shadowBlur = 0;
    }
  }

  // Menu options at the bottom
  const optionsY = CH - 120;
  const optionSpacing = 36;

  for (let i = 0; i < GAMEOVER_OPTIONS.length; i++) {
    const y = optionsY + i * optionSpacing;
    const selected = i === menu.titleSelectedIndex;
    const label = i === 1 && menu.scoreSubmitted ? 'SCORE SUBMITTED' : GAMEOVER_OPTIONS[i];

    ctx.font = `700 ${FONTS.display.sizes.buttonLabel}px ${FONTS.display.family}`;
    ctx.fillStyle = selected ? COLORS.menuHighlight : COLORS.menuDim;

    if (i === 1 && menu.scoreSubmitted) {
      ctx.fillStyle = COLORS.menuDim;
    }

    if (selected) {
      ctx.shadowColor = COLORS.menuHighlight;
      ctx.shadowBlur = 10;
    }

    ctx.fillText(label, CW / 2, y);
    ctx.shadowBlur = 0;

    if (selected) {
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = COLORS.menuHighlight;
      ctx.fillText('►', CW / 2 - tw / 2 - 24, y);
    }
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Leaderboard Screen
// ---------------------------------------------------------------------------

function renderLeaderboardScreen(ctx: CanvasRenderingContext2D, menu: MenuState): void {
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, CW, CH);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Title
  ctx.shadowColor = COLORS.menuTitle;
  ctx.shadowBlur = 15;
  ctx.fillStyle = COLORS.menuTitle;
  ctx.font = `900 36px ${FONTS.display.family}`;
  ctx.fillText('LEADERBOARD', CW / 2, 50);
  ctx.shadowBlur = 0;

  if (menu.leaderboardLoading) {
    ctx.fillStyle = COLORS.menuText;
    ctx.font = `${FONTS.hud.sizes.hudValue}px ${FONTS.hud.family}`;
    ctx.fillText('LOADING...', CW / 2, CH / 2);
    ctx.restore();
    return;
  }

  if (menu.leaderboardData.length === 0) {
    ctx.fillStyle = COLORS.menuDim;
    ctx.font = `${FONTS.hud.sizes.hudValue}px ${FONTS.hud.family}`;
    ctx.fillText('NO SCORES YET', CW / 2, CH / 2);
    ctx.restore();
    return;
  }

  // Column headers
  const headerY = 95;
  ctx.font = `${FONTS.hud.sizes.hudLabel}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.menuDim;

  const colRank = 200;
  const colName = 340;
  const colScore = 560;
  const colWave = 760;

  ctx.textAlign = 'center';
  ctx.fillText('RANK', colRank, headerY);
  ctx.fillText('NAME', colName, headerY);
  ctx.fillText('SCORE', colScore, headerY);
  ctx.fillText('WAVE', colWave, headerY);

  // Separator line
  ctx.strokeStyle = COLORS.menuDim;
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.moveTo(150, headerY + 14);
  ctx.lineTo(CW - 150, headerY + 14);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Entries
  const entryStartY = headerY + 38;
  const entrySpacing = 28;
  const maxEntries = Math.min(menu.leaderboardData.length, 20);

  for (let i = 0; i < maxEntries; i++) {
    const entry = menu.leaderboardData[i];
    const y = entryStartY + i * entrySpacing;

    // Highlight current player's score
    const isHighlighted = menu.gameOverStats &&
      entry.score === menu.gameOverStats.finalScore &&
      entry.rank === i + 1;

    ctx.font = `${FONTS.display.sizes.leaderboardEntry}px ${FONTS.display.family}`;
    ctx.fillStyle = isHighlighted ? COLORS.menuHighlight : COLORS.menuSubtitle;

    if (isHighlighted) {
      ctx.shadowColor = COLORS.menuHighlight;
      ctx.shadowBlur = 8;
    }

    // Top 3 get special treatment
    if (i < 3) {
      ctx.fillStyle = isHighlighted ? COLORS.menuHighlight :
        i === 0 ? '#ffd700' : i === 1 ? '#c0c0c0' : '#cd7f32';
    }

    ctx.textAlign = 'center';
    ctx.fillText(`${entry.rank}`, colRank, y);
    ctx.fillText(entry.playerName || (entry as any).name || '???', colName, y);
    ctx.fillText(String(entry.score).padStart(8, '0'), colScore, y);
    ctx.fillText(String(entry.wave), colWave, y);
    ctx.shadowBlur = 0;
  }

  // Back prompt
  ctx.textAlign = 'center';
  ctx.font = `${FONTS.hud.sizes.small}px ${FONTS.hud.family}`;
  ctx.fillStyle = COLORS.menuDim;
  ctx.globalAlpha = 0.5;
  ctx.fillText('PRESS ESC TO RETURN', CW / 2, CH - 40);
  ctx.globalAlpha = 1;

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
