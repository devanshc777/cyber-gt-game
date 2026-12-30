"""Stage-game oracle: re-solves rounds dumped by the TS solver with scipy and checks they agree to 1e-6.

Run: uv run --with numpy --with scipy python -I tools/stage_check.py
Checks the value, and that each TS mix really guarantees that value (mixes need not be unique).
"""
import json
import pathlib
import subprocess
import sys

import numpy as np
from scipy.optimize import linprog

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOL = 1e-6


def solve_row(M):  # maximise v s.t. x^T M >= v, sum x = 1
    m, n = M.shape
    c = np.r_[np.zeros(m), -1]
    r = linprog(c, A_ub=np.c_[-M.T, np.ones(n)], b_ub=np.zeros(n),
                A_eq=[np.r_[np.ones(m), 0]], b_eq=[1], bounds=[(0, None)] * m + [(None, None)])
    assert r.success, r.message
    return r.x[:m], r.x[m]


dump = subprocess.run(["node", "node_modules/vite-node/dist/cli.mjs", "tools/stage_dump.ts"],
                      cwd=ROOT, capture_output=True, text=True, check=True).stdout
failed = False
for s in json.loads(dump):
    M = np.array(s["M"], float)
    x, y = np.array(s["row"]), np.array(s["col"])
    _, v = solve_row(M)
    pure = [(s["rows"][i], s["cols"][j]) for i in range(M.shape[0]) for j in range(M.shape[1])
            if M[i, j] == M[:, j].max() and M[i, j] == M[i, :].min()]
    gaps = [abs(v - s["value"]), v - (x @ M).min(), (M @ y).max() - v, abs(x.sum() - 1), abs(y.sum() - 1)]
    ok = max(gaps) < TOL
    failed |= not ok
    print(f"{'ok  ' if ok else 'FAIL'} {s['name']}: scipy {v:.8f}, TS {s['value']:.8f}, worst gap {max(gaps):.1e}, pure equilibria {len(pure)}")
    print("     attacker", {a: round(float(p), 4) for a, p in zip(s["rows"], x) if p > 1e-6})
    print("     defender", {d: round(float(q), 4) for d, q in zip(s["cols"], y) if q > 1e-6})
sys.exit(1 if failed else 0)
