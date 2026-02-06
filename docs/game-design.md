# VOIDRUN — Game Design Document

## Overview

VOIDRUN is a fast-paced 2D arcade space shooter set in an abstract void. The player pilots a nimble ship through endless waves of increasingly dangerous enemies, collecting energy orbs, chaining kills for score multipliers, and fighting to survive as long as possible. The aesthetic is retro-futuristic with CRT effects, neon colors, and particle-heavy visuals.

**Genre:** Top-down arcade shooter / bullet hell lite
**Platform:** Web (Canvas 2D)
**Resolution:** 1200×800
**Target FPS:** 60

---

## Core Loop

1. **Survive** — Navigate the void, avoid enemy projectiles and collisions
2. **Destroy** — Shoot enemies using primary fire, dash through danger, use shield to absorb hits
3. **Collect** — Defeated enemies drop energy orbs (score) and occasionally power-ups
4. **Chain** — Kill enemies without taking damage to build a score multiplier
5. **Advance** — Each wave introduces more and tougher enemies; boss every 5 waves
6. **Repeat** — Endless play until death; compete for high scores on leaderboard

---

## Player Ship

### Movement
- **360° rotation** — Ship rotates to face the mouse cursor (or rotates with A/D keys)
- **Thrust** — W key or Up arrow applies forward thrust in the direction the ship faces
- **Friction** — Ship decelerates gradually when not thrusting (friction coefficient 0.97)
- **Max speed** — 4 units/frame
- **Wrapping** — Player wraps around screen edges (toroidal topology)

### Actions

| Action | Input | Details |
|--------|-------|---------|
| **Shoot** | Left click / Space | Fires a bullet in the facing direction. Fire rate: 150ms cooldown. Bullet speed: 8 units/frame. Bullet lifetime: 90 frames (1.5s). |
| **Shield** | Right click / Shift | Activates a circular shield absorbing all damage for 0.5s. 3 charges max, each recharges independently over 10 seconds. Visual: pulsing cyan ring. |
| **Dash** | Middle click / E | Instant teleport 120 units in facing direction. Player is invulnerable during dash. Cooldown: 2 seconds. Visual: afterimage trail. |

### Health
- Player has **1 HP** — any unshielded hit is instant death
- Shield absorbs hits without consuming HP
- Collision with enemies = death (unless shielded or dashing)

---

## Enemies

### 1. Drifters
- **Behavior:** Float toward the player at slow speed with slight random drift
- **Speed:** 1.0 units/frame
- **HP:** 1
- **Size:** 24px radius
- **Score:** 10 points
- **Special:** On destruction, splits into 2 Mini-Drifters (speed 1.5, HP 1, size 12px, score 5 pts). Mini-Drifters do NOT split further.
- **Spawn weight:** High early, decreases later
- **Color:** Magenta (#ff2d78)
- **Introduction:** Wave 1

### 2. Seekers
- **Behavior:** Fast homing missiles that aggressively track the player
- **Speed:** 3.5 units/frame
- **HP:** 1
- **Size:** 10px radius
- **Score:** 15 points
- **Special:** Always spawn in swarms of 5. Have limited turning radius (max turn rate: 3°/frame). Self-destruct after 5 seconds if they haven't hit anything.
- **Spawn weight:** Medium, increases with waves
- **Color:** Bright magenta-red (#ff1a5e)
- **Introduction:** Wave 3

### 3. Orbiters
- **Behavior:** Orbit around a fixed anchor point in the arena. Anchor is chosen randomly on spawn.
- **Speed:** 2.0 units/frame (orbital velocity)
- **HP:** 3
- **Size:** 18px radius
- **Orbit radius:** 80-150px (randomized)
- **Score:** 30 points
- **Special:** Fire 8 radial bullets every 3 seconds (evenly spaced 45° apart). Bullets travel at speed 3.0.
- **Spawn weight:** Low early, increases mid-game
- **Color:** Deep pink (#ff0066)
- **Introduction:** Wave 5

### 4. Phasers
- **Behavior:** Teleport to random positions. Visible for 2 seconds, then invisible for 1 second, then teleport to new location and repeat.
- **Speed:** 0 (stationary between teleports)
- **HP:** 2
- **Size:** 16px radius
- **Score:** 50 points
- **Special:** Fire 3 aimed bullets at player immediately upon appearing. Can only be damaged while visible. Visual: glitch/static effect during phase transition.
- **Spawn weight:** Low, increases in late waves
- **Color:** Flickering magenta with static (#ff2d78 with noise overlay)
- **Introduction:** Wave 8

### 5. Titan (Boss)
- **Behavior:** Appears every 5 waves. Slow-moving, massive enemy with multi-phase attack pattern.
- **Speed:** 0.5 units/frame
- **HP:** 50 + (wave_number × 10)
- **Size:** 60px radius
- **Score:** 100 points base × current wave number
- **Phases:**
  - **Phase 1 (100%-60% HP):** Fires spiral bullet patterns (2 arms, rotating). Spawns 2 Drifters every 5 seconds.
  - **Phase 2 (60%-30% HP):** Switches to aimed burst fire (5 bullets in a spread every 2 seconds). Movement speed increases to 1.0. Spawns Seekers (swarm of 5) every 8 seconds.
  - **Phase 3 (<30% HP):** Enraged — fires both spiral AND aimed patterns simultaneously. Spawns 1 Phaser every 6 seconds. Flashes red, screen shake intensifies.
- **Special:** Cannot be pushed off-screen. Has a health bar displayed above it.
- **Color:** Dark crimson core (#cc0044) with magenta (#ff2d78) glow
- **Introduction:** Wave 5

---

## Power-Ups

Power-ups drop from defeated enemies with a **15% chance** per kill. Only one power-up type drops at a time (random selection weighted equally). Power-ups float in place with a gentle bob animation and auto-collect when the player is within 40px. Power-ups despawn after 10 seconds if not collected.

| Power-Up | Duration | Effect | Visual |
|----------|----------|--------|--------|
| **Rapid Fire** | 8 seconds | Fire rate reduced to 50ms (3× faster) | Cyan pulsing icon, player bullets turn cyan |
| **Triple Shot** | 8 seconds | Fires 3 bullets in a 15° spread | Green triple-arrow icon, green bullet tint |
| **Shield Recharge** | Instant | Restores all 3 shield charges | Blue shield icon with + symbol |
| **Time Slow** | 5 seconds | All enemies and enemy bullets move at 30% speed. Player unaffected. | Purple clock icon, screen gets slight purple tint |
| **Nuke** | Instant | Destroys all enemies on screen. Triggers massive screen-wide explosion. Awards score for all killed enemies (with current multiplier). | Red skull icon, white flash on activation |

### Power-Up Stacking
- Rapid Fire + Triple Shot can stack (fast triple shots)
- Collecting the same power-up while active refreshes the duration
- Shield Recharge and Nuke are instant, no stacking needed
- Time Slow does not stack; refreshes duration

---

## Scoring System

### Base Points
| Enemy | Points |
|-------|--------|
| Mini-Drifter | 5 |
| Drifter | 10 |
| Seeker | 15 |
| Orbiter | 30 |
| Phaser | 50 |
| Titan | 100 × wave_number |

### Score Multiplier
- Starts at **1.0×**
- Increases by **+0.1×** per enemy kill (including split Mini-Drifters)
- Maximum multiplier: **5.0×**
- **Resets to 1.0×** when the player takes a hit (shield absorb counts as a hit for multiplier purposes)
- Displayed prominently in HUD with color gradient (white → yellow → orange → red as multiplier increases)

### Final Score
`points_earned = base_enemy_score × current_multiplier`

All points are floored to integers.

---

## Wave System

### Structure
- Waves are **endless** — the game continues until the player dies
- Between waves: 3-second countdown with "WAVE X" announcement
- During a wave: all enemies for that wave spawn over a 2-second stagger period
- Wave completes when all enemies in the wave are destroyed
- Short 2-second breather between waves

### Enemy Count
- **Base enemies per wave:** 5
- **Additional per wave:** +3 (so wave 1 = 5, wave 2 = 8, wave 3 = 11, etc.)
- **Boss waves (every 5):** Normal enemy count + 1 Titan

### Enemy Type Introduction
| Wave | Enemies Available |
|------|-------------------|
| 1-2 | Drifters only |
| 3-4 | Drifters, Seekers |
| 5-7 | Drifters, Seekers, Orbiters, + first Titan |
| 8-9 | All types including Phasers |
| 10+ | All types, Titan every 5 waves, scaling difficulty |

### Difficulty Scaling (per wave beyond 10)
- Enemy speed: +2% per wave
- Enemy bullet speed: +1.5% per wave
- Spawn stagger time decreases by 50ms per wave (min 500ms)
- Power-up drop chance decreases by 0.5% per wave (min 5%)

---

## Particle System

### Explosion Particles (Enemy Death)
- **Count:** 20 particles per explosion
- **Lifetime:** 300ms
- **Spread:** Radial (360°), random velocity 2-6 units/frame
- **Size:** 2-5px, shrinking over lifetime
- **Color:** Enemy color → amber (#ffa600) → fade to transparent
- **Gravity:** None (space)

### Player Thrust Trail
- **Count:** 5 particles per frame while thrusting
- **Lifetime:** 200ms
- **Spread:** Backward cone (±20° from opposite of facing direction)
- **Velocity:** 1-3 units/frame
- **Size:** 2-4px, shrinking
- **Color:** Cyan (#00fff2) → transparent

### Bullet Trails
- **Player bullets:** 2 particles per frame per bullet, tiny (1-2px), cyan, 100ms lifetime
- **Enemy bullets:** 2 particles per frame per bullet, tiny (1-2px), magenta, 100ms lifetime

### Energy Orb Glow
- **Ambient particles:** 3 particles per frame around each uncollected orb
- **Size:** 1-3px
- **Color:** Acid green (#39ff14) with varying opacity
- **Behavior:** Orbit the orb in a small radius (8px), fade in and out

### Screen Shake
- **On player hit (shield):** 4px magnitude, 200ms duration
- **On player death:** 12px magnitude, 500ms duration
- **On Titan phase change:** 6px magnitude, 300ms duration
- **On Nuke activation:** 10px magnitude, 400ms duration
- **Implementation:** Random offset applied to camera/canvas translation each frame, decaying linearly

### Dash Afterimage
- **Count:** 5 ghost images along dash path
- **Lifetime:** 300ms
- **Opacity:** 0.6 → 0 fade
- **Color:** Cyan tint

---

## HUD / UI

### In-Game HUD
- **Top-left:** Score (large), Multiplier (with color indicator)
- **Top-right:** Wave number, Enemy count remaining
- **Bottom-left:** Shield charges (3 diamond icons, filled/empty)
- **Bottom-center:** Dash cooldown (circular progress indicator)
- **Bottom-right:** Active power-up timers (icon + remaining time bar)
- **Boss health bar:** Centered top, only visible during boss waves

### Menus
- **Title Screen:** "VOIDRUN" logo (Orbitron font, cyan glow), "PRESS START" prompt, animated star field background
- **Game Over:** Final score, wave reached, "NEW HIGH SCORE" if applicable, leaderboard top 10, "PLAY AGAIN" button
- **Pause:** Overlay with reduced opacity, "PAUSED" text, resume/quit options

### Font Usage
- **HUD elements:** "Press Start 2P" (pixel font) — scores, wave counter, timers
- **Menu titles:** "Orbitron" (sci-fi font) — game title, menu headers
- **Body text:** "Orbitron" at smaller size — descriptions, leaderboard entries

---

## Visual Style

### Color Palette
| Element | Color | Hex |
|---------|-------|-----|
| Background | Void Black | #0a0a0f |
| Player / UI accents | Electric Cyan | #00fff2 |
| Enemies | Hot Magenta | #ff2d78 |
| Power-ups | Acid Green | #39ff14 |
| Bullets (player) | White-Blue | #d4f0ff |
| Explosions / Warnings | Amber | #ffa600 |

### CRT Effect
- **Scanlines:** Horizontal lines at 2px intervals, opacity 0.08, overlaid on entire canvas
- **Vignette:** Radial gradient darkening edges, strength 0.3 (30% darker at corners)
- **Chromatic aberration:** RGB channel offset of 1.5px (red left, blue right) — applied as post-process
- **Screen curvature:** Achieved via CSS `border-radius` on canvas container + subtle `perspective` transform
- **Flicker:** Subtle brightness oscillation (±2%) at ~30Hz for authentic CRT feel

---

## Controls

### Keyboard + Mouse (Primary)
| Action | Primary | Alternative |
|--------|---------|-------------|
| Rotate | Mouse aim | A/D keys |
| Thrust | W | Up Arrow |
| Shoot | Left Click | Space |
| Shield | Right Click | Shift |
| Dash | Middle Click | E |
| Pause | Escape | P |

### Input Handling
- All inputs tracked via `InputState` — keys/buttons currently pressed
- Mouse position tracked continuously for ship rotation
- Inputs are polled each frame (not event-driven for gameplay actions)
- Menu navigation is event-driven (click/keyboard)

---

## Audio Design (Future)

Audio is out of scope for the initial implementation but the design supports:
- Pulsing synthwave background track
- Distinct SFX: shoot, shield activate, dash whoosh, enemy explosion (varies by type), power-up collect, multiplier milestone (2×, 3×, 4×, 5×), boss phase transition, player death
- All SFX should be short, punchy, electronic/synth

---

## Technical Notes

- **Rendering:** Canvas 2D API, double-buffered
- **Game loop:** Fixed timestep at 60fps (16.67ms per frame), with interpolation for rendering
- **Collision detection:** Circle-circle for all entities (simple, fast, sufficient for this game)
- **Entity management:** Object pools for bullets and particles to minimize GC pressure
- **State management:** Single `GameState` object passed through update/render pipeline
- **Leaderboard:** Local storage for offline, Firebase/Supabase for online persistence
