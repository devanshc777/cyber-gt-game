# Report numbers

Generated from `public/data/sim.json` (seed 1) by `tools/report-numbers.ts`. Do not edit by hand: rerun the sim, then this script.
4,000 games per CPU batch (95% error about 1.5 points), 2,000 per fixed-plan cell (about 2.2 points).

## Start of the match, solved exactly (Normal rules)

Value to the attacker 0.4911 (win chance with everything visible, a timeout counting 0.02 x share of files stolen).

|  | equilibrium mix |
| --- | --- |
| attacker | DoS Flood 44.05%, Phishing 31.73%, Brute Force 22.71%, SQL Injection 1.51% |
| defender | Save Up 41.07%, MFA 25.8%, Network Firewall 17.49%, Staff Training 15.65% |

| attack (row) / defence (col) | Staff Training | Web Firewall | MFA | Network Firewall | Encryption | Monitoring | Threat Hunt | Save Up |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Phishing | 32.96 | 60.14 | 60.14 | 60.14 | 90.87 | 56.63 | 90.87 | 43.65 |
| SQL Injection | 55.9 | 30.25 | 55.9 | 55.9 | 89.12 | 50.75 | 89.12 | 39.38 |
| Brute Force | 64.59 | 64.59 | 26.62 | 64.59 | 89.01 | 57.3 | 89.01 | 50.75 |
| Port Scan | 58.29 | 58.29 | 58.29 | 32.96 | 72.28 | 53.9 | 72.28 | 46.05 |
| DoS Flood | 52.54 | 52.54 | 52.54 | 32.96 | 52.54 | 44.43 | 52.54 | 52.54 |
| Lay Low | 38.22 | 38.22 | 38.22 | 38.22 | 55.37 | 38.22 | 55.37 | 27.79 |

## What hiding is worth

| Hard vs Hard | attacker win | caught | held to 6 AM | mean rounds |
| --- | --- | --- | --- | --- |
| everything visible (exact) | 48.72% | 8.54% | 42.74% | 10.25 |
| attacker hidden (24,000 games, about 0.6 points) | 48.98% |  |  |  |

## CPU vs CPU, attacker win % at Normal

| attacker (row) / defender (col) | random | half | greedy | nash | trained |
| --- | --- | --- | --- | --- | --- |
| random | 42.6 | 19.52 | 3.1 | 9.35 | 11.28 |
| half | 82.35 | 52.85 | 11.78 | 28.98 | 36.6 |
| greedy | 98.53 | 74.9 | 0 | 47.38 | 59.3 |
| nash | 97.45 | 87.33 | 52.28 | 48.38 | 64.38 |
| trained | 88.23 | 76.8 | 45.03 | 41.35 | 64.15 |

## Hard vs Hard (Nash vs Nash)

| measure | value |
| --- | --- |
| files stolen (attacker wins) | 48.38% |
| caught | 8.82% |
| held until 6 AM | 42.8% |
| mean rounds | 10.24 |
| games with a break-in | 100% |
| mean first break-in round | 1.66 |
| break-ins per game | 1.86 |
| evictions per game | 0.96 |

| attacker move | share of rounds |
| --- | --- |
| Lay Low | 30.53% |
| Exfiltrate | 26.72% |
| Phishing | 10.23% |
| Backdoor | 9.86% |
| Brute Force | 6.22% |
| DoS Flood | 6.05% |
| SQL Injection | 5.08% |
| Packet Sniffing | 4.41% |
| Port Scan | 0.91% |

| defender move | share of rounds |
| --- | --- |
| Save Up | 41.26% |
| Threat Hunt | 23.23% |
| Encryption | 12.31% |
| Staff Training | 8.63% |
| Monitoring | 6.17% |
| MFA | 3.89% |
| Network Firewall | 2.4% |
| Web Firewall | 2.12% |

## Difficulty ladder (Nash CPU as the player)

| player side | level | player win % | mean rounds | settings |
| --- | --- | --- | --- | --- |
| attacker | easy | 98.95 | 6.49 | rounds 12, files 9, trace 14, budget 2 |
| defender | easy | 95.82 | 8.91 | rounds 12, files 9, trace 12, budget 4 |
| attacker | normal | 87.95 | 8.04 | rounds 12, files 9, trace 12, budget 2 |
| defender | normal | 85.47 | 7.7 | rounds 12, files 9, trace 12, budget 4 |
| attacker | hard | 42.28 | 10.38 | rounds 12, files 9, trace 10, budget 2 |
| defender | hard | 51.4 | 10.28 | rounds 12, files 9, trace 12, budget 2 |
| attacker | learned | 65.85 | 9.98 | rounds 12, files 9, trace 12, budget 2 |
| defender | learned | 79.1 | 9.47 | rounds 12, files 9, trace 12, budget 4 |

## Exploitability: fixed plans vs adaptive CPUs (attacker win %)

| fixed attacker plan | greedy | nash | trained |
| --- | --- | --- | --- |
| phish, steal | 0 | 34.75 | 41.85 |
| SQLi, steal | 0 | 4.8 | 3.95 |
| brute, steal | 0 | 39.9 | 30.6 |
| careful phish | 0 | 37.9 | 41.8 |
| careful SQLi | 0 | 7.4 | 21.8 |
| careful brute | 0 | 38.7 | 55.25 |
| careful, turn doors | 0 | 16.95 | 28.3 |
| backdoor first | 100 | 41.5 | 56.1 |
| scan first | 0 | 48.75 | 45.05 |
| hide from hunts | 0 | 6.95 | 25.5 |
| flood only | 0 | 0 | 0 |

| fixed defender plan | greedy | nash | trained |
| --- | --- | --- | --- |
| always Training | 100 | 99.5 | 88.05 |
| always Web Firewall | 100 | 100 | 99.95 |
| always MFA | 100 | 100 | 95.5 |
| always Net Firewall | 100 | 98.4 | 95.85 |
| always Monitoring | 100 | 76.9 | 42.35 |
| encrypt when you can | 100 | 89.4 | 37.3 |
| hunt when you can | 100 | 93.1 | 86.25 |
| always Save Up | 100 | 99.85 | 99.45 |
| lock rotation | 100 | 99.85 | 93.15 |
| train, hunt if inside | 100 | 69.9 | 57.65 |
