# Hallmark — Milestone Changelog (Old → New)

This document summarizes the concrete differences between the originally accepted Hallmark baseline and the current milestone build. It focuses on what changed, why it changed, and where the evidence can be verified.

## Executive Summary

| Area | Old (baseline) | Milestone (current) | Impact |
|---|---|---|---|
| Bounty funding | Contract pre-funding via transfer, then `post_bounty` | `post_bounty` is **payable**: escrow is locked in the posting transaction (`msg.value >= crit`) | Bounty funds are committed at posting time, reducing balance mismatches |
| Tier validation | Basic critical-tier check | Tiers must be positive + ordered `low<=med<=high<=crit` + covered by deposit | Prevents invalid/underfunded payout configurations |
| Work claims | Basic PR submission | Rejects duplicates (bounty+PR live status), rejects post-deadline claims, requires positive numeric `pr_number` | Reduces spam, replay claims, and expired claims |
| PR verification | Checked merged/SHA/severity | + requires **PR to postdate bounty** (`merged_at > created_at`) and validators agree on `merged`, `sha`, `merged_at`, `severity` | Closes attacks using old PRs merged before the bounty existed |
| Dispute/veto | Challenge reopened bounty | Challenge increments `veto_count`; **cancel/refund blocked after veto** (owner recovery remains), bounty must be re-adjudicated | A veto cannot be used as a silent reclaim path |
| Expiry safety | Basic deadline/refund | `open_claims` + fresh-claim TTL; expiry cannot preempt fresh evaluation, stale claims cannot lock escrow forever | Fairness for hunters + escrow liveness |
| Live contract | Early archives `0x78b6…`, `0x3cA0…`, etc. | Active: `0x49cbA7E731Af8e0d5cF5d3E25CdB57c25b45C122` (studionet, Consensus v0.6); previous proven `0x4dc3…396f6` | Latest milestone deploy + verified steward lineage |
| Testing | Initial adversarial/E2E | `frontend/test-settlement.mjs` 9/9 on proven build; 8/9 PASS on new deploy (1 transient GitHub rate-limit); adversarial 12 PASS/1 SKIP + E2E paid + passport | Stronger settlement/guard evidence |
| Frontend | Ledger, forms, passport, my submissions | + **Platform Stats dashboard**, + **Hunter Leaderboard**, + **Ledger filter/search**, payable posting fix | Progress is clearly visible in UI, not only in contract |
| Documentation | Basic README/DEPLOYMENTS | Updated README, detailed DEPLOYMENTS, this milestone changelog | Changes are easy for reviewers/stewards to audit |

## 1) Contract Differences (Contract Diff)

### Old baseline
- `post_bounty` did not have the same strict transaction-deposit binding as the current build (older pre-fund/guard model).
- Bounty did not have `created_at` and `veto_count`.
- `submit_work` did not explicitly block live duplicates and post-deadline claims as it does now.
- `resolve_submission` verified merged/SHA/severity, but did not require proof that `merged_at` was newer than bounty `created_at`.
- `challenge` reopened the bounty, but there was no veto counter blocking `cancel/refund`.
- `refund_expired/cancel` did not have the combined veto + fresh-claim TTL guard set used in the settlement build.

### Current milestone (`contracts/future_work_bounty.py`)
- **Payable funding:** `post_bounty` is `@gl.public.write.payable`, requires `msg.value >= crit_amt`, escrow = transaction deposit.
- **Tier validation:** all tiers > 0, ordered, and critical covered.
- **New bounty metadata:** `created_at`, `veto_count`.
- **Submission guards:** `pr_number` must be positive numeric; reject duplicate claims for live statuses (`submitted/pending/accepted`); reject post-deadline.
- **New resolve guards:** PR fetch includes `merged_at`; validators compare `merged`, `sha`, `merged_at`, `created_at`, `severity`; PR must postdate bounty (`_epoch_of_iso`).
- **Veto accounting:** `challenge_submission` increments `veto_count`, resets bounty state to open/pending adjudication.
- **Reclaim block:** `cancel_bounty` and `refund_expired` reject if `veto_count > 0` (owner can still cancel as a documented recovery path).
- **Fresh-claim protection:** `open_claims` + `CLAIM_TTL` prevents expiry from preempting fresh evaluations.

### Evidence files/commits
- `9942518 Steward settlement build: contract+tests+docs` — core contract + tests + docs changes.
- Active contract: `0x49cbA7E731Af8e0d5cF5d3E25CdB57c25b45C122` (Consensus v0.6 fee-aware). Previous proven: `0x4dc39846CD32aB0033120eFa8Ebd19a0902396f6`.

## 2) Frontend Differences (Visible UI/UX)

### Old baseline
- Bounty ledger, post/submit/resolve/finalize/challenge forms, passport lookup, my submissions.
- No platform stats dashboard.
- No hunter leaderboard.
- No ledger filter/search.

### Current milestone
- **Platform Stats Dashboard** (`app.html` + `app.js`): shows live on-chain metrics computed from contract reads — total bounties, open/pending/paid, active escrow, visible claims, unique hunters seen.
- **Hunter Leaderboard**: aggregates hunter reputation from on-chain paid bounty outcomes, sorted by earned/completed.
- **Ledger filter/search**: status filter and text search (id/title/repo/severity) on the ledger.
- **Payable posting fix**: `post_bounty` form now sends `msg.value = critical tier` (matching steward contract), not value 0; UI hint updated.
- **UX consistency**: tx result panel still read-back from chain, explorer deep-links preserved.

> Note: Stats/leaderboard are computed from reads available on the live contract, so this improvement is visible immediately without waiting for a contract redeploy.

## 3) Testing & Verification Differences

| Suite | Old | Current |
|---|---|---|
| Settlement | No dedicated payable settlement suite | `frontend/test-settlement.mjs` **9/9 PASS** on `0x4dc3…396f6`; **8/9 PASS** on `0x49cb…C122` (1 transient GitHub 403 rate-limit on `predates-bounty`) |
| Adversarial | 13/13 on previous builds | 12 PASS + 1 SKIP on active/proven flow (CLI payable limit documented) |
| E2E paid | Present | Still green: post → submit → resolve → finalize paid + passport |
| Veto proof | No standby runner | `frontend/veto-proof.mjs` + `standby-post.mjs` ready for a fresh-merged PR fixture |

Primary evidence recorded in repo:
- `README.md` — test status, live contract, proven on-chain.
- `DEPLOYMENTS.md` — deploy txs, settlement results, fixture/veto standby notes.

## 4) Documentation / Operational Differences

- **README.md** updated with steward build, settlement suite, and honest limitations.
- **DEPLOYMENTS.md** records contract lineage, test results, and veto-proof procedure.
- **CHANGELOG_MILESTONE.md** (this file) added for Milestone requirements: explicit old vs new diff, auditable.

## 5) What Is "New / Meaningfully Changed" for the Milestone

This is not the same resubmitted project; there is real, visible progress:

1. **New contract security/functionality**: payable funding, tier ordering, duplicate/deadline guards, PR-postdates consensus, veto_count reclaim-block.
2. **New test coverage**: dedicated payable settlement suite that did not exist before.
3. **New frontend capability**: stats dashboard + leaderboard + ledger filter/search.
4. **New operational proof**: deployment log, standby veto runner, milestone changelog, Consensus v0.6 fee-aware deploy/test flow.

## 6) Quick Verification

```bash
# Frontend
cd frontend
npm install
npm run build

# Settlement suite (requires active studionet contract)
node test-settlement.mjs 0x49cbA7E731Af8e0d5cF5d3E25CdB57c25b45C122
```

Manual UI verification:
1. Open `frontend/app.html` (dev/build).
2. Check **Platform Stats** and **Leaderboard** populated from chain.
3. Use search/filter in the ledger.
4. Run a tx flow; the result panel remains read-back from on-chain data.

## 7) Honest Limitations

- The active contract is `0x49cb…C122` (Consensus v0.6 fee-aware); `0x4dc3…396f6` remains the previous proven steward build. New contract source functions require a fresh deploy to become active on-chain.
- Stats/leaderboard in this milestone frontend are computed from reads already available on the live contract.
- End-to-end veto-block proof depends on a PR fixture merged after the standby bounty `created_at`; the runner is prepared in the repo.