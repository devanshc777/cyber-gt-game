# ATTACKER // DEFENDER: the whole project, explained (rules v3)

> The earlier guide, for rules v2, is [PROJECT-GUIDE-v2.md](PROJECT-GUIDE-v2.md). Strategy and game theory in depth:
> [STRATEGY-EXPLAINER.md](STRATEGY-EXPLAINER.md).

A plain-language guide: the security ideas the game is built on, the game theory behind it, what was built and
measured, and where it may go next.

- **Where it stands:** it began as a course project for CSE3145 Game Theory, by Devansh. That project is finished and
  was marked well. It is now becoming a game for general players.
- **Play it:** https://cyber-gt-game.devanshchowdhary03.workers.dev
- **Rules:** [GAME-SPEC.md](GAME-SPEC.md). Simulation numbers: [report/NUMBERS.md](../report/NUMBERS.md), generated from
  the runs. Figures: [report/FIGURES.md](../report/FIGURES.md).

---

## 1. The game in one minute

One night at a website, midnight to 6 AM, in 12 rounds.

- The **attacker** wins by stealing **9 files**. To steal properly they must first get **inside**.
- The **defender** wins by filling the **trace** meter (the evidence against the attacker, 12 on Normal), or by lasting
  until 6 AM.

Each round both sides pick one move **in secret**, then both happen. **Every attack has exactly one lock.** If the
defender picked it, the attack is stopped. **There are no dice.** The only unknown is the other player.

| Side | What it is short of | How it bites |
|---|---|---|
| Attacker | **Stealth** | Every move adds the trace printed on its card. Lay Low removes 3 but does nothing else. |
| Defender | **Budget** | Defences cost 0 to 2. It earns 1 a round and holds at most 4. |

The defender cannot see whether the attacker is inside. That hidden fact is the heart of the game.

---

## 2. Security, term by term

### 2.1 The big ideas

| Term | What it means | In the game |
|---|---|---|
| **Attack surface** | Every way into a system: open ports, login pages, web forms, staff inboxes. | The outside moves each aim at a different part. |
| **Kill chain** | Intrusions happen in stages: look around, get in, then act on the goal. The term comes from Lockheed Martin. | Outside, then inside. |
| **Initial access** | The first successful entry. | Phishing, SQL Injection or Brute Force getting through. |
| **Dwell time** | How long an intruder stays inside before being found. | A quiet break-in is not announced; the defender has to infer it. |
| **Exfiltration** | Copying data out: the actual theft. | Exfiltrate, the main way files move. |
| **Persistence / backdoor** | A hidden way back that survives a clean-up. | A hunt finds the backdoor instead of you. |
| **Threat hunting** | Searching your own network for an intruder instead of waiting for an alarm. | Threat Hunt. |
| **Attribution / tracing** | Working out who the attacker is. | The trace meter. |
| **False negative** | A check that finds nothing when something is there. | A hunt says "nothing found" to an intruder lying low. |
| **Defence in depth** | Layering controls, because each stops only some attacks. | One lock per attack; none stops everything. |
| **Alert fatigue** | Real teams cannot watch everything closely all the time. | Monitoring costs budget and stops nothing. |

### 2.2 Attacker moves

| Move | From | Real meaning | MITRE ATT&CK (a public catalogue of attacker techniques) | If not stopped | Trace |
|---|---|---|---|---|---|
| **Phishing** | outside | A fake email that tricks a person into giving up a login. | T1566 Phishing | inside, +1 intel | 1 |
| **SQL Injection** | outside | Typing database commands into a web form that does not check its input. | T1190 Exploit Public-Facing Application | inside, 1 file | 2 |
| **Brute Force** | outside | Guessing passwords until one works. | T1110 Brute Force | inside, +2 intel | 3 |
| **Port Scan** | outside | Probing which network services are open. | T1046 Network Service Discovery | +3 intel | 1 |
| **DoS Flood** | outside | Drowning a service in junk traffic (denial of service). | T1498/T1499 Network/Endpoint Denial of Service | defender loses 2 budget | 1 |
| **Exfiltrate** | inside | Copying data out. | TA0010 Exfiltration (tactic) | 2 files, plus 1 per intel | 2 |
| **Packet Sniffing** | inside | Reading traffic on the internal network. | T1040 Network Sniffing | +2 intel | 1 |
| **Backdoor** | inside | Planting a hidden way back. | TA0003 Persistence (tactic) | the next hunt burns it instead of evicting you | 1 |
| **Lay Low** | either | Going quiet. | none | trail cools, hunts cannot find you | -3 |

**Intel** (0 to 3) is what the attacker knows about the target. Each point adds one file to every Exfiltrate.

### 2.3 Defender moves

| Move | Cost | Real meaning | In the game |
|---|---|---|---|
| **Staff Training** | 1 | Teaching people to spot fake emails. | Stops Phishing. |
| **Web Firewall** | 1 | A filter in front of a website that rejects hostile requests. | Stops SQL Injection. |
| **MFA** | 1 | Multi-factor authentication: a second proof, such as a phone code, on top of a password. | Stops Brute Force. |
| **Network Firewall** | 1 | Decides which network traffic may pass. | Stops Port Scan and DoS Flood. |
| **Encryption** | 2 | Scrambling data so a reader without the key gets nothing. | Stops Exfiltrate and Packet Sniffing. |
| **Monitoring** | 1 | Watching traffic and logs (what an intrusion detection system does). | Stops nothing. Shows the attacker's move and place, and adds 2 trace. |
| **Threat Hunt** | 2 | Actively searching your own systems. | Stops and throws out an intruder who is inside and moving. |
| **Save Up** | 0 | Holding money back. | Nothing happens. You still earn 1. |

---

## 3. How a round is scored

The full order is in [GAME-SPEC.md, section 5](GAME-SPEC.md).

1. **Stopped?** Yes if the defender played the move's lock, or hunted while the attacker was inside, moving, and
   without a backdoor.
2. **Not stopped:** the move does what its card says.
3. **Hunt:** a stopped intruder is thrown outside. With a backdoor, the hunt burns the backdoor instead and the move
   goes through.
4. **Trace:** the card's number, +1 if stopped, +2 if monitored. Lay Low only cools.
5. **Budget:** pay the cost, lose what was flooded, then earn 1.
6. **End:** 9 files means the attacker wins, even if caught in the same round. Full trace means caught. After round 12
   the defender wins.

**Worked examples (Normal):**

- Brute Force into MFA: stopped. Trace 3 + 1 = 4.
- SQL Injection while the defender Monitors: it gets in and takes 1 file. Trace 2 + 2 = 4.
- Exfiltrate with 2 intel into Save Up: 2 + 2 = 4 files. Trace 2. The defender sees the files move and the trace rise,
  but not the move itself.
- Exfiltrate into Threat Hunt, no backdoor: stopped, thrown outside. Trace 2 + 1 = 3.

---

## 4. Game theory, term by term

| Term | Meaning | Here |
|---|---|---|
| **Two-player, zero-sum** | Two decision makers; one's gain is the other's loss. | Attacker wins or defender wins. |
| **Simultaneous moves** | Neither sees the other's choice first. | Both lock in secretly. |
| **Finite horizon** | A known last round. | Round 12. |
| **Stochastic game** | The game moves between positions. Usually partly by chance; here by the moves alone. | Files, trace, budget, place, intel, backdoor, round. |
| **Imperfect information** | A player does not know everything that happened. | The defender cannot see place or intel. |
| **Stage game** | The one-round game inside the longer one. | One matrix per position. |
| **Payoff matrix** | A table with a row per attack and a column per defence. | Each cell is the attacker's win chance afterwards. |
| **Pure / mixed strategy** | Always the same move / random moves with set odds. | Predictable play gets punished. |
| **Dominant strategy** | A move best whatever the other does. A good game has none. | No fixed plan tested wins against everyone. |
| **Best response** | The best move against what you expect. | What the Normal CPU does half the time. |
| **Nash equilibrium** | A pair of strategies where neither gains by changing alone. | What Hard plays in each position. |
| **Minimax** | Choose the mix whose worst case is best. In zero-sum games it gives the equilibrium. | Computed by linear programming, a standard optimisation method. |
| **Matching pennies** | The smallest guessing game: match or differ. | Three doors, three locks, unequal prizes. |
| **Inspection game** | An inspector pays to check; a suspect decides whether to act. | Steal or lie low against hunt or save. |
| **Backward induction** | Solve the last round first and work back. | How the visible game is solved exactly. |
| **Belief (Bayesian)** | A probability over what you cannot see, updated by evidence. | The Hard defender's estimate of where you are. |
| **Signal** | An observation that hints at something hidden. | The size of a trace rise. |
| **Regret matching** | Play moves in proportion to how much you wish you had played them. | How the Learned CPU was trained. |
| **Exploitability** | What a predictable strategy loses to an adapting opponent. | Fixed plans tested against the CPUs. |

Related models from the literature, for context: **inspection games** (von Stengel); **Stackelberg security games**,
where the defender commits first (in zero-sum games this gives the same strategy as Nash, under the usual
conditions); and **FlipIt** (van Dijk, Juels, Oprea, Rivest 2012), where players fight over a resource without knowing
who holds it, which is close to a quiet break-in.

---

## 5. What was built

### 5.1 The story of the rules

1. **v1**, the original brief ([GAME-SPEC-v1.md](GAME-SPEC-v1.md)): one damage bar that every attack filled. Measured
   before any interface was built ([RUBRIC-REVIEW.md](RUBRIC-REVIEW.md)): a defender who always watched with intrusion
   detection held every attacker to 0%. Tuning numbers only moved the winning plan to the other side, because lying
   low had no counter.
2. **v2**, the "kill chain" rules ([GAME-SPEC-v2.md](GAME-SPEC-v2.md), 2026-10-30, git tag `v2-kill-chain`): outside and
   inside phases, a silent break-in, Threat Hunt as the counter to an active intruder, 20 rounds. No fixed plan won
   everywhere.
3. **v3** (2026-12-30): playing v2 showed that it could not explain itself. Entry was decided by a hidden second dice
   roll, risk was built from up to four hidden terms, and the map did not show where you were
   ([CLARITY-REWORK.md](CLARITY-REWORK.md)). v3 removed both dice rolls, gave each attack one lock, turned the meters
   into countable files and trace, made the budget renew, cut the match to 12 rounds, and rebuilt the screen.

**The lesson:** the uncertainty was in the rules, when in a duel it should be in the opponent.

Balance was set with an exact solver. It caught a first v3 draft in which always encrypting could not be beaten, and a
version in which Phishing was never the best door. Rule changes are logged in [SPEC-CHANGES.md](SPEC-CHANGES.md).

### 5.2 Parts

| Part | File | What it does |
|---|---|---|
| Arena data | [website.ts](../src/engine/arenas/website.ts) | Moves, costs, locks and difficulty numbers. |
| Engine | [engine.ts](../src/engine/engine.ts) | Resolves one round. No randomness. |
| Exact solver | [solve.ts](../src/engine/solve.ts), [lp.ts](../src/engine/lp.ts) | Solves the visible game backwards from 6 AM. |
| CPUs | [cpu.ts](../src/engine/cpu.ts) | The opponents, each given only its own seat's view. |
| Move review | [review.ts](../src/engine/review.ts) | After a match, grades the attacker's choices. Attacker only. |
| Simulation | [sim.ts](../tools/sim.ts), [insights.ts](../tools/insights.ts) | CPU batches and habit experiments. |
| Audit | [playtest.ts](../tools/playtest.ts) | Recomputes every round from the written rules and compares. |
| Balance | [balance.ts](../tools/balance.ts) | Exact value and move usage after any rule change. |

The stack is TypeScript with Vite, hosted on Cloudflare Workers.

---

## 6. Results

**Hard against Hard, Normal** (4,000 games):

| Measure | Value |
|---|---|
| Attacker steals all 9 files | 48.38% |
| Attacker caught | 8.82% |
| Defender holds until 6 AM | 42.8% |
| Mean length | 10.24 rounds |
| Mean first break-in | round 1.66 |
| Break-ins / evictions per match | 1.86 / 0.96 |

| Attacker move | Share of rounds | Defender move | Share of rounds |
|---|---|---|---|
| Lay Low | 30.53% | Save Up | 41.26% |
| Exfiltrate | 26.72% | Threat Hunt | 23.23% |
| Phishing | 10.23% | Encryption | 12.31% |
| Backdoor | 9.86% | Staff Training | 8.63% |
| Brute Force | 6.22% | Monitoring | 6.17% |
| DoS Flood | 6.05% | MFA | 3.89% |
| SQL Injection | 5.08% | Network Firewall | 2.4% |
| Packet Sniffing | 4.41% | Web Firewall | 2.12% |
| Port Scan | 0.91% | | |

**Newcomers** (scripted players, 2,000 games per row, win %). "Sensible attacker" picks a random door, steals when
inside, and hides with 3 trace left. "Careful defender" keeps budget to answer a break-in.

| Player | Easy | Normal | Hard | Learned |
|---|---|---|---|---|
| Attacker, random moves | 48 | 20 | 6 | 12 |
| Attacker, sensible | 96 | 49 | 23 | 42 |
| Defender, random moves | 64 | 21 | 3 | 9 |
| Defender, careful | 90 | 64 | 9 | 38 |

**Fixed plans:** the best fixed attack wins 48.75% against Hard; the best fixed defence holds Hard to 69.9%.

**Hiding:** 48.72% with everything visible (exact) against 48.98% with the attacker hidden (24,000 games, about 0.6
points of error). No measurable difference between these CPUs, which is a limit of the CPUs and not proof that hiding
is worthless ([STRATEGY-EXPLAINER.md, B9](STRATEGY-EXPLAINER.md)).

**Habits:** 444,000 games in [INSIGHTS.md](INSIGHTS.md). The strongest single defender habit was monitoring quiet
rounds; for attackers it was watching the defender's budget.

**Checks:** 343,818 rounds were recomputed from the written rules and all matched. 29 unit tests passed on 2026-12-30.

---

## 7. Limits

- The numbers are designed for play, not measured from real incidents.
- One website, one server.
- The exact solution covers the visible game only. With a hidden attacker the CPUs approximate.
- The move review cannot grade a defender: it gives no value to finding out where the attacker is.
- Newcomer and habit numbers come from scripted players. They are not a study of people.
- Both sides act once per round; real attackers and defenders do not.

---

## 8. Future scope

These are plans, not promises, and none has a date.

### 8.1 Two players online, attacker against defender, with a turn timer

The design already gives:

- **Deterministic rounds.** The same position and the same two moves always give the same result, so one referee can
  resolve a round and anyone can replay it.
- **Per-seat views.** The code already builds what the attacker may see and what the defender may see separately
  ([cpu.ts](../src/engine/cpu.ts)).
- **Simultaneous moves,** so both players think at the same time.

Still missing:

- A **server** that holds the hidden state and both locked moves, and sends each player only its own view. The current
  game runs entirely in the browser, which cannot keep a secret from its owner.
- **Matchmaking or an invite link.**
- A **timer and a timeout rule.** *Reading:* Lay Low for the attacker and Save Up for the defender are natural
  defaults, since both are legal at any time.
- **Reconnection** after a dropped connection, and a rule for a player who leaves.

### 8.2 More battlegrounds

Bank Server, Hospital Network, Power Grid and Cloud Startup. The engine reads moves and numbers from an arena file, so
each is meant to be new data, not new rules code. That has not been proven with a second arena. Each would need its own
balance run and its own trained opponent.

### 8.3 Content about the build

Telling the story of how the game was made: the rules that broke and why, what the simulations found, and how the
visuals came to match the rules.

### 8.4 Also possible

A stronger Hard opponent that solves the hidden game, a post-match coach for both seats, a playtest with real players,
sound, a phone layout and accessibility work.
