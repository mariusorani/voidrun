// ============================================================================
// VOIDRUN — Input Handler
// Tracks keyboard & mouse state, polled each frame by the game loop.
// ============================================================================

import type { InputState } from '../../shared/types';

// ---------------------------------------------------------------------------
// Internal state
// ---------------------------------------------------------------------------

const keys: Record<string, boolean> = {};
let mouseX = 0;
let mouseY = 0;
let mouseDown = false;
let rightMouseDown = false;
let middleMouseDown = false;

// ---------------------------------------------------------------------------
// Public InputState snapshot (updated every frame via pollInput)
// ---------------------------------------------------------------------------

const inputState: InputState = {
  moveUp: false,
  moveDown: false,
  moveLeft: false,
  moveRight: false,
  shoot: false,
  shield: false,
  dash: false,
  pause: false,
  mouseX: 0,
  mouseY: 0,
  mouseDown: false,
  rightMouseDown: false,
  middleMouseDown: false,
};

// ---------------------------------------------------------------------------
// Binding helpers
// ---------------------------------------------------------------------------

export function initInput(canvas: HTMLCanvasElement): void {
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    // Prevent default for game keys to stop browser scroll etc.
    if (
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyP'].includes(
        e.code,
      )
    ) {
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) mouseDown = true;
    if (e.button === 1) { middleMouseDown = true; e.preventDefault(); }
    if (e.button === 2) rightMouseDown = true;
  });

  canvas.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseDown = false;
    if (e.button === 1) middleMouseDown = false;
    if (e.button === 2) rightMouseDown = false;
  });

  // Disable context menu on canvas so right-click can be used for shield
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------------------------------------------------------------------------
// Poll — call once per frame to build the snapshot
// ---------------------------------------------------------------------------

export function pollInput(): InputState {
  inputState.moveUp = !!(keys['KeyW'] || keys['ArrowUp']);
  inputState.moveDown = !!(keys['KeyS'] || keys['ArrowDown']);
  inputState.moveLeft = !!(keys['KeyA'] || keys['ArrowLeft']);
  inputState.moveRight = !!(keys['KeyD'] || keys['ArrowRight']);

  inputState.shoot = !!(keys['Space'] || mouseDown);
  inputState.shield = !!(keys['ShiftLeft'] || keys['ShiftRight'] || rightMouseDown);
  inputState.dash = !!(keys['KeyE'] || middleMouseDown);
  inputState.pause = !!(keys['Escape'] || keys['KeyP']);

  inputState.mouseX = mouseX;
  inputState.mouseY = mouseY;
  inputState.mouseDown = mouseDown;
  inputState.rightMouseDown = rightMouseDown;
  inputState.middleMouseDown = middleMouseDown;

  return inputState;
}

// ---------------------------------------------------------------------------
// Utility — consume a key so it only triggers once (for toggles like Pause)
// ---------------------------------------------------------------------------

export function consumeKey(code: string): boolean {
  if (keys[code]) {
    keys[code] = false;
    return true;
  }
  return false;
}
