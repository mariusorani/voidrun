// ============================================================================
// VOIDRUN — Game Package Entry Point
// Wires engine, renderer, particle system, HUD, and input together.
// Exports a single init() function for the web app to call.
// ============================================================================

import { GameEngine } from './engine';
import { Renderer } from './render/renderer';
import type { GameState } from '../../shared/types';
import { GamePhase, EnemyType, PowerUpType } from '../../shared/types';
import { GAME_CONFIG } from '../../shared/config';

// ---------------------------------------------------------------------------
// Game instance holder
// ---------------------------------------------------------------------------

let engine: GameEngine | null = null;
let renderer: Renderer | null = null;

// ---------------------------------------------------------------------------
// Event callbacks (set by the web layer)
// ---------------------------------------------------------------------------

export interface GameCallbacks {
  onGameOver: (state: GameState) => void;
  onWaveComplete: (waveNumber: number) => void;
  onPause: () => void;
}

let callbacks: GameCallbacks | null = null;
let lastPhase: GamePhase = GamePhase.Menu;

// ---------------------------------------------------------------------------
// init() — called by web/src/app.ts
// ---------------------------------------------------------------------------

export function init(canvas: HTMLCanvasElement, cb: GameCallbacks): void {
  engine = new GameEngine(canvas);
  renderer = new Renderer(canvas);
  callbacks = cb;

  // Clear canvas fully once before the trail effect kicks in
  renderer.clearFull();

  // Wire the engine's render callback to our renderer
  engine.onRender = (state: GameState) => {
    // Detect phase transitions for effect triggers
    handlePhaseTransitions(state);
    lastPhase = state.phase;

    // Render the full frame
    renderer!.render(state);
  };

  // Start the engine loop (begins in Menu phase)
  engine.start();
}

// ---------------------------------------------------------------------------
// Phase transition detection → trigger renderer effects + callbacks
// ---------------------------------------------------------------------------

function handlePhaseTransitions(state: GameState): void {
  if (!renderer || !callbacks) return;
  const phase = state.phase;

  // Transition to GameOver
  if (phase === GamePhase.GameOver && lastPhase !== GamePhase.GameOver) {
    const isHighScore = state.score > state.highScore;
    renderer.triggerGameOver(state.elapsed, state.score, state.wave.number, isHighScore);
    renderer.triggerDamageFlash();
    callbacks.onGameOver(state);
  }

  // Transition to WaveIntro
  if (phase === GamePhase.WaveIntro && lastPhase !== GamePhase.WaveIntro) {
    renderer.triggerWaveAnnouncement(state.wave.number, state.elapsed);
    if (state.wave.isBossWave) {
      renderer.triggerBossWarning(state.elapsed);
    }
  }

  // Transition to WaveComplete
  if (phase === GamePhase.WaveComplete && lastPhase !== GamePhase.WaveComplete) {
    callbacks.onWaveComplete(state.wave.number);
  }

  // Transition to Paused
  if (phase === GamePhase.Paused && lastPhase !== GamePhase.Paused) {
    callbacks.onPause();
  }

  // Detect nuke power-up (all enemies HP set to 0 + nuke screen shake)
  if (
    state.screenShake.magnitude >= GAME_CONFIG.screenShake.nuke.magnitude &&
    state.screenShake.duration > GAME_CONFIG.screenShake.nuke.duration - 50
  ) {
    // Nuke was just activated — we only trigger once per nuke
    // This is a heuristic; the renderer flash handles the visual
  }
}

// ---------------------------------------------------------------------------
// Public API for web layer
// ---------------------------------------------------------------------------

export function startGame(): void {
  if (!engine || !renderer) return;
  renderer.resetForNewGame();
  lastPhase = GamePhase.Menu;
  engine.startGame();
}

export function getState(): GameState | null {
  return engine?.getState() ?? null;
}

export function stopEngine(): void {
  engine?.stop();
}

export function getEngine(): GameEngine | null {
  return engine;
}

// Re-export types and classes the web layer may need
export { GameEngine } from './engine';
export { Renderer } from './render/renderer';
export { GamePhase } from '../../shared/types';
export type { GameState } from '../../shared/types';
