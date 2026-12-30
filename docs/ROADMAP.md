# Roadmap

The course project is finished and was marked well. From 2026-12-30 this is a game for anyone, not a report.
The milestones that built it (M0 to M8, then the v3 rework) are in [PROJECT-GUIDE.md](PROJECT-GUIDE.md).

## Now live
Rules v3, four opponents per side, tips and coaching from simulated games, My Games (saved in the browser), how to play.

## Next: two players
Attacker against defender, each on their own screen, with a timer on every turn.

| Already there | Still to build |
|---|---|
| Rounds have no dice, so two moves are the whole round and a server can check every match | A server that holds the hidden state: a browser must never receive the other side's place or intel |
| Each seat already has its own view (`attackerView`, `defenderView`) | Rooms: an invite link first, matchmaking later |
| A match is saved as its list of moves, so replay and reconnect are cheap | The turn timer, and what happens when it runs out (proposed: Lay Low or Save Up) |
| Balance is measured: Hard v Hard is 48% | Someone leaving, coming back, and a rematch with sides swapped |

Order: invite-link match without a timer, then the timer, then matchmaking. Open question for Devansh: how long a turn is.

## Later, none started
- More battlegrounds: Bank Server, Hospital Network, Power Grid, Cloud Startup. Each is a data file in
  `src/engine/arenas/` plus a scene, and has to pass `tools/balance.ts`.
- Sound.
- Videos about how it was made.

## Open for Devansh
- The name, and all the wording in `src/ui/copy.ts` and `src/ui/coach.ts` (drafts).
- What "slightly commercial" means here: free with a page behind it, paid battlegrounds, or something else.
