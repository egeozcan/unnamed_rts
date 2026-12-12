# Vanguard and Tidebound balance

**No commander or army won every matchup.** In 528 equally weighted cross-faction games, Tidebound earned 263 points (49.8%). That includes a 53.0% tuning sample and a 46.6% holdout on unseen boards. The independent balance review moved from 8 to 8.6 to **9.0/10** after changes to Crosswind, further tests of the strongest opponents and the large-army trials.

Across all nine brackets there were **1,124 games on 562 paired boards**, 1,081 eliminations, 43 timeouts and no failures. Every commander lost a head-to-head series. Across all available games in each pairing, Engineer Conyard Rush beat Aurora Sovereign 14–6, High Tide beat Engineer 26–6, and Aurora beat High Tide 22–10 on points (21–9 outright and one timeout each won on score).

**Where to watch.** Tidebound scored 43.9% on medium and 55.7% on small in the equally weighted samples. Aurora earned 80 of 96 points against the fleet across all brackets (79–15 outright and 1–1 on score), including 23/24 on the holdout. Crosswind swept Nemesis 16–0. Large mechanized pushes are dangerous at close range. The [approach trials](#fighting-mechanized-at-different-ranges) found that a Manta and Censer group screened by Skippers can beat those pushes given room to charge. These findings cover hard AI duels. Human play, teams and large maps still need separate evaluation.

## Measurement

Hard difficulty, stock starting credits, medium resources and rocks, 40,000 ticks. On each board the opponents swap seats and the initial action priority swaps with the seat. Both command lists come from the same start-of-tick state. The medium round robin includes all 14 implementations. The small-map bracket repeats all 33 cross-faction pairs and all three Tidebound pairs. The seven-commander challenge and the Nemesis probe use additional seeds. Their results guided tuning. A final holdout repeats all 33 cross-faction pairs on two new boards per size. Keeping these samples separate avoids overweighting selected opponents.

An outright result uses the engine winner. If time expires, the higher score earns a tournament point. Ties split the point. In the tables W and L count outright outcomes only, and the next two columns count wins and losses on score. Approximate 95% intervals use the sample standard error of paired map scores, treating both games on a board as one observation. They describe these AI samples, with limited precision for individual matchups. Open skirmish play, humans, larger maps and different resource densities may produce different results.

[Game records](balance/games.csv) contain the raw winner slot, seed, turn, scores and duration. [Surviving units](balance/late-armies.csv) count appearances in snapshots at tick 10,000 and every 600 ticks thereafter. A long-lived unit can appear repeatedly. These counts describe the surviving forces. Actual spending and build orders can differ.

We ran the full round robin again after changing the maps and turn ordering. For later AI-only revisions we replayed every affected game and reused unchanged pairings after matching commanders, seats, difficulty, map size, game seed, tick cap and turn index. The commands below run the entire set directly. Each row represents a single game on the final rules. Earlier exploratory results are excluded.

## Skirmish results

In the primary bracket Tidebound took **140 of 264 points** across the 33 cross-faction pairs. It won 139 of 257 outright decisions (54.1%). Medium maps favored Vanguard and small maps favored the fleet. All three openings won against multiple opponents, and each lost at least one series. The strongest Tidebound result came from Anchorage. Its stationary line was vulnerable to Aurora and Eco Tank All In.

| Tidebound against Vanguard | Games | W | L | Score W | Score L | Draws | Points | Approx. 95% interval |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Pooled | 264 | 139 | 118 | 1 | 6 | 0 | 53.0% | 45.8–60.2% |
| Medium | 132 | 61 | 66 | 0 | 5 | 0 | 46.2% | 36.0–56.4% |
| Small | 132 | 78 | 52 | 1 | 1 | 0 | 59.8% | 49.9–69.8% |
| Crosswind | 88 | 39 | 47 | 0 | 2 | 0 | 44.3% | 31.5–57.1% |
| Anchorage | 88 | 57 | 29 | 0 | 2 | 0 | 64.8% | 53.9–75.6% |
| High Tide | 88 | 43 | 42 | 1 | 2 | 0 | 50.0% | 36.9–63.1% |

| Tidebound against Vanguard | Games | W | L | Score W | Score L | Draws | Points |
|---|---:|---:|---:|---:|---:|---:|---:|
| Seat 0 | 132 | 67 | 62 | 1 | 2 | 0 | 51.5% |
| Seat 1 | 132 | 72 | 56 | 0 | 4 | 0 | 54.5% |
| Medium 0 | 66 | 27 | 37 | 0 | 2 | 0 | 40.9% |
| Medium 1 | 66 | 34 | 29 | 0 | 3 | 0 | 51.5% |
| Small 0 | 66 | 40 | 25 | 1 | 0 | 0 | 62.1% |
| Small 1 | 66 | 38 | 27 | 0 | 1 | 0 | 57.6% |
| Crosswind Medium | 44 | 16 | 27 | 0 | 1 | 0 | 36.4% |
| Crosswind Small | 44 | 23 | 20 | 0 | 1 | 0 | 52.3% |
| Crosswind 0 | 44 | 19 | 25 | 0 | 0 | 0 | 43.2% |
| Crosswind 1 | 44 | 20 | 22 | 0 | 2 | 0 | 45.5% |
| Anchorage Medium | 44 | 25 | 17 | 0 | 2 | 0 | 56.8% |
| Anchorage Small | 44 | 32 | 12 | 0 | 0 | 0 | 72.7% |
| Anchorage 0 | 44 | 26 | 17 | 0 | 1 | 0 | 59.1% |
| Anchorage 1 | 44 | 31 | 12 | 0 | 1 | 0 | 70.5% |
| High Tide Medium | 44 | 20 | 22 | 0 | 2 | 0 | 45.5% |
| High Tide Small | 44 | 23 | 20 | 1 | 0 | 0 | 54.5% |
| High Tide 0 | 44 | 22 | 20 | 1 | 1 | 0 | 52.3% |
| High Tide 1 | 44 | 21 | 22 | 0 | 1 | 0 | 47.7% |

Each cross-faction cell shows Tidebound points out of four on medium, then four on small. Each size used two independently seeded boards with sides reversed.

| Vanguard | Crosswind | Anchorage | High Tide |
|---|---:|---:|---:|
| Classic | 0 / 1 | 3 / 4 | 0 / 2 |
| Eco Tank All In | 3 / 3 | 1 / 1 | 3 / 4 |
| Infantry Fortress | 2 / 3 | 3 / 4 | 0 / 3 |
| Genius | 2 / 2 | 3 / 4 | 1 / 2 |
| Hydra | 0 / 1 | 1 / 2 | 1 / 0 |
| Aurora Sovereign | 0 / 0 | 0 / 0 | 3 / 2 |
| Saboteur Circus | 2 / 1 | 3 / 3 | 4 / 2 |
| Sentinel Opportunist | 0 / 4 | 2 / 3 | 0 / 1 |
| Titan | 0 / 1 | 3 / 4 | 0 / 2 |
| Engineer Conyard Rush | 3 / 3 | 2 / 4 | 4 / 3 |
| Nemesis | 4 / 4 | 4 / 3 | 4 / 3 |

### Round robin standings

| Commander | W | L | Score W | Score L | Draws | Points | Worst head-to-head record |
|---|---:|---:|---:|---:|---:|---:|---|
| Aurora Sovereign | 42 | 10 | 0 | 0 | 0 | 80.8% | 0/4 vs Engineer Conyard Rush |
| Engineer Conyard Rush | 40 | 12 | 0 | 0 | 0 | 76.9% | 0/4 vs High Tide |
| Hydra | 37 | 15 | 0 | 0 | 0 | 71.2% | 1/4 vs Aurora Sovereign, Engineer Conyard Rush |
| Titan | 32 | 18 | 2 | 0 | 0 | 65.4% | 0/4 vs Aurora Sovereign, Engineer Conyard Rush |
| Anchorage | 28 | 22 | 0 | 2 | 0 | 53.8% | 0/4 vs Aurora Sovereign |
| High Tide | 25 | 25 | 0 | 2 | 0 | 48.1% | 0/4 vs Classic, Infantry Fortress, Sentinel Opportunist, Titan |
| Genius | 15 | 25 | 8 | 4 | 0 | 44.2% | 0/4 vs Aurora Sovereign, Hydra, Titan |
| Saboteur Circus | 22 | 29 | 1 | 0 | 0 | 44.2% | 0/4 vs Aurora Sovereign, High Tide |
| Nemesis | 23 | 29 | 0 | 0 | 0 | 44.2% | 0/4 vs Anchorage, Crosswind, Engineer Conyard Rush, High Tide |
| Eco Tank All In | 15 | 30 | 5 | 2 | 0 | 38.5% | 0/4 vs Aurora Sovereign, Engineer Conyard Rush, Nemesis, Titan |
| Crosswind | 20 | 31 | 0 | 1 | 0 | 38.5% | 0/4 vs Aurora Sovereign, Classic, Hydra, Sentinel Opportunist, Titan |
| Sentinel Opportunist | 10 | 27 | 9 | 6 | 0 | 36.5% | 0/4 vs Aurora Sovereign, Engineer Conyard Rush, Genius, Hydra, Nemesis, Titan |
| Classic | 13 | 28 | 4 | 7 | 0 | 32.7% | 0/4 vs Aurora Sovereign, Eco Tank All In, Engineer Conyard Rush, Genius, Hydra, Titan |
| Infantry Fortress | 9 | 30 | 4 | 9 | 0 | 25.0% | 0/4 vs Aurora Sovereign, Eco Tank All In, Engineer Conyard Rush, Genius, Hydra, Titan |

### Tidebound head to head

| First commander vs second | Games | W | L | Score W | Score L | Draws | Points |
|---|---:|---:|---:|---:|---:|---:|---:|
| Crosswind vs Anchorage | 8 | 3 | 5 | 0 | 0 | 0 | 37.5% |
| Crosswind vs High Tide | 8 | 4 | 4 | 0 | 0 | 0 | 50.0% |
| Anchorage vs High Tide | 8 | 4 | 4 | 0 | 0 | 0 | 50.0% |

### Late forces

These are the shares of sampled military value in the 264 primary cross-faction games, using list price, excluding Dredgers. The last columns count surviving unit appearances.

| Commander | Infantry | Vehicles | Air | Skipjack | Tuner | Chime | Breaker | Petrel |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Crosswind | 23.0% | 77.0% | 0.0% | 2486 | 0 | 1509 | 473 | 0 |
| Anchorage | 27.7% | 72.3% | 0.0% | 13 | 1670 | 4091 | 677 | 0 |
| High Tide | 21.7% | 47.8% | 30.5% | 7 | 0 | 786 | 1017 | 1680 |

The late samples retain distinct compositions. Crosswind fields nearly all the Skipjacks. Anchorage alone builds Tuners and fields the most Chimes. High Tide retains substantial air value and the most Breakers. Chimes appear in all three compositions once tech is available.

## Challenge against leading commanders

The follow-up bracket takes four strong Vanguard opponents and all three Tidebound commanders. Each pair plays on four new boards per size from both seats. With an intentionally stronger opponent pool, these results answer whether a front-runner still has a counter. They are reported separately from the equally weighted faction estimate.

| Commander | Games | W | L | Score W | Score L | Draws | Points | Toughest series |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Aurora Sovereign | 96 | 64 | 30 | 1 | 1 | 0 | 67.7% | 6/16 vs Engineer Conyard Rush |
| Engineer Conyard Rush | 96 | 56 | 40 | 0 | 0 | 0 | 58.3% | 3/16 vs High Tide |
| Hydra | 96 | 50 | 46 | 0 | 0 | 0 | 52.1% | 1/16 vs Engineer Conyard Rush |
| Titan | 96 | 46 | 50 | 0 | 0 | 0 | 47.9% | 1/16 vs Engineer Conyard Rush |
| Anchorage | 96 | 46 | 50 | 0 | 0 | 0 | 47.9% | 1/16 vs Aurora Sovereign |
| High Tide | 96 | 44 | 50 | 1 | 1 | 0 | 46.9% | 4/16 vs Aurora Sovereign |
| Crosswind | 96 | 28 | 68 | 0 | 0 | 0 | 29.2% | 3/16 vs Titan |

Each cell gives the row commander’s points out of eight on medium, then eight on small.

| Commander | Hydra | Aurora Sovereign | Titan | Engineer Conyard Rush | Crosswind | Anchorage | High Tide |
|---|---:|---:|---:|---:|---:|---:|---:|
| Hydra | — | 3 / 4 | 4 / 4 | 1 / 0 | 7 / 5 | 6 / 4 | 7 / 5 |
| Aurora Sovereign | 5 / 4 | — | 6 / 6 | 2 / 4 | 5 / 6 | 8 / 7 | 7 / 5 |
| Titan | 4 / 4 | 2 / 2 | — | 0 / 1 | 8 / 5 | 6 / 4 | 5 / 5 |
| Engineer Conyard Rush | 7 / 8 | 6 / 4 | 8 / 7 | — | 5 / 3 | 2 / 3 | 2 / 1 |
| Crosswind | 1 / 3 | 3 / 2 | 0 / 3 | 3 / 5 | — | 2 / 2 | 4 / 0 |
| Anchorage | 2 / 4 | 0 / 1 | 2 / 4 | 6 / 5 | 6 / 6 | — | 4 / 6 |
| High Tide | 1 / 3 | 1 / 3 | 3 / 3 | 6 / 7 | 4 / 8 | 4 / 2 | — |

| Challenge cross-faction games | Games | W | L | Score W | Score L | Draws | Tidebound points |
|---|---:|---:|---:|---:|---:|---:|---:|
| Medium | 96 | 27 | 67 | 1 | 1 | 0 | 29.2% |
| Medium · Crosswind | 32 | 7 | 25 | 0 | 0 | 0 | 21.9% |
| Medium · Anchorage | 32 | 10 | 22 | 0 | 0 | 0 | 31.2% |
| Medium · High Tide | 32 | 10 | 20 | 1 | 1 | 0 | 34.4% |
| Small | 96 | 43 | 53 | 0 | 0 | 0 | 44.8% |
| Small · Crosswind | 32 | 13 | 19 | 0 | 0 | 0 | 40.6% |
| Small · Anchorage | 32 | 14 | 18 | 0 | 0 | 0 | 43.8% |
| Small · High Tide | 32 | 16 | 16 | 0 | 0 | 0 | 50.0% |

**A cycle among the leaders** held across both map sizes combined. Engineer Conyard Rush took 10/16 from Aurora Sovereign. High Tide took 13/16 from Engineer. Aurora took 12/16 from High Tide (11–3 outright and 1–1 on score). Anchorage also took 11/16 from Engineer. Against the four selected Vanguard leaders the fleet earned 71/192 points (37.0%), including 28/96 on medium. Aurora alone earned 38/48 against the fleet (37–9 outright and 1–1 on score). The seven remaining Vanguard commanders took just 14/112 against those same leaders in the medium round robin. The gap partly reflects which opponents were chosen.

The separate Nemesis probe went 7–1 and 8–0 in High Tide's favor. One-sided matchups remain. Against High Tide, Aurora consistently performed better than Nemesis.

## Validation on unseen maps

After selecting the openings we ran all 33 cross-faction pairs again on two new boards per map size, swapping seats. Each row for an individual commander pools both sizes. All equally weighted samples combine the primary and validation games. The selected-opponent challenge and Nemesis probe are excluded.

| Tidebound against Vanguard | Games | W | L | Score W | Score L | Draws | Points | Approx. 95% interval |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Holdout | 264 | 122 | 136 | 1 | 5 | 0 | 46.6% | 39.4–53.8% |
| Holdout Medium | 132 | 54 | 72 | 1 | 5 | 0 | 41.7% | 31.2–52.2% |
| Holdout Small | 132 | 68 | 64 | 0 | 0 | 0 | 51.5% | 41.8–61.2% |
| Holdout seat 0 | 132 | 64 | 65 | 0 | 3 | 0 | 48.5% | — |
| Holdout seat 1 | 132 | 58 | 71 | 1 | 2 | 0 | 44.7% | — |
| Holdout Crosswind | 88 | 38 | 49 | 0 | 1 | 0 | 43.2% | 30.6–55.8% |
| Holdout Anchorage | 88 | 48 | 39 | 0 | 1 | 0 | 54.5% | 42.7–66.4% |
| Holdout High Tide | 88 | 36 | 48 | 1 | 3 | 0 | 42.0% | 29.3–54.8% |
| Holdout vs four leaders | 96 | 24 | 72 | 0 | 0 | 0 | 25.0% | 14.9–35.1% |
| All equally weighted | 528 | 261 | 254 | 2 | 11 | 0 | 49.8% | 44.7–54.9% |
| All Medium | 264 | 115 | 138 | 1 | 10 | 0 | 43.9% | 36.6–51.2% |
| All Small | 264 | 146 | 116 | 1 | 1 | 0 | 55.7% | 48.7–62.6% |
| All seat 0 | 264 | 131 | 127 | 1 | 5 | 0 | 50.0% | — |
| All seat 1 | 264 | 130 | 127 | 1 | 6 | 0 | 49.6% | — |
| All Crosswind | 176 | 77 | 96 | 0 | 3 | 0 | 43.8% | 34.8–52.7% |
| All Anchorage | 176 | 105 | 68 | 0 | 3 | 0 | 59.7% | 51.6–67.7% |
| All High Tide | 176 | 79 | 90 | 2 | 5 | 0 | 46.0% | 36.9–55.2% |

The holdout alone produced fewer Tidebound points than the original bracket, with a similar ordering by map size. On the combined equally weighted sample the fleet won 261 of 515 eliminations (50.7%). Timeout decisions favored Vanguard 11–2. The fleet earned 50.0% in the first seat and 49.6% in the second.

The main source of variation is the opponent. On the holdout, Tidebound earned 24 of 96 points against the four selected Vanguard leaders and 99 of 168 against the rest. A general buff would also help the fleet in already one-sided matchups. Further tuning should target the interaction between specific openings and map size, then use new validation boards.

### First seat by bracket

| First seat, both factions | Games | W | L | Score W | Score L | Draws | Points |
|---|---:|---:|---:|---:|---:|---:|---:|
| round | 364 | 161 | 170 | 15 | 18 | 0 | 48.4% |
| small | 132 | 67 | 63 | 2 | 0 | 0 | 52.3% |
| mirrors | 12 | 6 | 6 | 0 | 0 | 0 | 50.0% |
| extra | 168 | 80 | 86 | 2 | 0 | 0 | 48.8% |
| extraSmall | 168 | 78 | 90 | 0 | 0 | 0 | 46.4% |
| foil | 8 | 5 | 3 | 0 | 0 | 0 | 62.5% |
| foilSmall | 8 | 4 | 4 | 0 | 0 | 0 | 50.0% |
| holdout | 132 | 71 | 55 | 2 | 4 | 0 | 55.3% |
| holdoutSmall | 132 | 64 | 68 | 0 | 0 | 0 | 48.5% |

## Controlled economy and combat

A collector, a single dock and a 50,000-credit ore source ran for 24,000 ticks on each route. The near route at 150 world units returned 16,000 credits for Vanguard and 15,375 for Tidebound, or 96.1%. At 750 units it returned 7,500 and 6,750, or 90.0%. Both fall inside the 85–115% target. Dredgers are faster but carry 375 instead of 500, have 780 HP instead of 1,000 and cannot fire. The test isolates throughput. It excludes congestion, raids and recovery.

Each cell below is the number of Tidebound wins over five seeds from both sides. No draws occurred. The same mobile wing of three Mantas, six Needles and six Skippers started at contact with zero or full Wake, or approached from 1,050 units away. The stationary battery has three Mantas, two Needles, three Censers, a Chime and a centered Tuner. It starts 500 units away and uses Stand Ground. Compare charge within each setup. The mobile and stationary groups have different compositions.

| Vanguard opponent | Contact | Charged contact | Long approach | Hold | Charged hold |
|---|---:|---:|---:|---:|---:|
| 20 Riflemen, 9 Flamethrowers | 1 | 3 | 9 | 10 | 10 |
| 5 Light Tanks, 5 Riflemen, 4 Rockets | 4 | 7 | 0 | 0 | 0 |
| 1 Artillery, 3 Heavy Tanks, 2 Rangers | 0 | 0 | 0 | 0 | 0 |

An opening volley helped the mobile wing against light armor. The stationary group had time to fire on short-range infantry. It lost every siege trial, even with full starting charge. These controlled fights use fixed orders. They do not measure a human's ability to split targets or kite.

## Army counters

A margin is the difference between the remaining fractions of each army's starting value, weighted by surviving health. The checker counts a win toward a three-way cycle at a mean margin of +0.20 or more. A strong matchup requires a margin of at least +0.40 or at most −0.40. A narrow victory counts in the win totals even if the armies finish below these thresholds.

The [single-unit matrix](balance/units.csv) covers 27 combat types and 3,024 fights, including self-play, four seeds and swapped sides. It produced 2,931 eliminations, 53 stalemates and 40 tick limits. There were 548 three-way cycles and no universal winner. The checker raised **one warning**. Pure Veil averaged −0.73 against the roster. Veil is a dedicated anti-air and interception unit. It scored +1.00 against helicopters and −1.00 against riflemen. Its value depends on escorting units that can fight ground targets. This specialization is intentional.

A first set of ten mixed armies showed Vanguard infantry beating every tested Tidebound group. The [expanded set](balance/armies.json) adds six compositions, including a direct test of Censers screened by Skippers. The [16-army matrix](balance/mixed.csv) uses five seeds in both directions. All 1,360 fights ended in elimination, with 52 three-way cycles. Every army had at least one favorable and one unfavorable matchup at the checker's ±0.40 margin. No army beat all others.

| Winning composition | Losing composition | Wins | Mean margin |
|---|---|---:|---:|
| Crew screen | Infantry | 10/10 | +0.36 |
| Infantry | Armor | 10/10 | +0.71 |
| Armor | Crew screen | 10/10 | +0.64 |
| Raid | Helicopters | 10/10 | +0.45 |
| Helicopters | Heavy siege | 10/10 | +0.83 |

Vanguard has a clear advantage in these fixed formations. Tidebound won **211 of 640** mixed cross-faction fights (33.0%). Armor went 69–11 against the fleet. Skimmers took nine of ten against Armor. Mechanized went 65–15. Raid and Heavy siege each took six of ten against it.

### Testing larger armies

The [follow-up lineups](balance/whole.json) use exact multiples of unit cost as weights. Each spends 16,150 credits on full-health units. Counts approximate the original shares and differ with rounding. Heavy siege gained three Skippers. The test focuses on the two strongest Vanguard vehicle formations and adds infantry as a check on specialization. Six fleet groups faced these three opponents on eight new seeds from both seats. All 720 fights including same-faction games ended in elimination. See the [complete results](balance/whole.csv).

| Tidebound group | Against Armor | Against Mechanized | Against Infantry |
|---|---:|---:|---:|
| Raid | 8/16 | 1/16 | 0/16 |
| Skimmers | 16/16 | 0/16 | 0/16 |
| Heavy siege | 0/16 | 0/16 | 15/16 |
| Pikes | 16/16 | 0/16 | 0/16 |
| Breach | 16/16 | 0/16 | 0/16 |
| Crews | 16/16 | 1/16 | 0/16 |

Tidebound won 89/288 (30.9%) of this deliberately narrowed sample. Skimmers remained effective against Armor. Neither of the narrow counters to Mechanized held up at this scale. Mechanized lost 13 of 16 to Vanguard Infantry, which in turn lost 15 of 16 to Heavy siege. Armor beat Heavy siege 16–0. The checker found four cycles, no universal winner and six warnings on this subset. Raid, Mechanized and Infantry lacked a loss of at least 0.40 on average, Infantry exceeded the mean ceiling, and Pikes and Breach lacked a win of at least 0.40. A lopsided win count can still have a low margin when little survives.

These trials put both armies into a frontal fight at a distance of 700. They give no credit for denying a delivery, choosing where to fight or replacing losses. This prompted the following tests of approach distance and formation.

### Fighting Mechanized at different ranges

Mechanized has eight Light Tanks, eight Rangers, nine Rockets and 25 Riflemen. An initial search over 36 more equal-cost fleet groups at 700 units of separation found five that split a pair. They won 0, 1, 6, 4 and 6 of 16 on new seeds. The best group with Chimes won all six from the same seat. Two more suggested Chime mixes won 5/72 and 0/72 over three approach distances.

To test a broader screen, the next search included every whole-unit combination spending 16,150 with 6–13 Mantas, 7–27 Censers, 0–4 Chimes, 0–11 Skippers, 0–6 Needles and 0–3 Lancers. Three of the 215 candidates won three of four with seeds 122204 and 619034. None swept. The follow-up tested those three and the earlier two-Chime group on 12 unseen seeds (954137–954148), both ways at each distance.

Each cell gives fleet wins out of 24 at **450 / 700 / 1,050** world units. Standard sorts by range, with small random position offsets. Varied also shuffles each rank and adds up to ten units of spacing for both armies. Charged repeats the varied formations with the fleet starting at full Wake. All groups attack-move. The [864-fight breakdown](balance/mechanized.csv) includes seat splits and mean margins. No draws occurred.

| Fleet group | Standard | Varied | Charged |
|---|---:|---:|---:|
| Twin · 8 Mantas, 17 Censers, 7 Skippers, 2 Chimes | 6 / 11 / 3 | 4 / 7 / 6 | 7 / 11 / 6 |
| Lancer · 9 Mantas, 16 Censers, 6 Skippers, 1 Chime, 1 Lancer | 6 / 11 / 17 | 1 / 8 / 16 | 7 / 13 / 19 |
| Needles · 8 Mantas, 17 Censers, 9 Skippers, 1 Chime, 2 Needles | 10 / 9 / 11 | 5 / 9 / 13 | 14 / 17 / 13 |
| Screen · 11 Mantas, 13 Censers, 11 Skippers | 6 / 14 / 20 | 6 / 13 / 17 | 12 / 13 / 17 |

**Start the engagement early.** The Screen won at least one side on every long-approach seed in both standard and varied formations, including eight and five two-sided sweeps respectively. At 450 the same force lost three quarters of its uncharged fights. Precharging helped there. At 1,050 it made no difference to the win count. The Needles group also had a practical response at short range if it could charge before engaging. Individual seat effects remain large, especially for the standard formations. These results establish a way to fight a large Mechanized army and a reason to interrupt the approach.

## What changed during testing

The first Tidebound build won 23 of 24 medium-map games against four Vanguard opponents. Raising prices and limiting splash still left it at 58 of 66 on small maps. A second opening pass won 55 of 66 on medium. Match logs showed a large army arriving before many opponents finished expanding. A damaged or blocked economy also distorted the baseline. One Vanguard Harvester delivered just one load in 24,000 ticks because it never retried the only ore field.

The patches give both sides the same retry and dock reset behavior. The fleet now commits to different priorities.

* **Crosswind** opens with a factory and buys fast escorts. A pair of Skipjacks can raid immediately. The main attack needs a larger group. Crosswind buys a second refinery before a second factory when a raid is unlikely to stop deliveries. Otherwise it keeps up pressure with two factories.
* **Anchorage** buys static defenses and builds a screen around Tuners and Chimes. Attack the flank before the mortars arrive or use longer ranged artillery.
* **High Tide** builds a Tech Center and Air-Force Command before the second refinery. Early pressure interrupts expansion. Anti-air cover and mobile ground forces can split its attack.

All three hold back a guard on attack, adjust their unit mix against observed armor and air, and attempt to restore income before resuming military production. The shared counter table adds the fleet as targets, including a correction after Lancers beat the original MLRS recommendation. Existing commander implementations were held fixed.

The first full bracket, on the original diagonal starts, gave Tidebound 84 of 132 points on medium and 97 of 132 on small. High Tide won 66 of 88 outright. The first seat took 93 of the 132 small games. The board rotated 180° while both starting collectors appeared southeast of their yards and all refinery docks faced south. Across the 182 medium and 66 small boards tested, the first collector started closer to ore **every time**. Average nearest ore distances were 481 vs 653 world units on medium and 260 vs 436 on small.

Duel starts now face inward from opposite sides, with the same north–south orientation, mirrored terrain, equal initial ore access and clear spawn zones. This shortens base separation by about 29%. It changes both rushing distance and resource routes. Three to eight players keep the original layout. Wells now try a random direction first. The original implementation tried east first for every deposit. Browser and simulator share interleaved commands with deterministic priority that varies even for commanders acting every 12 or 24 ticks. Mirrored games swap seats and therefore swap which commander has priority.

A fast, sustained push against exposed collectors won 20 of 22 small games in an exploratory run. Screens now scale with the number of hulls, with an emergency allowance for nearby attackers. The Dredger still travels faster than its counterpart but needs 24 ticks to accelerate.

The corrected maps and opening changes brought the two-size result to 59.1%. High Tide still took 72.7%. Delaying its second refinery until after tech and air brought its cross-faction points to 50%. The revised bracket exposed a different problem. Crosswind lost all 16 games against the other two fleet commanders. Buying a second refinery every time improved that to 7/16 but also gave Crosswind 67/88 against Vanguard. Expanding only against a guarded single dock saved the fleet matchup but left Crosswind at 1/32 against the four leading Vanguard commanders on additional medium boards.

The final decision uses visible defenses and travel time. Crosswind expands if every visible refinery of the nearest owner has a ground-capable guard within 510 world units, or if there are at least three refineries and reaching the nearest takes over 450 ticks at top Skipjack speed. Anti-air-only escorts do not count. This kept the 7/16 fleet result, gave Crosswind 39/88 against Vanguard and improved the medium challenge to 7/32. No decision uses an opponent name or implementation.

## Reproduction

Run these commands from the project root. All JSON paths point to local reports. Each map seed and slot assignment is also in the CSV.

```sh
mkdir -p temp
nice -n 15 npm run ai:tournament -- --games-per-matchup 2 --max-ticks 40000 --seed 424242 --report temp/round.json
nice -n 15 npm run ai:tournament -- --games-per-matchup 2 --max-ticks 40000 --map-size small --seed 271828 --cross-faction --report temp/small.json
nice -n 15 npm run ai:tournament -- --games-per-matchup 2 --max-ticks 40000 --map-size small --seed 314159 --ais crosswind,anchorage,high_tide --report temp/mirrors.json
leaders=hydra,titan,engineer_conyard_rush,aurora_sovereign,crosswind,anchorage,high_tide
nice -n 15 npm run ai:tournament -- --games-per-matchup 4 --max-ticks 40000 --ais "$leaders" --seed 880301 --report temp/extra.json
nice -n 15 npm run ai:tournament -- --games-per-matchup 4 --max-ticks 40000 --ais "$leaders" --map-size small --seed 880302 --report temp/extraSmall.json
nice -n 15 npm run ai:tournament -- --games-per-matchup 4 --max-ticks 40000 --ais nemesis,high_tide --seed 881401 --report temp/foil.json
nice -n 15 npm run ai:tournament -- --games-per-matchup 4 --max-ticks 40000 --ais nemesis,high_tide --map-size small --seed 881402 --report temp/foilSmall.json
nice -n 15 npm run ai:tournament -- --games-per-matchup 2 --max-ticks 40000 --seed 515089 --cross-faction --report temp/holdout.json
nice -n 15 npm run ai:tournament -- --games-per-matchup 2 --max-ticks 40000 --seed 515090 --map-size small --cross-faction --report temp/holdoutSmall.json
nice -n 15 npx tsx src/scripts/tidebound_trials.ts --mechanized
nice -n 15 npm run balance:sim -- --matrix --budget 6000 --seed 9874 --seeds 4 --workers 3 --check --out temp/measured-matrix.json
nice -n 15 npm run balance:sim -- --comps docs/plans/balance/armies.json --budget 6000 --seed 9874 --seeds 5 --workers 3 --check --out temp/measured-armies.json
nice -n 15 npm run balance:sim -- --comps docs/plans/balance/whole.json --budget 16150 --fill floor --seed 489132 --seeds 8 --workers 2 --check --out temp/measured-whole.json
```

The default partial fill adds a final unit with proportional health when a purchase would cross the credit limit. The isolated stance experiments use whole, full-health armies of exactly 6,000 credits to avoid early repair of those fractional units.
