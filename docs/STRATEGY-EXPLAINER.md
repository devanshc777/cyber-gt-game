# Strategy and game theory: the short version and the deep version (rules v3)

> Describes rules v3, the rework of 2026-12-30. The earlier version of this document, for rules v2, is
> [STRATEGY-EXPLAINER-v2.md](STRATEGY-EXPLAINER-v2.md).

Companion to [PROJECT-GUIDE.md](PROJECT-GUIDE.md), which has the plain-language glossary and future scope.

- **Part A** is the game on one page.
- **Part B** explains the strategy and the game theory.

Numbers are **measured** (run or solved) unless marked *Reading:*, which is an interpretation and not a run.
Sources: [GAME-SPEC.md](GAME-SPEC.md) (the rules), [report/NUMBERS.md](../report/NUMBERS.md) (4,000 games per CPU
pairing, seed 1), [INSIGHTS.md](INSIGHTS.md) (444,000 games of habit experiments), and exact solves of single
positions with the project's own solver ([solve.ts](../src/engine/solve.ts)).

---

# Part A: the game on one page

| | |
|---|---|
| **What** | A browser game: attacker against defender over one website, one night, 12 rounds, secret simultaneous moves. |
| **Live** | https://cyber-gt-game.devanshchowdhary03.workers.dev |
| **Attacker wins** | 9 files stolen. |
| **Defender wins** | The trace meter (12 on Normal) fills, or 6 AM arrives. |
| **Attacker's limit** | Trace. Every move adds the number on its card; Lay Low takes 3 off. |
| **Defender's limit** | Budget: starts at 2 (4 when you play defender on Easy or Normal), earns 1 a round, holds at most 4. |
| **Luck** | None in the rules. The two moves decide everything. Only CPU opponents draw random numbers, to choose moves. |
| **Hidden** | The defender cannot see whether the attacker is inside, or what it carries. |
| **Opponents** | Easy (random), Normal (half random, half answers your habits), Hard (equilibrium), Learned (trained by self-play). |

| Headline result | Value |
|---|---|
| Hard against Hard, attacker wins | 48.4% (caught 8.8%, held until 6 AM 42.8%) |
| Mean match length | 10.24 rounds |
| Break-ins and evictions per match | 1.86 and 0.96 |
| Best fixed attack plan against Hard | 48.75% ("scan first") |
| Best fixed defence plan against Hard | holds the attacker to 69.9% ("train, hunt if inside") |

**Five things worth knowing as a player** (from [INSIGHTS.md](INSIGHTS.md), measured against the CPUs):

1. As attacker, look at the defender's budget before you steal. Below 2, neither Encryption nor a hunt can be bought.
2. As attacker, hide while you still have room. Never hiding cost 32 points of win rate on Normal.
3. As attacker, do not always use the same door, and never rely on SQL Injection.
4. As defender, monitoring on quiet rounds was the strongest habit tested, at every level.
5. As defender, a quiet rise of 3 trace with no files gone means Brute Force got in.

---

# Part B: the deep version

## B1. The model in game-theory terms

A **finite-horizon, two-player, zero-sum stochastic game with simultaneous moves and one-sided imperfect
information**. Term by term:

- **Finite horizon:** there is a known last round, the twelfth.
- **Zero-sum:** one side winning is the other losing.
- **Stochastic game** (the textbook name for a game that moves between positions): here the moves alone pick the next
  position. There are no chance events.
- **Simultaneous:** both choose without seeing the other's choice.
- **One-sided imperfect information:** one side (the defender) does not know everything that has happened.

| Position | Range | Who sees it |
|---|---|---|
| Round | 1 to 12 | both |
| Files stolen | 0 to 9 | both |
| Trace | 0 to 12 on Normal | both |
| Budget | 0 to 4 | both |
| Place | outside or inside | attacker |
| Intel (each point adds a file to Exfiltrate) | 0 to 3 | attacker |
| Backdoor | yes or no | attacker |

A **stage game** is the one-round choice inside the longer game. Every position has its own: rows are the attacker's
legal moves (6 outside, 4 inside), columns are the defences the budget can pay for (up to 8). The number in a cell is
the attacker's chance of winning from the position that pair of moves leads to. That is what makes each round a
zero-sum matrix that can be solved on its own, once the later rounds are solved.

## B2. Three doors, three locks

There are three ways in. Each has one lock and its own prize.

| Door | Trace | Prize | Lock |
|---|---|---|---|
| Phishing | 1 | inside, +1 intel (the quiet one) | Staff Training |
| SQL Injection | 2 | inside, 1 file at once | Web Firewall |
| Brute Force | 3 | inside, +2 intel (the richest) | MFA |

**Matching pennies** is the smallest guessing game: one player wins by matching the other, the other by differing.
This is a three-way version with unequal prizes. The exact midnight values (attacker's win chance, %, Normal):

| | Staff Training | Web Firewall | MFA |
|---|---|---|---|
| Phishing | **32.96** | 60.14 | 60.14 |
| SQL Injection | 55.90 | **30.25** | 55.90 |
| Brute Force | 64.59 | 64.59 | **26.62** |

The diagonal is "you guessed their door". No **pure equilibrium** exists (no pair of fixed moves where neither side
would want to switch): whatever door is chosen, the defender wants that lock, and whatever lock is chosen, the
attacker wants another door. So both must play a **mixed strategy**, choosing at random with set odds. If these three
doors and three locks were the whole round, the odds would be attacker 36.0 / 38.2 / 25.8 and defender
37.8 / 23.5 / 38.8 (in the table's order), worth 49.88 to the attacker. Not one third each, because the prizes differ.

### The real midnight round

The attacker also has Port Scan and DoS Flood, and the defender has five more options. The full exact matrix:

| attack / defence | Training | Web FW | MFA | Network FW | Encryption | Monitoring | Hunt | Save Up |
|---|---|---|---|---|---|---|---|---|
| Phishing | 32.96 | 60.14 | 60.14 | 60.14 | 90.87 | 56.63 | 90.87 | 43.65 |
| SQL Injection | 55.90 | 30.25 | 55.90 | 55.90 | 89.12 | 50.75 | 89.12 | 39.38 |
| Brute Force | 64.59 | 64.59 | 26.62 | 64.59 | 89.01 | 57.30 | 89.01 | 50.75 |
| Port Scan | 58.29 | 58.29 | 58.29 | 32.96 | 72.28 | 53.90 | 72.28 | 46.05 |
| DoS Flood | 52.54 | 52.54 | 52.54 | 32.96 | 52.54 | 44.43 | 52.54 | 52.54 |
| Lay Low | 38.22 | 38.22 | 38.22 | 38.22 | 55.37 | 38.22 | 55.37 | 27.79 |

| Equilibrium at midnight | Odds |
|---|---|
| Attacker | DoS Flood 44.05%, Phishing 31.73%, Brute Force 22.71%, SQL Injection 1.51% |
| Defender | Save Up 41.07%, MFA 25.80%, Network Firewall 17.49%, Staff Training 15.65% |
| Value | 49.11% to the attacker |

- *Check:* against the attacker's odds, the four defences in the mix all give 49.11. Every other defence gives the
  attacker more (Monitoring 51.32, Web Firewall 57.35, Encryption or Hunt 73.54). Being indifferent between the
  moves you mix is what an equilibrium looks like.
- Encryption and Hunt are wasted outside: the attacker is not in yet, and both cost 2.
- *Reading:* Save Up is the most common defence because the budget spent at midnight is budget missing later, and the
  flood is common because it takes that budget away. SQL Injection nearly drops out because it has the lowest "got
  through" value of the three doors in most columns.

The value 49.11 counts a night that runs out with files taken as worth a sliver (0.02 times the share stolen), so
that a losing CPU still tries. The pure win chance with everything visible is 48.72%.

## B3. The inspection game inside

An **inspection game** is the classic model of an inspector deciding whether to pay for a check and a suspect
deciding whether to act. Inside the network that is: act or lie low, against hunt or save.

A real position: round 4, inside, trace 3, defender budget 2, no files, no intel, no backdoor. The solver uses only
two moves on each side (here the attacker gathers intel with Packet Sniffing before stealing):

| | Threat Hunt | Save Up |
|---|---|---|
| Packet Sniffing | 9.95 | 18.71 |
| Lay Low | 30.13 | 0.78 |

- Always hunt, and the attacker lies low (the hunt finds nothing and 2 budget is gone). Never hunt, and it sniffs.
- Equilibrium: sniff 77.0%, lie low 23.0%; hunt 47.0%, save 53.0%; value 14.59%.
- **Each side's odds come from making the other side indifferent.** The attacker's 77/23 is whatever makes Hunt and
  Save equally good for the defender; the defender's 47/53 is whatever makes Sniffing and Lay Low equally good for the
  attacker. In the formula, with cells a, b (top row) and c, d (bottom row): hunt share = (b - d) / ((b - d) + (c - a)),
  act share = (c - d) / ((c - d) + (b - a)).
- *Reading:* do not ask "which move is strongest for me?". Ask "what would my opponent like me to do often?".

The same structure with different prizes later in the night: round 6, inside, trace 6, 5 files, 1 intel, budget 2.
The attacker exfiltrates 71.2%, lies low 27.2% and plants a backdoor 1.6%; the defender saves 68.4%, hunts 16.7% and
encrypts 14.9%; value 61.35%.

The price of a hunt is not a separate term. It is inside the cells: spending 2 budget leads to a position with less
budget, and that position is worth more to the attacker.

## B4. Belief and signals

The defender cannot see the attacker's place, so it reasons from **signals**: what changes on its own screen. Trace is
public and every point has a cause, so the size of a change narrows the suspects. You always see a move you stopped, a
move made while you were Monitoring, and a flood. For a move you did not see:

| What you see | What it can have been | Where they are now |
|---|---|---|
| Trace +1, no files | Phishing or Port Scan (from outside), Packet Sniffing or Backdoor (from inside), minus whichever your lock would have stopped | unknown |
| Trace +2, 1 file | SQL Injection | inside |
| Trace +2, 2 or more files | Exfiltrate (the count is 2 plus their intel) | inside |
| Trace +3, no files | Brute Force | inside, with admin intel |
| Trace falls, or stays at 0 | Lay Low | unchanged |

So the doubt sits behind a +1 and behind a cooling trail. A hunt that says "nothing found" means outside **or** lying
low: it does not prove you are clean.

The Hard defender keeps a **Bayesian belief**: a probability for each possible hidden position (place, backdoor,
intel), updated by Bayes' rule from exactly what it saw, assuming the attacker plays mostly the equilibrium (60%) and
partly anything (40%). Measured from the opening position: after a quiet Phishing into Save Up (trace +1) it puts 79.4%
on "inside"; after a quiet Brute Force (+3) or SQL Injection (+2) it puts 100% on it. It then solves one matrix over
plans of the form "if they are outside do X, if inside do Y", weighted by the belief.

**Monitoring** is the one move that buys information. It stops nothing, shows the move and the place, and adds 2 trace.
*Reading:* its worth is mostly in what you do next, which is exactly what the solver cannot price (see B8 and B9).

## B5. Public resources: budget and trace

Both limits are visible to both sides, so they are part of the guessing.

Exact value of the opening position when one number is changed:

| Defender's starting budget | 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| Attacker's win chance | 90.9% | 62.6% | 49.1% | 37.4% | 29.4% |

| Trace limit | 10 | 12 | 14 |
|---|---|---|---|
| Attacker's win chance | 40.4% | 49.1% | 55.7% |

- **Budget** decides what is possible next round. With 0 the defender can only Save Up. With 1 it cannot hunt or
  encrypt. In the round 4 position of B3, dropping the budget from 2 to 1 raises the attacker's value from 14.59% to
  34.86%.
- **Saving at 4 wastes income,** because the budget cannot go above 4.
- **Trace** is the attacker's clock. A stopped move adds 1 and Monitoring adds 2, so the defender can push it up.
  *Reading:* budget lets the attacker time a theft, and trace lets the defender time a squeeze.

## B6. A finite horizon and backward induction

**Backward induction** means solving the last round first, then using those answers to solve the round before, back to
midnight. The solver does this for every position on Normal: 6,480 positions per round (3 places, counting "inside
with a backdoor" separately, times 9 file counts, 12 trace levels, 4 intel levels and 5 budgets), 12 rounds, a small
linear program (a standard optimisation that finds the best mix) wherever there is no pure answer. It takes under a
second.

What the clock does, exactly. An attacker still outside, with no files, no trace, and the defender on 2 budget:

| Round | 1 | 2 | 3 | 4 | 5 | 6 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|
| Attacker's win chance | 49.1% | 38.2% | 29.4% | 19.6% | 11.5% | 0.8% | 0.2% | 0.0% |

*Reading:* wasted rounds are expensive for the attacker. Five rounds spent getting nowhere is nearly the match.

In the last round the game collapses: nothing later exists, so a cautious move has no value and only stealing
matters. In the round 12 inside position (trace 3, no files) every value is near zero because 9 files are out of reach.

This exact solution assumes **everything is visible**. It is the yardstick, not a solution of the hidden game.

## B7. The opponent ladder

| Level | CPU | How it chooses | Game-theory name |
|---|---|---|---|
| Easy | Random | Any legal move | Uniform strategy |
| Normal | Half | Each round, random or the best reply to what it has seen you do, equal chance | Noisy fictitious play |
| Hard | Equilibrium | Samples this position's solved mix; the defender uses its belief | Nash (minimax) mixed strategy |
| Learned | Self-play | Trained over 60,000 games by regret matching | Regret minimisation |

**Regret** is how much better another move would have done in hindsight. Regret matching plays each move in
proportion to its accumulated positive regret. The Learned CPU uses coarse position groups, and falls back to Hard
where it has no entry.

The difficulty also changes one number: as attacker the trace limit is 14, 12, 10; as defender the starting budget is
4, 4, 2.

A pure best-reply CPU (called Greedy in the data) is not a menu level: it punishes a habit so sharply that a sensible
newcomer won less against it than against the equilibrium.

| Strong player (the Hard CPU) wins | Easy | Normal | Hard | Learned |
|---|---|---|---|---|
| as attacker | 98.95% | 87.95% | 42.28% | 65.85% |
| as defender | 95.82% | 85.47% | 51.4% | 79.1% |

## B8. Exploitability: can one fixed plan win?

**Exploitability** is how much a predictable strategy loses to an opponent that answers it. Attacker win %,
2,000 games per cell:

| Fixed attack plan | vs Greedy | vs Hard | vs Learned |
|---|---|---|---|
| scan first | 0 | 48.75 | 45.05 |
| backdoor first | 100 | 41.5 | 56.1 |
| brute, steal | 0 | 39.9 | 30.6 |
| phish, steal | 0 | 34.75 | 41.85 |
| flood only | 0 | 0 | 0 |

| Fixed defence plan | Greedy attacker | Hard attacker | Learned attacker |
|---|---|---|---|
| train, hunt if inside | 100 | 69.9 | 57.65 |
| always Monitoring | 100 | 76.9 | 42.35 |
| encrypt when you can | 100 | 89.4 | 37.3 |
| always Save Up | 100 | 99.85 | 99.45 |

No plan is safe against everyone. "Backdoor first" beats Greedy every time and Hard only 41.5% of the time. *Reading:*
"encrypt when you can" looks poor against Hard and strong against Learned, which shows the Learned attacker has a
blind spot of its own.

## B9. What hiding is, and is not, shown to be worth

| Hard against Hard, Normal | Attacker wins |
|---|---|
| Everything visible (computed exactly) | 48.72% |
| Attacker hidden from the defender (24,000 games, about 0.6 points of error) | 48.98% |

The gap is 0.26 points, smaller than the simulation error. **This does not show that hiding is worthless.** It shows
that these two CPUs do not turn it into wins:

- The Hard attacker plays the solution of the visible game. It never does anything *because* it is unseen.
- The Hard defender approximates: it keeps a belief, but values later rounds as if they will be visible, so it
  undervalues information such as Monitoring.

A sharper attacker could get more out of hiding and a sharper defender could give up less. Solving the hidden game
properly (for example with counterfactual regret minimisation, the method used in strong poker programs) is open work.

## B10. What the habit experiments say, level by level

Method: one scripted player, one habit changed, every level. Full tables and limits are in
[INSIGHTS.md](INSIGHTS.md). Win % (change from the base player).

**Attacker.** The base player picks a random door, steals whenever inside and hides with 3 trace left.

| Habit | Easy | Normal | Hard | Learned |
|---|---|---|---|---|
| Base | 96 | 50 | 23 | 41 |
| Steal only when they have under 2 budget, or behind a backdoor | 98 (+2) | 82 (+32) | 25 (+2) | 57 (+16) |
| Port Scan first, then watch the budget, phish or brute force only | 99 (+3) | 92 (+42) | 44 (+21) | 69 (+28) |
| Port Scan before going in | 97 (+1) | 62 (+12) | 43 (+20) | 55 (+14) |
| Always brute force | 95 (-1) | 44 (-6) | 33 (+9) | 56 (+15) |
| Always SQL injection | 93 (-4) | 32 (-19) | 3 (-20) | 23 (-18) |
| Hide with 5 trace left | 98 (+2) | 68 (+18) | 22 (-2) | 39 (-2) |
| Keep a backdoor planted before every steal | 97 (+1) | 67 (+17) | 24 (+1) | 48 (+7) |
| Never hide | 82 (-14) | 18 (-32) | 16 (-7) | 25 (-16) |

**Defender.** The base player locks a random door and hunts after a sure sign of a break-in.

| Habit | Easy | Normal | Hard | Learned |
|---|---|---|---|---|
| Base | 75 | 39 | 2 | 20 |
| Monitor every quiet round | 97 (+23) | 73 (+34) | 31 (+29) | 55 (+35) |
| Also treat a +3 trace as a break-in | 82 (+7) | 52 (+13) | 2 (-0) | 21 (+1) |
| Guard only Phishing and Brute Force | 78 (+4) | 49 (+10) | 4 (+2) | 33 (+14) |
| Answer a break-in with Encryption instead | 70 (-5) | 27 (-12) | 1 (-1) | 36 (+16) |
| Threat Hunt whenever affordable | 93 (+18) | 35 (-4) | 8 (+6) | 26 (+6) |
| Staff Training every round | 42 (-32) | 2 (-37) | 1 (-1) | 1 (-19) |

**Habits that help on Normal and stop helping on Hard:** waiting for the defender's budget to run down (+32 becomes
+2), hiding early (+18 becomes -2), lying low right after getting in (+16 becomes -1), planting a backdoor first (+17
becomes +1), and for the defender reading the +3 trace on its own (+13 becomes -0).

*Reading:*

- Normal answers your habits only half the time and is otherwise random, so patient play has time to pay. Hard does
  not chase habits, and its tighter numbers (trace limit 10 for your attack, 2 starting budget for your defence) leave
  less room to wait.
- The Hard column mixes a smarter opponent with harsher numbers, so these runs cannot separate the two.
- A defender's base of 2% on Hard is so low that small habits have little to add to.

## B11. Claims, and how strong each is

| Claim | Strength |
|---|---|
| The rules contain no chance; only CPUs use random numbers | Measured: 343,818 rounds re-derived from the written rules, all match ([playtest.ts](../tools/playtest.ts), 2,000 games per row) |
| The midnight round has no pure equilibrium; odds as in B2 | Measured (exact solve, checked by indifference) |
| With everything visible the match is solved exactly | Measured (backward induction) |
| Hard against Hard: attacker 48.4%, 10.24 rounds | Measured (4,000 games) |
| No tested fixed attack beats Hard more than 48.75% of the time | Measured, for the plans tested only |
| Monitoring on quiet rounds helps a simple defender at every level | Measured against these CPUs |
| Why a habit works (the readings in B2, B3, B5, B10) | Reading |
| Hiding is worth nothing | **Not shown.** The gap is below the error, and the CPUs cannot exploit hiding |
| These habits work against people | **Not shown.** No study with human players |
| The CPUs play the hidden game optimally | **Not shown,** and known to be approximate |
| The numbers reflect real incidents | **Not claimed.** They are designed for play |
