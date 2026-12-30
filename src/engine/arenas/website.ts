import type { Arena } from '../types';

// Spec v3 (docs/GAME-SPEC.md), transcribed. Change numbers here only through docs/SPEC-CHANGES.md.
export const website: Arena = {
  id: 'website',
  name: 'Website',
  attackers: [
    { id: 'A6', name: 'Phishing', phase: 'outside', trace: 1, lock: 'D6', enter: true, intel: 1 },
    { id: 'A4', name: 'SQL Injection', phase: 'outside', trace: 2, lock: 'D2', enter: true, files: 1 },
    { id: 'A3', name: 'Brute Force', phase: 'outside', trace: 3, lock: 'D3', enter: true, intel: 2 },
    { id: 'A1', name: 'Port Scan', phase: 'outside', trace: 1, lock: 'D5', intel: 3 },
    { id: 'A5', name: 'DoS Flood', phase: 'outside', trace: 1, lock: 'D5', drain: 2 },
    { id: 'A8', name: 'Exfiltrate', phase: 'inside', trace: 2, lock: 'D4', files: 2, intelBonus: true },
    { id: 'A2', name: 'Packet Sniffing', phase: 'inside', trace: 1, lock: 'D4', intel: 2 },
    { id: 'A9', name: 'Backdoor', phase: 'inside', trace: 1, lock: null, backdoor: true },
    { id: 'A7', name: 'Lay Low', phase: 'both', trace: -3, lock: null },
  ],
  defenders: [
    { id: 'D6', name: 'Staff Training', cost: 1, kind: 'lock' },
    { id: 'D2', name: 'Web Firewall', cost: 1, kind: 'lock' },
    { id: 'D3', name: 'MFA', cost: 1, kind: 'lock' },
    { id: 'D5', name: 'Network Firewall', cost: 1, kind: 'lock' },
    { id: 'D4', name: 'Encryption', cost: 2, kind: 'lock' },
    { id: 'D1', name: 'Monitoring', cost: 1, kind: 'watch' },
    { id: 'D7', name: 'Threat Hunt', cost: 2, kind: 'hunt' },
    { id: 'D8', name: 'Save Up', cost: 0, kind: 'save' },
  ],
  layLow: 'A7',
  save: 'D8',
  hunt: 'D7',
  stoppedTrace: 1,
  watchedTrace: 2,
  income: 1,
  budgetMax: 4,
  intelMax: 3,
  settings: {
    // The player attacks: the trace limit is the difficulty.
    attacker: {
      easy: { rounds: 12, files: 9, trace: 14, budget: 2 },
      normal: { rounds: 12, files: 9, trace: 12, budget: 2 },
      hard: { rounds: 12, files: 9, trace: 10, budget: 2 },
    },
    // The player defends: starting budget is the difficulty.
    defender: {
      easy: { rounds: 12, files: 9, trace: 12, budget: 4 },
      normal: { rounds: 12, files: 9, trace: 12, budget: 4 },
      hard: { rounds: 12, files: 9, trace: 12, budget: 2 },
    },
  },
};
