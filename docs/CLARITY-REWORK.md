# Clarity rework (2026-12-30)

His brief, in short: getting in and out feels wonky, rising risk is not justifiable, the numbers do not do it justice;
use first principles, sharpen the rules, make it expressible and explainable, make the visuals hit harder, keep the
atmosphere and the learning. Branch `clarity-rework`. The version before it is tag `v2-kill-chain`.

## 1. What was actually wrong (measured by playing v2)

| # | What the player sees | Root cause |
|---|---|---|
| 1 | "SQL Injection landed. Phishing landed. SQL Injection landed. Phishing landed." Still outside, no reason given. | A second, hidden dice roll (`P / 10`) decided entry after the attack had already "landed". |
| 2 | "Risk +12.5", then "+7", then "+20", then caught at 66.5 out of 100. | Risk was base x defence multiplier + 5 if blocked, x difficulty, then a dice roll above an invisible-until-crossed line. Up to four hidden terms, then luck. |
| 3 | The attacker is drawn at a desk on the far left for the whole match. Inside is a 22-pixel tag saying IN. | The picture contradicted the rules. Being inside, being thrown out and hiding were never drawn. |
| 4 | Click a move and nothing seems to happen. | The page was about 1,200 px tall on an 800 px window. While choosing a move, the map was scrolled off the top. |
| 5 | Defender: "You ran WAF. No visibility on the attacker this round", every round. | The defender was not told even when its own defence stopped something. |
| 6 | Defender: 0 budget by round 13, then clicking Idle until the end. | One-time budget. The interesting decision ran out before the match did. |
| 7 | Eight defences, most of which half-block two or three things. | Pay-off matrix cells were tuned for equilibrium, not for being explained. "Blocked by IDS, Rate Limiting or Firewall" has no reason a person can keep in their head. |
| 8 | Compromise 0-100, risk 0-100 with a line at 40, knowledge 0-5, budget 0-20, suspicion %. | Five scales with five units, none of them countable things. |

**The one cause under all of them:** uncertainty was in the *rules* (rolls, multipliers, hidden terms), when in a duel it
should be in the *opponent*. A player who loses to dice learns nothing; a player who was out-guessed learns the game.

## 2. Principles used to decide everything
1. The opponent is the only uncertainty. No dice.
2. Every number that moves names its cause, on screen, at the moment it moves.
3. The card prints exactly what will happen, before you commit.
4. Every attack has one lock. Every move has one job.
5. Where you are is where you are drawn.
6. One screen. Nothing you need is below the fold.

## 3. Decisions

| Decision | Alternatives considered | Why |
|---|---|---|
| Remove both dice rolls | Show the odds instead | Showing "54%" explains the roll, not the outcome. Without it the reveal explains everything. |
| One lock per attack | Keep partial blocks | It teaches the real pairing (phishing and training, SQL injection and a web firewall) and can be remembered. |
| Files (9) and trace (12) as countable pips | 0-100 bars | A pip can be pointed at. A steal takes 2 files plus your intel, so knowing more is taking more. |
| Trace is public | Keep it hidden from the defender | It is the defender's own evidence, and it gives them something to deduce from. |
| Attacker sees the defence after each round | "Blocked, you do not know by what" | You know what stopped you when you hit it. Without it no lesson can be drawn from a loss. |
| Defender sees what it stops | Only under IDS | A lock that stops something logs it. |
| Budget 2, +1 a round, max 4 | 20 for the match | The save-or-spend choice repeats every round and never runs out. |
| A hunt finds the backdoor instead of you, and your move goes through | Backdoor only prevents eviction | The old version cost a round and rarely paid: 0-1% use. Now about 10%. |
| DoS drains budget | DoS adds damage | A flood does not steal files. It wears the defender out, which is what it is for. |
| 12 rounds, midnight to 6 AM | 20 numbered rounds | Shorter, and the clock says who time is helping. |

Not taken: banking stolen files by leaving the network, and splitting "inside" into several rooms. Both add state before
the basic loop is proven.

**Numbers** were tuned with an exact solver (`tools/balance.ts`), not by feel. What it and the playtests caught:
- The first draft was provably broken: Encryption cost the same as one round's income, so always encrypting could not
  be beaten.
- Phishing was never the best door, because its only advantage was silence. Each entry now also hands over a different
  prize: a staff login (1 intel), a file, or an admin login (2 intel).
- Normal was harder than Hard for a newcomer: a CPU that always answers your habits punishes more than one playing the
  equilibrium. Normal now answers them half the time.

**Cold playtest of the new version** (a reader with no rules knowledge, both sides on Normal): understood how to get in
before round 1, being thrown out from the briefing, and could explain every trace number. Their leftovers, all fixed:
Backdoor timing was not stated, steal sizes were not explained to the defender, no warning when one more steal ends it,
a success burst that looked like being hit, and an inside screen a few pixels too tall.

## 4. What was borrowed, and where it stops
- Invisible Inc: a short, stepped alarm whose steps mean something, not a long meter with dice.
- Into the Breach: cut what cannot be shown; small whole numbers; no hit rolls for the player.
- Mark of the Ninja: show how far a noise will carry before you make it. Here: hovering a move previews its trace.
- Slay the Spire: the icon carries the final number.
- Netrunner: a run is a path through layers; credits are public.
- **Limit** (Sirlin, on Yomi): a duel needs a real guess. The opponent's *next* move is never hinted at, and the
  attacker's place stays hidden from the defender.
