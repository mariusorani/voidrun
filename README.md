# VOIDRUN

A fast-paced 2D arcade space shooter built and deployed with a **single Claude Code prompt** in 7 minutes using parallel AI agents.

**[Play it live](https://voidrun-demo.fly.dev/play/)**

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-E36002?logo=hono&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Fly.io](https://img.shields.io/badge/Fly.io-7B36ED?logo=fly.io&logoColor=white)

---

## How this was built

One prompt. Zero follow-ups. Claude Code read the game design document, broke the work into parallel workstreams, and spawned a team of autonomous agents:

- **Game engine agent** — Canvas renderer, physics, particle system, enemy AI, wave spawner
- **API agent** — Hono server, SQLite leaderboard, score validation
- **Frontend agent** — Vite client, menu system, HUD, retro CRT effects
- **Landing page agent** — Static HTML with Tailwind
- **Infra agent** — Dockerfile, Fly.io config, deployment

All agents worked simultaneously. 7 minutes from prompt to live deployment on Fly.io.

---

## Gameplay

Pilot a ship through endless waves of enemies. Dodge, shoot, dash, and shield your way to the top of the leaderboard.

### Controls

| Action | Primary | Alternative |
|--------|---------|-------------|
| Rotate | Mouse aim | A / D |
| Thrust | W | Arrow Up |
| Shoot | Left Click | Space |
| Shield | Right Click | Shift |
| Dash | Middle Click | E |
| Pause | Escape | P |

### Enemies

| Type | Behavior | Introduced |
|------|----------|------------|
| **Drifters** | Float toward player, split into 2 on death | Wave 1 |
| **Seekers** | Fast homing swarms of 5 | Wave 3 |
| **Orbiters** | Orbit fixed points, fire radial bullet patterns | Wave 5 |
| **Phasers** | Teleport, fire aimed shots while visible | Wave 8 |
| **Titan** (Boss) | Multi-phase boss every 5 waves | Wave 5 |

### Power-Ups

Rapid Fire, Triple Shot, Shield Recharge, Time Slow, and Nuke — dropped by enemies with a 15% chance.

### Scoring

Chain kills without taking damage to build a multiplier (up to 5x). Getting hit resets it. Compete on the global leaderboard.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Game engine | Canvas 2D, fixed 60fps timestep, circle-circle collision, spatial grid, object pools |
| Frontend | Vite + TypeScript |
| Backend | Hono (Node.js) |
| Database | better-sqlite3 |
| Styling | Tailwind CSS (landing), custom CSS (game) |
| Deployment | Docker multi-stage build, Fly.io |

---

## Project Structure

```
voidrun/
├── packages/
│   ├── shared/        # Types, config, design tokens
│   ├── game/          # Core game engine
│   │   └── src/
│   │       ├── engine.ts      # Game loop, state machine, collision
│   │       ├── player.ts      # Ship movement, actions, power-ups
│   │       ├── enemies.ts     # Enemy AI and behaviors
│   │       ├── spawner.ts     # Wave system, difficulty scaling
│   │       ├── physics.ts     # Spatial grid, collision detection
│   │       ├── input.ts       # Keyboard + mouse input
│   │       └── render/        # Renderer, HUD, particles, effects
│   ├── web/           # Vite frontend (menu, HUD, canvas setup)
│   ├── api/           # Hono API server + SQLite leaderboard
│   └── landing/       # Static landing page
├── Dockerfile         # Multi-stage build
├── fly.toml           # Fly.io deployment config
└── pnpm-workspace.yaml
```

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) >= 20
- [pnpm](https://pnpm.io/) >= 9

### Install & Run

```bash
# Clone the repo
git clone https://github.com/mariusorani/voidrun.git
cd voidrun

# Install dependencies
pnpm install

# Start all packages in dev mode (API + Vite HMR)
pnpm dev
```

The game will be available at `http://localhost:5173` (Vite dev server) and the API at `http://localhost:8080`.

### Build for Production

```bash
pnpm build
pnpm start
```

This builds the Vite frontend, then starts the Hono server serving both the API and static assets on port 8080.

### Deploy to Fly.io

```bash
fly deploy
```

Requires the [Fly CLI](https://fly.io/docs/flyctl/install/). The app uses a persistent volume at `/data` for the SQLite database.

---

## License

MIT
