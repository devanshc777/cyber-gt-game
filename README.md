# cyber-gt-game

**ATTACKER // DEFENDER.** One thief, one guard, one night. Break in and empty the vault, or hold it until dawn. Both sides
choose in secret and there is no luck involved. Plays in the browser, against four opponents per side.

It began as a course project for CSE3145 Game Theory, and the maths underneath is written up in
[docs/STRATEGY-EXPLAINER.md](docs/STRATEGY-EXPLAINER.md).

Status: **live**, rules **v3** (no dice, one lock per attack, 12 rounds). The version before it is tag `v2-kill-chain`. Why v3: [docs/CLARITY-REWORK.md](docs/CLARITY-REWORK.md).

- Live: https://cyber-gt-game.devanshchowdhary03.workers.dev
- Deploy: `npm run deploy` (Cloudflare Workers static assets, `wrangler.jsonc`)
- Report support: figures in [report/FIGURES.md](report/FIGURES.md), numbers in [report/NUMBERS.md](report/NUMBERS.md) (`npm run numbers`)

- Play: `npm run dev`, then open the printed URL
- Re-run simulations: `npm run sim -- --seed 1`
- Retrain the Learned tier: `npx vite-node tools/train.ts`

- Tests: `npm test`
- Balance after any rules change: `npx vite-node tools/balance.ts 250` (try a number first: `... quick trace=11 D7.cost=3`)
- CPU strength: `npx vite-node tools/eval-cpus.ts [N]`
- Rubric evidence: `npx vite-node tools/probe.ts` (v1) and `npx vite-node tools/probe2.ts` (v2)

- Rules: [docs/GAME-SPEC.md](docs/GAME-SPEC.md) (v2: [docs/GAME-SPEC-v2.md](docs/GAME-SPEC-v2.md), why v2: [docs/RUBRIC-REVIEW.md](docs/RUBRIC-REVIEW.md))
- What helps a player, from simulated games: [docs/INSIGHTS.md](docs/INSIGHTS.md) (`npx vite-node tools/insights.ts 3000`, also feeds the in-game tips)
- Everything explained: [docs/PROJECT-GUIDE.md](docs/PROJECT-GUIDE.md). Older versions of both guides end in `-v2`
- Product: [PRD.md](PRD.md)
- Plan: [docs/ROADMAP.md](docs/ROADMAP.md)
- Stage-game check: `uv run --with numpy --with scipy python -I tools/stage_check.py`
