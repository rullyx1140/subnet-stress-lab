# Subnet Stress Lab

Offline health checks and incentive-mechanism stress tests for Bittensor subnets.
Built for the **2026 Bittensor Global Hackathon — Track 2: Tools & Infrastructure**.

Subnet owners and validators usually discover concentration, weight-copying, or a
gameable reward rule *after* emissions flow. Subnet Stress Lab lets you check a
metagraph snapshot and compare reward mechanisms locally, before launch — no
wallet, no network, no keys, no dependencies.

## What it does

- **Health report** from a JSON/CSV metagraph snapshot: stake/incentive/emission
  concentration (HHI), incentive Gini, top-10 share, inactive miners,
  validator disagreement, and weight-copy detection (cosine ≥ 0.999).
- **Incentive simulator**: proportional, softmax, clipped-cap, and rank-decay
  reward rules on the same miner scores.
- **Gaming tests**: Sybil identity splitting and bottom-half collusion
  inflation, quantified per mechanism.
- **Markdown report export** for subnet docs or governance posts.

## Run

```bash
npm start          # http://localhost:8000
npm test           # 10 core tests, no dependencies
```

Or open `index.html` directly and click **Load sample fixture**.

## Input format

JSON: `{"netuid": 1, "neurons": [{"uid":0,"hotkey":"5F…","stake":1000,
"incentive":0.4,"emission":5,"trust":0.8,"active":true,"validator":false,
"weights":[]}]}` — or CSV with the same column names. See
`examples/sample-metagraph.json` (synthetic fixture, not live chain data).

## Honesty notes

- Fully offline; it does not connect to subtensor or read live chain state.
- The sample fixture is synthetic and contains one planted weight-copy pair so
  the detector can be verified.
- Health thresholds are documented heuristics, not official Bittensor metrics.
- Prepared with AI assistance; core logic is covered by automated tests.

## Roadmap

Live metagraph import via subtensor RPC, historical snapshots/diffing,
per-validator copy graphs, and mechanism presets from real subnets.

MIT licensed.
