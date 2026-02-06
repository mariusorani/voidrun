// ============================================================================
// VOIDRUN — Web Entry Point
// Initializes canvas, wires up engine + renderer + menu, handles resize.
// ============================================================================

import { GAME_CONFIG } from '../../shared/config';
import { COLORS } from '../../shared/design-tokens';
import { GamePhase } from '../../shared/types';
import type { GameState, ScoreEntry } from '../../shared/types';
import {
  init as initGame,
  startGame,
  getState,
  stopEngine,
  type GameCallbacks,
} from '../../game/src/index';
import {
  createMenuState,
  updateMenu,
  renderMenu,
  handleMenuKeyDown,
  transitionToGameOver,
  transitionToPause,
  transitionToPlaying,
  transitionToTitle,
  type MenuCallbacks,
  type MenuState,
} from './menu';

// ---------------------------------------------------------------------------
// Canvas Setup
// ---------------------------------------------------------------------------

const GAME_WIDTH = GAME_CONFIG.canvas.width;
const GAME_HEIGHT = GAME_CONFIG.canvas.height;

const container = document.getElementById('game-container') as HTMLDivElement;
const wrapper = document.getElementById('game-wrapper') as HTMLDivElement;
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const loadingScreen = document.getElementById('loading-screen') as HTMLDivElement;
const loaderBar = document.getElementById('loader-bar') as HTMLDivElement;

// Handle devicePixelRatio for retina displays
function setupCanvas(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = GAME_WIDTH * dpr;
  canvas.height = GAME_HEIGHT * dpr;
  canvas.style.width = `${GAME_WIDTH}px`;
  canvas.style.height = `${GAME_HEIGHT}px`;
  ctx.scale(dpr, dpr);
}

// ---------------------------------------------------------------------------
// Letterboxing / Resize
// ---------------------------------------------------------------------------

function handleResize(): void {
  const windowW = window.innerWidth;
  const windowH = window.innerHeight;
  const gameAspect = GAME_WIDTH / GAME_HEIGHT;
  const windowAspect = windowW / windowH;

  let scale: number;
  if (windowAspect > gameAspect) {
    scale = windowH / GAME_HEIGHT;
  } else {
    scale = windowW / GAME_WIDTH;
  }

  const maxScale = Math.max(1, window.devicePixelRatio || 1);
  scale = Math.min(scale, maxScale * 1.5);

  wrapper.style.width = `${GAME_WIDTH}px`;
  wrapper.style.height = `${GAME_HEIGHT}px`;
  wrapper.style.transform = `scale(${scale})`;
  wrapper.style.transformOrigin = 'center center';
}

// ---------------------------------------------------------------------------
// Prevent Default on Game Keys
// ---------------------------------------------------------------------------

const GAME_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyP',
  'ShiftLeft', 'ShiftRight', 'Escape', 'Tab',
]);

function preventDefaultGameKeys(e: KeyboardEvent): void {
  if (GAME_KEYS.has(e.code)) {
    e.preventDefault();
  }
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let menuState: MenuState = createMenuState();
let gameRunning = false;
let lastTime = 0;
let gameInitialized = false;
let trackingStats = {
  maxMultiplier: 1.0,
  enemiesKilled: 0,
};

// ---------------------------------------------------------------------------
// Game Engine Callbacks
// ---------------------------------------------------------------------------

const gameCallbacks: GameCallbacks = {
  onGameOver: (state: GameState) => {
    transitionToGameOver(menuState, state, trackingStats.maxMultiplier, trackingStats.enemiesKilled);
    document.body.classList.remove('gameplay-active');
    gameRunning = false;
  },

  onWaveComplete: (_waveNumber: number) => {
    // Wave complete — engine handles transition internally
  },

  onPause: () => {
    transitionToPause(menuState);
    document.body.classList.remove('gameplay-active');
  },
};

// ---------------------------------------------------------------------------
// Menu Callbacks
// ---------------------------------------------------------------------------

const menuCallbacks: MenuCallbacks = {
  onStartGame: () => {
    gameRunning = true;
    trackingStats = { maxMultiplier: 1.0, enemiesKilled: 0 };
    transitionToPlaying(menuState);
    document.body.classList.add('gameplay-active');
    startGame();
  },

  onResumeGame: () => {
    transitionToPlaying(menuState);
    document.body.classList.add('gameplay-active');
    const state = getState();
    if (state) {
      state.phase = GamePhase.Playing;
    }
  },

  onQuitToTitle: () => {
    gameRunning = false;
    transitionToTitle(menuState);
    document.body.classList.remove('gameplay-active');
    stopEngine();
    // Re-init will happen on next startGame
    gameInitialized = false;
    initGameEngine();
  },

  onSubmitScore: async (entry: ScoreEntry & { playerName: string }) => {
    try {
      const res = await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: entry.playerName,
          score: entry.score,
          wave: entry.wave,
          maxMultiplier: entry.multiplierPeak,
        }),
      });
      if (res.ok) {
        await fetchLeaderboard();
      }
    } catch (err) {
      console.error('Failed to submit score:', err);
    }
  },
};

// ---------------------------------------------------------------------------
// Leaderboard Fetching
// ---------------------------------------------------------------------------

async function fetchLeaderboard(): Promise<void> {
  menuState.leaderboardLoading = true;
  try {
    const res = await fetch('/api/leaderboard');
    if (res.ok) {
      const data = await res.json();
      menuState.leaderboardData = data.scores || data || [];
    }
  } catch (err) {
    console.error('Failed to fetch leaderboard:', err);
    menuState.leaderboardData = [];
  }
  menuState.leaderboardLoading = false;
}

// ---------------------------------------------------------------------------
// Input Handling (Menu-level)
// ---------------------------------------------------------------------------

function setupMenuInput(): void {
  window.addEventListener('keydown', (e) => {
    preventDefaultGameKeys(e);

    if (menuState.screen !== 'playing') {
      handleMenuKeyDown(menuState, e.code, menuCallbacks);
    } else {
      // In-game: engine handles pause via its own input system
      // But we also listen here for the menu overlay
      if (e.code === 'Escape' || e.code === 'KeyP') {
        const state = getState();
        if (state && state.phase === GamePhase.Playing) {
          state.phase = GamePhase.Paused;
          transitionToPause(menuState);
          document.body.classList.remove('gameplay-active');
        }
      }
    }
  });

  window.addEventListener('contextmenu', (e) => {
    if (menuState.screen === 'playing') {
      e.preventDefault();
    }
  });

  window.addEventListener('mousedown', (e) => {
    if (e.button === 1) e.preventDefault();
  });
}

// ---------------------------------------------------------------------------
// Init the game engine
// ---------------------------------------------------------------------------

function initGameEngine(): void {
  if (gameInitialized) return;
  // Reset canvas scaling for the engine (it manages its own size)
  canvas.width = GAME_WIDTH;
  canvas.height = GAME_HEIGHT;
  canvas.style.width = `${GAME_WIDTH}px`;
  canvas.style.height = `${GAME_HEIGHT}px`;

  initGame(canvas, gameCallbacks);
  gameInitialized = true;
}

// ---------------------------------------------------------------------------
// Game Loop (for menu rendering when game is paused/menu)
// ---------------------------------------------------------------------------

function gameLoop(timestamp: number): void {
  const dt = lastTime === 0 ? 16.67 : timestamp - lastTime;
  lastTime = timestamp;

  // Always update menu animations
  updateMenu(menuState, dt);

  // Track stats while playing
  if (gameRunning) {
    const state = getState();
    if (state) {
      if (state.player.multiplier > trackingStats.maxMultiplier) {
        trackingStats.maxMultiplier = state.player.multiplier;
      }
    }
  }

  // Render menu/overlay when not in pure gameplay
  if (menuState.screen !== 'playing') {
    // The engine is still rendering underneath via its own rAF loop
    // We overlay the menu on top
    renderMenu(ctx, menuState);
  }

  requestAnimationFrame(gameLoop);
}

// ---------------------------------------------------------------------------
// Initialization
// ---------------------------------------------------------------------------

async function init(): Promise<void> {
  loaderBar.style.width = '20%';

  // Step 2: Handle resize
  loaderBar.style.width = '40%';
  window.addEventListener('resize', handleResize);
  handleResize();

  // Step 3: Setup input
  loaderBar.style.width = '60%';
  setupMenuInput();

  // Step 4: Wait for fonts to load
  loaderBar.style.width = '80%';
  try {
    await document.fonts.ready;
  } catch {
    // Fonts API not supported, proceed anyway
  }

  // Step 5: Init game engine
  loaderBar.style.width = '90%';
  initGameEngine();

  // Step 6: Pre-fetch leaderboard
  loaderBar.style.width = '100%';
  fetchLeaderboard();

  // Hide loading screen
  setTimeout(() => {
    loadingScreen.classList.add('hidden');
  }, 300);

  // Start menu rendering loop
  requestAnimationFrame(gameLoop);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

init();
