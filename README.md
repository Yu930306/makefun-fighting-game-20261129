# makefun-fighting-game-20261129

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Yu930306/makefun-fighting-game-20261129/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Yu930306/makefun-fighting-game-20261129/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

Ember Clash — a two-player fighting game: Ember (crimson fire) vs Tide (teal water) fight one round in a dusk arena. Health bars, a 60-second timer, meter bars, hit sparks, hitstop, a K.O. banner and a winner screen with rematch. Pure static files, no network, no libraries — open it in a desktop browser and play.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080.

## Controls

- P1 (Ember): A/D move, W jump, S block, F punch, G kick, H special (full meter fires a fireball)
- P2 (Tide): ←/→ move, ↑ jump, ↓ block, , punch, . kick, / special
- Space starts, R rematches; the on-screen START and REMATCH buttons are clickable too

One round, first to zero health loses. Punch is fast (7 damage, 82 range) for close pressure; kick reaches further (8 damage, 118 range) but recovers slowly, so a whiffed kick is punished. Blocking cuts a hit to 1 chip damage. Landing hits builds meter; a full meter fires a special fireball for 12 damage at range.

---

<sub>Entered on [make.fun](https://make.fun/?ref=eager-marten-54-8495&utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
