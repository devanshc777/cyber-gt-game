# Attacker vs Defender: rules (v3)

> Source of truth for the rules. **v3, 2026-12-30.** Why it replaced v2: `docs/CLARITY-REWORK.md`.
> v2 is kept in `docs/GAME-SPEC-v2.md` and playable at git tag `v2-kill-chain`.
> Do not edit rules here silently: a change goes in `docs/SPEC-CHANGES.md` with a reason, then here.

## 1. The game in five lines
1. One night, midnight to 6 AM: **12 rounds**. Each round both sides pick one move in secret, then both resolve.
2. The attacker wins by stealing **9 files**. You must be **inside** to steal properly.
3. The defender wins by filling the **trace** meter (12), or by lasting until 6 AM.
4. **Every attack has exactly one lock.** If the defender picked that lock, the attack is stopped.
5. **There are no dice.** The two moves decide everything. The only unknown is the other player.

## 2. Principles (what every rule and screen must pass)
- **The opponent is the only uncertainty.** No hidden rolls, no hidden modifiers.
- **Every number that moves has a named cause on screen.** Trace is a sum of at most two parts.
- **A card prints what it does.** Whole numbers, and the number printed is the number applied.
- **Each move has one job no other move has.** If two moves do the same thing, one goes.
- **Where you are is where you are drawn.**

## 3. State
| Name | Range | Start | Who sees it |
|---|---|---|---|
| Round | 1-12 | 1 | both |
| Files stolen | 0-9 | 0 | both |
| Trace | 0-12 | 0 | both: it is the defender's own logs |
| Budget | 0-4 | 2 | both |
| Place | outside / inside | outside | attacker only |
| Intel | 0-3 | 0 | attacker only |
| Backdoor | yes / no | no | attacker only |

## 4. Moves

### Attacker, outside
| Move | Trace | If it works | Lock |
|---|---|---|---|
| A6 Phishing | 1 | You are inside with a staff login: +1 intel | D6 Staff Training |
| A4 SQL Injection | 2 | You are inside, and take 1 file | D2 Web Firewall |
| A3 Brute Force | 3 | You are inside with an admin login: +2 intel | D3 MFA |
| A1 Port Scan | 1 | +3 intel | D5 Network Firewall |
| A5 DoS Flood | 1 | Defender loses 2 budget | D5 Network Firewall |
| A7 Lay Low | -3 | The trail cools | none |

### Attacker, inside
| Move | Trace | If it works | Lock |
|---|---|---|---|
| A8 Exfiltrate | 2 | Take 2 files, +1 per intel | D4 Encryption |
| A2 Packet Sniffing | 1 | +2 intel | D4 Encryption |
| A9 Backdoor | 1 | From next round, a hunt finds it instead of you | none |
| A7 Lay Low | -3 | The trail cools, and a hunt cannot find you | none |

### Defender
| Move | Cost | Effect |
|---|---|---|
| D6 Staff Training | 1 | Stops Phishing |
| D2 Web Firewall | 1 | Stops SQL Injection |
| D3 MFA | 1 | Stops Brute Force |
| D5 Network Firewall | 1 | Stops Port Scan and DoS Flood |
| D4 Encryption | 2 | Stops Exfiltrate and Packet Sniffing |
| D1 Monitoring | 1 | Stops nothing. Shows the attacker's move and place, and adds 2 trace to it |
| D7 Threat Hunt | 2 | If the attacker is inside and moving: stops them and throws them out |
| D8 Save Up | 0 | Nothing. You still earn your income |

The defender earns 1 budget at the end of every round and can hold at most 4.

## 5. Resolving a round
1. **Stopped?** A move is stopped if the defender played its lock, or played Threat Hunt while the attacker was inside,
   not laying low and without a backdoor.
2. **Not stopped:** the move does what its card says.
3. **Hunt:** a stopped intruder is thrown outside. If there was a backdoor, the hunt burns it instead and the attacker's
   move still goes through (so a Backdoor played that round plants a new one).
4. **Trace:** the number on the card, **+1 if stopped, +2 if monitored**. Lay Low only cools (never below 0).
5. **Budget:** pay the cost, lose what was flooded, then earn 1.
6. **End:** 9 files = attacker wins, even if caught in the same round. Trace 12 = caught. After round 12 = defender wins.

## 6. Who sees what
- **The attacker sees everything except the defender's next move.** Both cards are shown to it after each round.
- **The defender sees everything except where the attacker is and what it carries.** It sees the attack only when it
  stopped it, was monitoring, or was flooded.
- What the defender can still work out: trace went up by 1 or 2, files left, a hunt came back empty. An empty hunt means
  outside *or* laying low.

## 7. Difficulty
One number changes, and the opponent gets smarter.

| You play | Easy | Normal | Hard |
|---|---|---|---|
| Attacker | trace limit 14, random defender | 12, half random, half best reply to your habits | 10, plays the equilibrium |
| Defender | start with 4 budget, random attacker | 4, half random, half best reply to your habits | 2, plays the equilibrium |

**Learned** uses Normal numbers against a CPU trained by self-play.

## 8. CPU opponents
Each sees only what its seat sees (section 6). Code: `src/engine/cpu.ts`, `src/engine/solve.ts`.

- **Exact solution.** With no dice and small whole numbers, the fully visible match is a finite zero-sum stochastic game
  small enough to solve outright: backward induction over every state, one minimax LP each, under a second.
  `value(state)` is the attacker's win chance under perfect play. (A timeout counts as 0.02 x share of files stolen, so
  a losing CPU still tries.)
- **Random (Easy):** any legal move.
- **Greedy:** fictitious play, the best reply to how often it has seen each opposing move. Pure Greedy is not a menu
  level: it punishes a habit so sharply that a sensible newcomer won less against it than against Nash.
- **Half (Normal):** each round, Random or Greedy with equal chance.
- **Nash (Hard):** samples the equilibrium mix of this round's matrix, whose entries are `value(next state)`.
  - The defender cannot see the state, so it keeps a **Bayesian belief** over (place, backdoor, intel), updated from
    exactly what it saw, and solves one matrix over the plans "if outside do X, if inside do Y".
  - Approximation: later rounds are valued as if visible, so it undervalues information (Monitoring).
- **Learned:** regret matching in self-play (`tools/train.ts`).

## 9. Balance targets and measured result
Targets at Normal: Nash v Nash near even; at least one eviction in most matches; every move used; no fixed plan beats
Nash over 80%; a sensible newcomer wins more on Easy than Normal, and more on Normal than Hard, from both sides.

Measured 2026-12-30 (`npm run sim`, 4,000 games per pairing; full tables in `report/NUMBERS.md`):
- Nash v Nash: attacker 48%, caught 9%, held to dawn 43%; 10.2 rounds, 1.9 break-ins and 1.0 evictions a match.
- Exact value with everything visible: 49%. With the attacker hidden it is 49.0% (0.6 points of error), so hiding makes
  no measurable difference to this attacker, which never plays to exploit being unseen. That is a limit of the CPU, not proof that hiding is worthless.
- Every move is used. Port Scan is the rarest (0.9% of rounds), then Web Firewall (2.1%).
- Best fixed attack against Nash 49% ("scan first"); best fixed defence holds it to 70% ("train, hunt if inside").
- Newcomers (`tools/playtest.ts`): sensible attacker 96 / 49 / 23% on Easy / Normal / Hard; careful defender
  90 / 64 / 9%.

## 10. Game theory in the rules
- **Three doors, three locks:** weighted matching pennies. No pure equilibrium, and the pay-offs differ (a quiet entry,
  a file, the most intel), so the mix is not one third each.
- **Inspection game inside:** steal or lie low against hunt or save.
- **Hidden state and signals:** the defender acts on a belief; Monitoring buys information.
- **Resource constraints:** budget is the defender's, trace is the attacker's; both are public.
- **Finite horizon:** solved by backward induction, so the best mix changes as dawn gets closer.
