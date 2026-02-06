// ============================================================================
// VOIDRUN — Physics: Collision, Screen Wrapping & Spatial Hash Grid
// ============================================================================

import type { Entity, Vector2D } from '../../shared/types';
import { GAME_CONFIG } from '../../shared/config';

const { width: W, height: H } = GAME_CONFIG.canvas;

// ---------------------------------------------------------------------------
// Vector helpers
// ---------------------------------------------------------------------------

export function vec(x: number, y: number): Vector2D {
  return { x, y };
}

export function vecAdd(a: Vector2D, b: Vector2D): Vector2D {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function vecSub(a: Vector2D, b: Vector2D): Vector2D {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function vecScale(v: Vector2D, s: number): Vector2D {
  return { x: v.x * s, y: v.y * s };
}

export function vecLen(v: Vector2D): number {
  return Math.sqrt(v.x * v.x + v.y * v.y);
}

export function vecNorm(v: Vector2D): Vector2D {
  const l = vecLen(v);
  return l === 0 ? { x: 0, y: 0 } : { x: v.x / l, y: v.y / l };
}

export function vecDist(a: Vector2D, b: Vector2D): number {
  return vecLen(vecSub(a, b));
}

export function vecDot(a: Vector2D, b: Vector2D): number {
  return a.x * b.x + a.y * b.y;
}

export function vecFromAngle(angle: number): Vector2D {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

// ---------------------------------------------------------------------------
// Circle-circle collision
// ---------------------------------------------------------------------------

export function circlesOverlap(a: Entity, b: Entity): boolean {
  const dx = a.position.x - b.position.x;
  const dy = a.position.y - b.position.y;
  const rr = a.radius + b.radius;
  return dx * dx + dy * dy < rr * rr;
}

/** Returns a collision-response push vector for `a` away from `b`. */
export function collisionResponse(a: Entity, b: Entity): Vector2D {
  const diff = vecSub(a.position, b.position);
  const dist = vecLen(diff);
  if (dist === 0) return { x: 1, y: 0 }; // degenerate case
  const overlap = a.radius + b.radius - dist;
  if (overlap <= 0) return { x: 0, y: 0 };
  const normal = vecScale(diff, 1 / dist);
  return vecScale(normal, overlap * 0.5);
}

/** Apply a knockback impulse to an entity. */
export function applyKnockback(
  entity: Entity,
  fromPosition: Vector2D,
  magnitude: number,
): void {
  const dir = vecNorm(vecSub(entity.position, fromPosition));
  entity.velocity.x += dir.x * magnitude;
  entity.velocity.y += dir.y * magnitude;
}

// ---------------------------------------------------------------------------
// Screen wrapping
// ---------------------------------------------------------------------------

const WRAP_BUFFER = 20; // pixels beyond edge before wrapping

export function wrapPosition(pos: Vector2D): void {
  if (pos.x < -WRAP_BUFFER) pos.x += W + WRAP_BUFFER * 2;
  else if (pos.x > W + WRAP_BUFFER) pos.x -= W + WRAP_BUFFER * 2;
  if (pos.y < -WRAP_BUFFER) pos.y += H + WRAP_BUFFER * 2;
  else if (pos.y > H + WRAP_BUFFER) pos.y -= H + WRAP_BUFFER * 2;
}

/** Clamp position inside the screen (for Titan boss — cannot be pushed off). */
export function clampPosition(pos: Vector2D, radius: number): void {
  pos.x = Math.max(radius, Math.min(W - radius, pos.x));
  pos.y = Math.max(radius, Math.min(H - radius, pos.y));
}

// ---------------------------------------------------------------------------
// Spatial Hash Grid — O(n) broad-phase collision detection
// ---------------------------------------------------------------------------

const CELL_SIZE = 80; // roughly the largest entity diameter
const COLS = Math.ceil(W / CELL_SIZE);
const ROWS = Math.ceil(H / CELL_SIZE);

export class SpatialGrid {
  private cells: Entity[][] = [];

  constructor() {
    this.clear();
  }

  clear(): void {
    const total = COLS * ROWS;
    if (this.cells.length !== total) {
      this.cells = new Array(total);
      for (let i = 0; i < total; i++) this.cells[i] = [];
    } else {
      for (let i = 0; i < total; i++) this.cells[i].length = 0;
    }
  }

  private cellIndex(x: number, y: number): number {
    const col = Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL_SIZE)));
    const row = Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL_SIZE)));
    return row * COLS + col;
  }

  insert(entity: Entity): void {
    // Insert into all cells the entity's bounding box overlaps
    const minCol = Math.max(0, Math.floor((entity.position.x - entity.radius) / CELL_SIZE));
    const maxCol = Math.min(COLS - 1, Math.floor((entity.position.x + entity.radius) / CELL_SIZE));
    const minRow = Math.max(0, Math.floor((entity.position.y - entity.radius) / CELL_SIZE));
    const maxRow = Math.min(ROWS - 1, Math.floor((entity.position.y + entity.radius) / CELL_SIZE));

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        this.cells[r * COLS + c].push(entity);
      }
    }
  }

  /** Return potential collision candidates for a given entity. */
  query(entity: Entity): Entity[] {
    const seen = new Set<string>();
    const result: Entity[] = [];

    const minCol = Math.max(0, Math.floor((entity.position.x - entity.radius) / CELL_SIZE));
    const maxCol = Math.min(COLS - 1, Math.floor((entity.position.x + entity.radius) / CELL_SIZE));
    const minRow = Math.max(0, Math.floor((entity.position.y - entity.radius) / CELL_SIZE));
    const maxRow = Math.min(ROWS - 1, Math.floor((entity.position.y + entity.radius) / CELL_SIZE));

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const cell = this.cells[r * COLS + c];
        for (let i = 0; i < cell.length; i++) {
          const other = cell[i];
          if (other.id !== entity.id && !seen.has(other.id)) {
            seen.add(other.id);
            result.push(other);
          }
        }
      }
    }
    return result;
  }
}
