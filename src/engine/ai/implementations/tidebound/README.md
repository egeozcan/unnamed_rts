# Tidebound commanders

Each commander is registered separately in `../../registry.ts`. Crosswind is the default for a Tidebound player with no matching selection.

- **Crosswind** rushes a factory with a small Skipper screen. When every visible dock is guarded or the nearest enemy has three or more distant refineries, it funds a second refinery before the next factory to sustain the attack. A separate Skipjack wing approaches the nearest enemy ore route from the side, targets a collector and returns to the rally point.
- **Anchorage** opens with a refinery, barracks and turret. Its first Tuner follows the leading Chime once the group commits. A second Tuner covers the base. Damaged units can stop and spend a full charge on Careen.
- **High Tide** rushes a Tech Center and Air-Force Command before its second refinery. It saves for Petrels and balances them with Breakers.

`index.ts` builds a team-aware view of the current entities. Each implementation stores its own orders per player and clears them through the registry reset hook. Raid members are selected from living, owned, untransported units on every decision. The reducer controls production, movement, mining and all Wake effects.

`economy.ts` uses the shared production checks and building placement logic. The build orders count surviving structures so lost infrastructure is replaced. Production weights respond to the observed enemy army, with a credit reserve for expensive units when needed. `combat.ts` handles threats, movement and stances.

Run `npx vitest run tests/engine/ai_tidebound.test.ts` for opening, ownership, economy and tactical regressions.
