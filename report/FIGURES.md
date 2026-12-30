# Report figures

PNG, 3x scale, game palette (warm = attacker side, blue-green = defender side). Regenerate: `npm run dev`, open
the analysis page, press **EXPORT FIGURES**. On the dev server the files land here; on the deployed site they
download. Figures with pickers are exported with the pickers as they stand (the settings in the table are the
page's defaults). Every simulated number is in [NUMBERS.md](NUMBERS.md). Rules v3, Normal settings unless said.

| File | What it shows |
|---|---|
| `fig-02_three_doors-a.png` | The opening round (round 1, trace 0, defender budget 2): attacker's win chance in % for every pair of moves, solved exactly. No pair is stable. |
| `fig-02_three_doors-b.png` | Midnight: the attacker's equilibrium mix (DoS Flood 44%, Phishing 32%, Brute Force 23%, SQL Injection 2%). |
| `fig-02_three_doors-c.png` | Midnight: the defender's equilibrium mix (Save Up 41%, MFA 26%, Network Firewall 17%, Staff Training 16%; no Web Firewall). |
| `fig-03_steal_or_hide-a.png` | Inside the network (round 4, trace 3, budget 2, no files, no backdoor): win chance for every pair of moves. |
| `fig-03_steal_or_hide-b.png` | Inside, round 4, trace 3, defender budget 2: the attacker's mix (Packet Sniffing 77%, Lay Low 23%). |
| `fig-03_steal_or_hide-c.png` | The same position: the defender's mix (Save Up 53%, Threat Hunt 47%). |
| `fig-04_win_chance.png` | Attacker's win chance by round (columns) and trace (rows), inside with 3 files, defender budget 2. "<2" is next to no chance. |
| `fig-05_what_hiding_is_worth.png` | Attacker win rate with everything visible (exact) against the attacker hidden (simulated, Hard vs Hard). |
| `fig-06_cpu_vs_cpu.png` | Attacker win % for every CPU pairing. |
| `fig-07_difficulty_ladder.png` | Win % for a strong player (the Hard CPU) at each level, as attacker and as defender. |
| `fig-08_hard_vs_hard-a.png` | Hard vs Hard outcomes: files stolen, caught, held until 6 AM. |
| `fig-08_hard_vs_hard-b.png` | Hard vs Hard: how many rounds a match lasts. |
| `fig-09a_attacker_moves.png` | Share of rounds for each attacker move in Hard vs Hard. |
| `fig-09b_defender_moves.png` | Share of rounds for each defender move in Hard vs Hard. |
| `fig-10_fixed_plans-a.png` | Fixed attack plans against each adaptive defender CPU (attacker win %): none reaches 50% against Hard. |
| `fig-10_fixed_plans-b.png` | Fixed defence plans against each adaptive attacker CPU (attacker win %): the best holds Hard to 70%. |
| `fig-11_learned_policy-a.png` | Learned attacker, inside with plenty of trace left, early: its mix. |
| `fig-11_learned_policy-b.png` | Learned defender, attacker probably inside, early: its mix. |

In the data the CPUs are `random` (Easy), `half` (Normal), `nash` (Hard) and `trained` (Learned). `greedy` is a study-only
opponent, not a level.
