<p align="center">
  <img src="./frontend/public/favicon.svg" width="120" alt="Hallmark logo" />
</p>

<h1 align="center">Hallmark — Future of Work</h1>

<p align="center"><i>Automated bug bounties. Work verified by consensus, paid on outcome, with portable reputation.</i></p>

<p align="center">
  <img src="https://img.shields.io/badge/GenLayer-Studionet-2e7d6f" alt="GenLayer Studionet" />
  <img src="https://img.shields.io/badge/Tests-13%2F13_PASS-c9a227" alt="Adversarial 13/13" />
  <img src="https://img.shields.io/badge/Consensus-MAJORITY_AGREE-2e7d6f" alt="Consensus" />
  <img src="https://img.shields.io/badge/E2E-paid_50-0e1420" alt="E2E paid" />
</p>

<p align="center">
  <a href="https://github.com/weels007/hallmark"><b>GitHub</b></a> ·
  <a href="https://hallmark-ai.vercel.app/"><b>🚀 Live demo</b></a> ·
  <a href="https://explorer-studio.genlayer.com">Studio Explorer</a> ·
  <a href="./DEPLOYMENTS.md">Deployments</a> ·
  <a href="./CHANGELOG_MILESTONE.md">Milestone changelog</a> ·
  <a href="./frontend/how.html">Protocol</a>
</p>

---

## Status

| | |
|---|---|
| 💰 Live contract (proven, studionet) | `0x4dc39846CD32aB0033120eFa8Ebd19a0902396f6` |
| 🆕 Latest milestone deploy | `0x49cbA7E731Af8e0d5cF5d3E25CdB57c25b45C122` (Consensus v0.6 fees) |
| 📜 Source | [`contracts/future_work_bounty.py`](./contracts/future_work_bounty.py) |
| 🖥️ Frontend | [`frontend/`](./frontend) — landing · protocol · bounty workbench + **stats dashboard + leaderboard + ledger filter** (Vite + `genlayer-js`) |
| 🧪 Settlement | [`frontend/test-settlement.mjs`](./frontend/test-settlement.mjs) — **9/9 PASS** (payable, tier, duplicate, deadline, PR-postdates, unmerged) |
| 🧪 Adversarial | [`scripts/test-adversarial.ps1`](./scripts/test-adversarial.ps1) — **13/13 PASS** (dana + fixture; default 11 PASS + 2 SKIP) |
| ✅ E2E | post → submit PR #218 → resolve `medium`/50 → finalize `paid`, passport `contributor` |
| 📌 Milestone diff | [`CHANGELOG_MILESTONE.md`](./CHANGELOG_MILESTONE.md) — old vs new, bukti, cara verifikasi |

## Alur

```mermaid
flowchart LR
    A[📮 Post bounty + escrow] --> B[🔗 Submit PR]
    B --> C[⚖️ Resolve: consensus]
    C --> D{⏳ Jendela sengketa 3 hari}
    D -->|poster veto| B
    D -->|finalize| E[💸 Paid + passport]
    A -->|pre-resolve| F[↩️ Cancel / refund]
```

| # | Method | Siapa | Efek |
|---|--------|-------|------|
| 1 | `post_bounty(repo, title, description, low, med, high, crit, deadline)` | poster | Escrow dari transaksi posting (`msg.value ≥ crit`). Tier positif + terurut. `deadline` unix detik, `0` = tanpa batas |
| 2 | `submit_work(bounty_id, pr_number, notes)` | hunter | Tautkan PR GitHub. Self-hunt, duplikat, dan klaim pasca-deadline ditolak; `pr_number` positif-numerik |
| 3 | `resolve_submission(submission_id)` | siapa pun | Konsensus (fetch PR + patch, cek `merged` + SHA + merge lebih baru dari bounty, LLM tier) → `pending`. Validator sepakat atas `merged`, `sha`, `merged_at`, `severity` |
| 4 | `challenge_submission(submission_id, reason)` | poster | Veto + alasan tercatat → bounty dibuka lagi dan **wajib diadili ulang** (cancel/refund diblokir pasca-veto) |
| 5 | `finalize_submission(submission_id)` | poster kapan pun, pihak lain pasca-jendela | Bayar hunter, refund sisa, bounty `paid`, passport naik tingkat |
| 6 | `cancel_bounty` · `refund_expired` · `sweep` | poster/owner · siapa pun · owner | Escape: tanpa klaim fresh (cancel) / tanpa klaim fresh + lewat deadline (refund); sweep hanya saldo bebas |

Tier default (wei): `low=10` · `medium=50` · `high=150` · `critical=500`

## Consensus design

- Satu blok `run_nondet_unsafe`: fetch PR + patch → LLM grade → return terstruktur. Storage write & pesan dana selalu di luar blok.
- Validator bandingkan field keputusan saja (`merged`, `sha`, `severity`); reasoning advisory — tidak disimpan, tidak dipakai banding.
- Error prefix: `[EXPECTED]`/`[EXTERNAL]` harus sama persis · `[TRANSIENT]` sepakat bila sama-sama transient · `[LLM_ERROR]` selalu disagree → rotasi validator.

## Proven on-chain ⛓️

Studionet, 20 Sep 2026, wallet `cpe-deploy`/`cpe-v2`:

- 💸 Fund 2500 wei → post (genlayer-js) → submit PR #218 (merged, SHA `8c899cc…`) → resolve `MAJORITY_AGREE` 3/3: `medium`, payout 50 → finalize poster → **`paid`**, passport `contributor`/earned 50.
- 🧪 Adversarial 13/13: past-deadline · 6× unknown-record write · sweep-guard · list-empty · 2× view-guard · funded-post · unmerged-resolve (`[EXPECTED] PR not merged yet`, fixture PR open #11245).
- 🧪 Settlement suite 9/9 (`frontend/test-settlement.mjs`): payable funding, tier ordered/positive/underfunded, duplicate-claim, post-deadline-claim, PR-postdates (konsensus + sepakat `merged_at`), unmerged-resolve.
- 🔧 Root-cause tertutup via explorer: SDK string-args crash (`to_bytes`) → koersi `u256`; address string crash → koersi `Address`; transfer pre-fund flaky → jalur payable yang terbukti bekerja.
- 🔍 Batch-2 manual: double-finalize · challenge-accepted · cancel-paid · submit-paid · refund-tanpa-deadline · cancel non-poster · self-hunt · bad-repo · owner-cancel + refund — semua menolak/berhasil sesuai desain.

<details>
<summary><b>Riwayat kontrak (arsip)</b></summary>

| Alamat | Status |
|--------|--------|
| `0x49cb…C122` | ✅ deploy milestone terbaru — Consensus v0.6 fee-aware deploy; settlement 8/9 PASS (1 transient GitHub rate-limit) |
| `0x4dc3…396f6` | ✅ aktif/proven — steward settlement build (payable, ordered tiers, no-duplikat, PR-postdates, veto-blocks-reclaim) |
| `0x3cA0…A4cA` | arsip — view-guard, 13/13 + E2E medium/50 |
| `0x78b6…5c3Cd` | arsip — happy-path + sengketa 14 Sep 2026 |
| `0xda8F…4C5A5D` dkk | arsip eksperimen awal |

Detail penuh: [`DEPLOYMENTS.md`](./DEPLOYMENTS.md).

</details>

## Frontend

```bash
cd frontend && npm install && npm run dev   # dev di :5173
npm run build                               # output dist/
```

- `/` landing · `/how.html` protokol + fund-safety · `/app.html` ledger, post/submit/resolve, passport, my-submissions.
- Tiap write menunggu receipt `ACCEPTED` per hash (state langsung terbaca; `FINALIZED` menyusul di explorer); panel hasil baca-balik `get_submission` + `get_bounty` dari chain + deep-link `explorer-studio.genlayer.com/tx/{hash}`.
- Deploy (Vercel): import repo → setting default — `vercel.json` sudah mengatur build `frontend/` → `frontend/dist`.

```
.
├── contracts/future_work_bounty.py   # intelligent contract
├── frontend/                         # Vite app (index/how/app + styles + genlayer-js)
├── scripts/test-adversarial.ps1      # adversarial suite
├── DEPLOYMENTS.md                    # deployment log + arsip
├── CHANGELOG_MILESTONE.md            # old vs new milestone diff
└── vercel.json                       # build config
```

## Batasan jujur

- 🔌 CLI tidak mendukung `--value`: escrow lewat pre-fund `account send` (JS SDK mendukung payable langsung).
- 🧾 PR tanpa `merge_commit_sha` (sangat tua) → resolve MENOLAK (`[EXPECTED] No merge SHA`) — payout tanpa binding SHA tidak dapat dipertahankan.
- ⚖️ Sengketa asimetris by design: hanya poster bisa veto; hunter resubmit pasca-veto. Veto membuka ulang bounty (bukan merampas dana); finalisasi permissionless pasca-jendela menyeimbangkan.
- 🖥️ Quirk CLI: membuang arg string kosong dan memaksa `' '`→`0` — guard kontrak menutup celahnya; `genlayer call` tak men-decode UserError view (guard terbukti via payload base64 di receipt).
