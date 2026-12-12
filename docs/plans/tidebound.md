# The Tidebound

A fleet of wind-powered salvage crews crossing a dry seabed. The old ports are gone. Crews carry their harbor with them. A Tidebound commander has a recurring choice. Take a long flank to charge the opening volley, trade that charge for field repairs, or set up a stationary flotilla and risk a siege.

## Playing the fleet

The Tidebound (`tidebound`) and Vanguard share construction, ore, power, fog and victory rules. The fleet has no MCV, rig, air-base strike, capture, hijack, obelisk or service depot. Its fragile salvage routes, finite range and dependence on its starting yard let slower armies punish it. Production follows the existing barracks, factory and air command lanes. The team color stays readable on white hulls with black keels, gold vanes and luminous turquoise glass. Each new unit gets distinct silhouettes in both renderers and a custom portrait.

| Unit and key | Credits | Role and answer |
|---|---:|---|
| Skipper · skipper | 150 | Fast sail infantry with short bursts against crews. Screens Needles, loses to armor. |
| Needle · needle | 340 | Light infantry with long-range anti-armor bolts that can also hit air. Vulnerable to Skippers, fire and screens. |
| Censer · censer | 290 | Short lob, splash against clustered light targets. Needs a screen against direct fire. |
| Tuner · tuner | 460 | Fragile infantry spotter with a tuning fork. Stand Ground turns it into a stationary beacon that recharges nearby Wake. Hunt it first. |
| Lancer · lancer | 650 | Tech infantry with a long-range single-target ambush. Low sustained output, vulnerable to fast pursuit. |
| Dredger · dredger | 1250 | Unarmed shallow-draft collector. Smaller 375-credit trips, faster travel, less armor and HP, more exposure to queues. |
| Skipjack · skipjack | 470 | Twin-hull fast escort. Can fire on the move, screens light vehicles and aircraft, weak vs heavy armor. |
| Manta · manta | 830 | Wide line skimmer for medium duels. Loses to focused anti-armor fire. |
| Veil · veil | 870 | Mobile anti-air and interception screen, missile defense against long shots. Negligible output against ground forces. |
| Breaker · breaker | 1650 | Tech breacher. Armored short-range answer to fortified lines, kited by siege or air. |
| Chime · chime | 1080 | Tech resonance mortar with a splash arc. Punishes parked groups, fragile in a dive and lacks anti-air. |
| Petrel · petrel | 1320 | Free-flying attack glider with a narrow anti-vehicle role. Cannot fight aircraft, dies to prepared AA. |

These are initial prices. Keep the 12 identities and tune stats, build priorities and costs from combat trials and whole games. Give Vanguard shared AI counter knowledge for these targets. Do not edit reference personalities.

## Four rules that fit existing orders

1. **Wake**. Combat skimmers, infantry and Petrel with a Wake rule gain charge through movement. Start empty. Gain from commanded travel after inertia, never collision displacement, teleport or time in transport. A full meter (240–540 world units depending on role) increases the next damaging projectile by a role-specific 25–70% before armor. Spend once on launch even if intercepted. No bonus to base damage afterward. Hold a screen in front of fragile targets to waste the volley. A visible meter and brief discharge cue communicate the threat.
2. **Careen**. Choosing Stand Ground reserves Wake for repairs instead of boosting shots. When stationary and missing at least 10% HP, an eligible unit spends a full charge to recover 12% of max HP capped at max. This decision is reversible before spending, has no free stance-toggle reward and uses the existing stance UI. Hold units still shoot at ordinary strength. Reposition to earn another charge or commit to a beacon. Raiders can attack elsewhere. Siege outpaces repairs.
3. **Beacon**. A stationary Tuner on Stand Ground pulses every 60 ticks, adding 10% Wake to nearby same-owner Wake units within 145 world units. Pulses use one snapshot and union recipients so overlap never stacks. Exclude dead, garrisoned and non-Wake units. Tuner has no Wake of its own. A visible radius when selected and an active marker expose the source. Formation density invites splash. Mobile wings cannot take the field with them.

4. **Homecoming**. Full Dredger deliveries bring a surge to the dock. On depositing 375 credits of ore, before AI difficulty bonuses, grant 30% Wake to the owner's eligible units within 175 units of the Dredger. Partial unload orders grant nothing. This makes the refinery a forward staging point worth defending and turns raiding a convoy into a way to interrupt a counterattack. Use tick-start positions, accumulate events on successful unload, apply the strongest source only, then clamp. Resolve all pulses at tick end so order in the entity map cannot create an early shot. No same-tick stacking with movement beyond full charge. Mark the delivering Dredger with a short expanding ring. No extra credits, no allied or enemy charge. A refinery destroyed before delivery provides no pulse.

| Wake unit | Distance | Full shot bonus | Special use |
|---|---:|---:|---|
| Skipper | 240 | 45% | Move a cheap screen across a flank |
| Needle | 330 | 30% | Save a first shot for armor |
| Censer | 310 | 25% | Force a stationary defensive group to spread |
| Lancer | 360 | 70% | Withdraw after a long, high-value opening shot |
| Skipjack | 480 | 35% | Fire on the move and circle back for another pass |
| Manta | 380 | 40% | Choose between front-line sustain and a moving duel |
| Veil | 360 | 25% | Hold a corridor against incoming air |
| Breaker | 400 | 50% | Spend on a charge or absorb damage before a repair |
| Chime | 420 | 25% | Escort a mobile Tuner to maintain siege fire |
| Petrel | 540 | 30% | Return over the docks between raids |

Limit propulsion credit to 1/120 of a meter per tick (two seconds minimum). Both shot and repair lock generation from movement for 90 ticks. Pulse charge remains available during the lock. Oscillating in place is never faster than committing to a straight run. For a 4.5-speed Skipjack the solo minimum cycle is 3.5 seconds after discharge, giving at most about 3.4% HP per second while cycling and unable to shoot charged rounds. Stand Ground is the existing hold_ground stance. Keep the Tuner lightly armed with a weak close-range signal shot so the stance buttons are accessible when selected alone. Test that button directly. Neither Tuner nor Dredger stores Wake.

Use typed optional rules, optional serialized combat fields, reducer-only effects and the existing spatial grid. No per-player global timers. Consume full charge during firing, then accrue from propulsion or spend for repairs, then resolve pulses for the following tick. Preserve ownership changes and headless parity. Respect fog and team vision. Include numeric charge and stance guidance in selection and tooltips, faction help in setup and a strategy guide with counterplay. Test timing, spending once, no stacking, friendly scope, death, transport, capture, old states, and UI cues.

## Commanders and replay tests

Register three native AI options. Crosswind pressures early with fast crews and raiders, flanks collectors and regroups for another pass. Anchorage sets a Tuner line with screening and Careen, then advances behind Chimes. High Tide invests in an extra refinery and tech, sending mixed breakthrough groups and Petrels. Each must adapt anti-air, anti-armor or splash production to observable threats, defend home, place and repair, replace lost economy, respect dummy and difficulty, use legal orders only and avoid stalled queues. Use team checks and the same reducer as the player. Keep aggression, economy timing and composition materially distinct. Verify actual openings with seeded runs, against each other and Vanguard. Exercise a nonzero human slot, observer and teams.

## Balance gate

Use equal-budget mirrored army matrices to find hard counters and circular matchups. Then run mirrored hard AI games on small and medium maps with at least two map seeds per pair, including all three Tidebound strategies and contrasting Vanguard opponents. Run the full repository round robin at 40,000 ticks. Preserve raw eliminations, draws/timeouts, score tiebreaks, seat effects and failures. Re-test on fresh seeds after tuning. Aim for 45–55% pooled cross-faction points, report splits, samples and uncertainty. Require a demonstrated losing matchup for each leading strategy, viable wins for each fleet opening and no all-winning composition. Probe any apparent sweep with more seeds. Score tiebreaks alone cannot establish balance. Get independent review of the evidence and iterate. No claim of solved play or human competitive parity.

## Additional experiments after design review

* Compare the 375-capacity Dredger at speed 2.0 to the 500-capacity Harvester at speed 1.5. Run repeated near and far routes with the same single refinery and ore supply. The smaller load takes exactly 15 scoops. Target 85–115% of Vanguard income on typical routes, with throughput and risk recorded separately. Check explicit partial unload, no charge while carried and hijacked collector allegiance.
* Run controlled reducer scenarios with zero starting Wake at contact, a long charged approach, and a Tuner line on Stand Ground. Compare against mobile counters and siege. Check repeated repair/volley rates and back-and-forth motion, stockpiling, no stacking, and interrupted pulses. Ordinary attack-move matrix results cover mobile fighting only.
* For each opening publish outright wins, losses, draws and score decisions, split maps and seats, investigate any pattern hidden by the pooled result. Test all three against each other and at least three contrasting Vanguard strategies on independent paired seeds after tuning. Probe near-universal leaders with more games even if one rare loss breaks a sweep. A good pooled result cannot excuse a winless or uncounterable opening.

Use normalized [0,1] charge and snap within 1e-9 of full. Regression tests require exactly 10 beacon pulses or 120 capped movement ticks. An idle, unassisted unit never charges. Verify discharge after both routes and no double benefit when switching stances. A delivered load and a beacon in the same tick add 0.30 total.

Expand a matchup that sweeps all four initial games on either map for a leading strategy, or where a leader exceeds 70% across opponents, by at least four new mirrored pairs against plausible counters. Record late surviving force or cumulative builds by unit key as well as outcomes, compare lane spend and signature unit usage past tick 10,000 across all three openings. Investigate convergence or a zero-use signature unit and change the strategy if needed. If either map is outside 35–65% cross-faction points, expand that map separately and report it. Split outright eliminations from timeout scores even in the final evaluation.

## Design review and implementation

The first independent design review scored 7.25/10. After adding measured routes, stance trials, composition sampling and fresh-seed checks the reviewer scored the revised plan 9.1/10. Technical balance, creativity and replayability each scored 9. Quality and experiment design each scored 9.5.

The tables above preserve the proposal. Early tournament results raised Skipper to 170, Needle to 370, Censer to 320, Dredger to 1450, Skipjack to 525, Manta to 920 and Breaker to 1750 credits. Dredger speed is 1.65 with 24 ticks of acceleration. Censer and Chime splash radii are 38 and 66. All twelve units retain their original roles. The [balance report](faction-balance.md) documents the AI openings, measured results and remaining risks.
