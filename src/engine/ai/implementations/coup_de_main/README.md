# Coup de Main

An early strike that turns into a tank economy if the strike fails.

## Plan

1. **Opening.** Power, then two barracks placed as far forward as the build radius allows. Engineers and a few escorts leave while most opponents are still building their economy. Capturing the construction yard stops all further construction, so it comes first.
2. **Commit or wait.** The army attacks when `battleOdds` says it should win against every visible enemy unit plus the defences around the target. Otherwise it waits by the forward barracks. Engineers only run when the expected damage on their path is survivable.
3. **Long game.** After `STRIKE_OVER` ticks, an outmatched army falls back to its own factories, gives up outposts it cannot hold, and saves for refineries, collectors and a Tech Center. Tanks with artillery behind them replace the infantry.

## Files

| File | Purpose |
| --- | --- |
| `index.ts` | Reads the state into a `Situation`, applies the difficulty's think interval, runs the planners |
| `state.ts` | `Situation`, the few orders that persist between decisions, shared helpers |
| `economy.ts` | Build order, saving rules, troop choice, repairs |
| `placement.ts` | Building spots: forward barracks, refineries by nearby ore, the rest close to home |
| `combat.ts` | Engineers, defence, focus fire, commit and regroup |
| `odds.ts` | Lanchester battle estimate, unit value against an army, damage along a path |

## Fair play

- It issues orders only for its own units, buildings and player ID. A test checks every order in a match.
- It never reads implementation IDs or names, and has no opponent-specific branches. A test swaps the opponent's ID and expects identical orders.
- Like every built-in AI it reads enemy positions from `GameState`, filtered through `isHiddenByFog`. The engine currently keeps fog only for human players, so between AIs nothing is hidden from either side.
- It uses no difficulty bonus and draws no random numbers.

## Tuning

`reach` in `odds.ts` is fitted to `npm run balance:sim -- --matrix`. Re-check it after changing weapon ranges or damage in `rules.json`. Unit choice follows from the rules, so there is no counter table to maintain.

```bash
npm run ai:simulate -- --games 8 --ai1 coup_de_main --ai2 crosswind --max-ticks 40000 --seed 424242
npx vitest run tests/engine/ai_coup_de_main.test.ts
```
