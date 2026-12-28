# Skyharp

A browser arcade game for phones. Shoot through a floating ring. Every make leaves a glowing string in the sky, and your next shot plays it. Race the clock, or see how far five balls take you.

This is an early prototype.

## Run it

Needs Node 22.18 or newer.

```
npm install
npm run dev
```

Vite prints a local address, and a network address for a phone on the same Wi-Fi.

| Command | Does |
| --- | --- |
| `npm test` | Checks the rules |
| `npm run build` | Checks types and builds to `dist/` |
| `npm run balance` | Compares all balls using simulated players |

Add `?tune` to the address for feel settings, `?all` for all 67 balls, or `?webgl` for the older graphics path.

## Documents

- [Project status](docs/PROJECT_STATUS.md): what works and what is untested
- [Game design](docs/GAME_DESIGN_DOCUMENT.md) and [balls](docs/BALLS.md)
- [Art direction](docs/ART_DIRECTION.md)
- [Architecture](docs/TECHNICAL_ARCHITECTURE.md) and [performance budget](docs/PERFORMANCE_BUDGET.md)
- [Phone testing](docs/MOBILE_TESTING.md) and [deployment](docs/DEPLOYMENT.md)
- [Decisions](docs/DECISIONS.md) and [roadmap](docs/DEVELOPMENT_ROADMAP.md)
