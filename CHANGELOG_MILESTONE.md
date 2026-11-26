# Hallmark — Milestone Changelog (Old → New)

Dokumen ini merangkum perbedaan nyata antara versi awal Hallmark yang sudah diterima dan build milestone saat ini. Fokusnya: apa yang berubah, kenapa berubah, dan di mana buktinya bisa dilihat.

## Ringkasan Eksekutif

| Area | Versi Lama (baseline) | Versi Milestone (sekarang) | Dampak |
|---|---|---|---|
| Funding bounty | Pre-fund kontrak via transfer, lalu `post_bounty` | `post_bounty` **payable**: escrow dikunci di transaksi posting (`msg.value >= crit`) | Dana bounty terikat sejak posting, mengurangi mismatch saldo |
| Validasi tier | Cek minimal kritis | Tier wajib positif + terurut `low<=med<=high<=crit` + ter-cover deposit | Mencegah konfigurasi payout tidak valid/underfunded |
| Klaim kerja | Submit PR dasar | Tolak duplikat (bounty+PR status live), tolak klaim pasca-deadline, `pr_number` numerik positif | Mengurangi spam, replay claim, dan klaim kedaluwarsa |
| Verifikasi PR | Cek merged/SHA/severity | + cek **PR postdates bounty** (`merged_at > created_at`) dan validator sepakat atas `merged`, `sha`, `merged_at`, `severity` | Menutup serangan pakai PR lama yang merged sebelum bounty ada |
| Sengketa/veto | Challenge membuka ulang bounty | Challenge menaikkan `veto_count`; **cancel/refund diblokir pasca-veto** (owner recovery tetap ada), bounty wajib di-adjudikasi ulang | Veto tidak bisa dipakai sebagai jalur reclaim diam-diam |
| Expiry safety | Deadline/refund dasar | `open_claims` + TTL klaim segar; expiry tidak menyalip evaluasi fresh, klaim basi tidak mengunci escrow selamanya | Keadilan untuk hunter + liveness escrow |
| Kontrak live | Arsip awal `0x78b6…`, `0x3cA0…`, dll. | Aktif: `0x49cbA7E731Af8e0d5cF5d3E25CdB57c25b45C122` (Consensus v0.6); proven `0x4dc3…396f6` | Deploy milestone terbaru + lineage steward terverifikasi |
| Pengujian | Adversarial/E2E awal | `frontend/test-settlement.mjs` 9/9 + adversarial 12 PASS/1 SKIP + E2E paid + passport | Cakupan bukti settlement/guard lebih kuat |
| Frontend | Ledger, form, passport, my-submissions | + **Platform Stats dashboard**, + **Leaderboard hunter**, + **Filter/search ledger**, hasil tx lebih kaya | Progress terlihat jelas di UI, bukan hanya kontrak |
| Dokumentasi | README/DEPLOYMENTS dasar | README diperbarui, DEPLOYMENTS detail, file changelog milestone ini | Perubahan mudah diaudit reviewer/steward |

## 1) Perbedaan Kontrak (Contract Diff)

### Baseline lama
- `post_bounty` menerima posting tanpa ikatan deposit transaksi yang ketat seperti build sekarang (model pre-fund/guard lama).
- Belum ada `created_at` dan `veto_count` pada bounty.
- `submit_work` belum memblokir duplikat live dan klaim pasca-deadline secara eksplisit seperti sekarang.
- `resolve_submission` memverifikasi merged/SHA/severity, tetapi belum mewajibkan bukti `merged_at` lebih baru dari `created_at` bounty.
- `challenge` membuka ulang bounty, namun belum ada penghitung veto yang memblokir `cancel/refund`.
- `refund_expired/cancel` belum memiliki kombinasi guard veto + fresh-claim TTL seperti build settlement.

### Milestone sekarang (`contracts/future_work_bounty.py`)
- **Payable funding:** `post_bounty` `@gl.public.write.payable`, `msg.value >= crit_amt`, escrow = deposit transaksi.
- **Tier validation:** semua tier > 0, terurut, dan kritis ter-cover.
- **Bounty metadata baru:** `created_at`, `veto_count`.
- **Submission guard:** `pr_number` positif numerik; tolak duplicate claim untuk status live (`submitted/pending/accepted`); tolak post-deadline.
- **Resolve guard baru:** fetch PR menyertakan `merged_at`; validator membandingkan `merged`, `sha`, `merged_at`, `created_at`, `severity`; PR harus postdate bounty (`_epoch_of_iso`).
- **Veto accounting:** `challenge_submission` menaikkan `veto_count`, reset state bounty ke open/pending adjudication.
- **Reclaim block:** `cancel_bounty` dan `refund_expired` menolak jika `veto_count > 0` (owner tetap bisa cancel sebagai recovery path yang didokumentasikan).
- **Fresh-claim protection:** `open_claims` + `CLAIM_TTL` mencegah expiry preempting evaluasi segar.

### Bukti file/commit
- `9942518 Steward settlement build: contract+tests+docs` — perubahan inti kontrak + tests + docs.
- Kontrak aktif: `0x49cbA7E731Af8e0d5cF5d3E25CdB57c25b45C122` (Consensus v0.6 fee-aware). Proven sebelumnya: `0x4dc39846CD32aB0033120eFa8Ebd19a0902396f6`.

## 2) Perbedaan Frontend (Visible UI/UX)

### Baseline lama
- Ledger bounty, form post/submit/resolve/finalize/challenge, passport lookup, my submissions.
- Tidak ada dashboard statistik platform.
- Tidak ada leaderboard hunter.
- Tidak ada filter/search bounty di ledger.

### Milestone sekarang
- **Platform Stats Dashboard** (`app.html` + `app.js`): menampilkan metrik on-chain yang dihitung dari data kontrak live — total bounty, open/pending/paid, total escrow aktif, total klaim terbaca, hunter unik yang terlihat.
- **Hunter Leaderboard**: agregasi reputasi hunter dari submission/bounty yang terbaca on-chain, diurutkan berdasarkan earned/completed.
- **Ledger filter/search**: filter status dan pencarian teks (id/title/repo/severity) pada ledger.
- **Payable posting fix**: form `post_bounty` sekarang mengirim `msg.value = critical tier` (sesuai kontrak steward), bukan value 0; hint UI diperbarui.
- **UX konsistensi**: status/result panel tetap read-back dari chain, deep-link explorer tetap ada.

> Catatan: Stats/leaderboard dihitung dari read contract yang tersedia di kontrak live saat ini, sehingga peningkatan ini terlihat langsung tanpa menunggu redeploy.

## 3) Perbedaan Testing & Verifikasi

| Suite | Lama | Sekarang |
|---|---|---|
| Settlement | Belum ada suite payable settlement khusus | `frontend/test-settlement.mjs` **9/9 PASS** |
| Adversarial | 13/13 pada build sebelumnya | 12 PASS + 1 SKIP (CLI payable limit) pada build aktif, guard terdokumentasi |
| E2E paid | Ada | Tetap hijau: post → submit → resolve → finalize paid + passport |
| Veto proof | Belum ada runner standby | `frontend/veto-proof.mjs` + `standby-post.mjs` siap untuk fixture merge baru |

Bukti utama yang tercatat di repo:
- `README.md` — status test, live contract, proven on-chain.
- `DEPLOYMENTS.md` — tx deploy, hasil settlement, catatan fixture/veto standby.

## 4) Perbedaan Dokumentasi / Operasional

- **README.md** diperbarui dengan build steward, settlement suite, dan batasan jujur.
- **DEPLOYMENTS.md** mencatat lineage kontrak, hasil tes, dan prosedur veto-proof.
- **CHANGELOG_MILESTONE.md** (file ini) ditambahkan untuk kebutuhan Milestone: perbedaan lama vs baru eksplisit dan bisa diaudit.

## 5) Apa yang "New / Meaningfully Changed" untuk Milestone

Perubahan ini bukan resubmit yang sama; ada progres nyata dan terlihat:

1. **New contract security/functionality**: payable funding, tier ordering, duplicate/deadline guards, PR-postdates consensus, veto_count reclaim-block.
2. **New test coverage**: settlement suite payable khusus yang sebelumnya tidak ada.
3. **New frontend capability**: stats dashboard + leaderboard + ledger filter/search.
4. **New operational proof**: deployment log, standby veto runner, milestone changelog.

## 6) Cara Verifikasi Cepat

```bash
# Frontend
cd frontend
npm install
npm run build

# Settlement suite (butuh kontrak studionet aktif)
node test-settlement.mjs 0x49cbA7E731Af8e0d5cF5d3E25CdB57c25b45C122
```

Verifikasi manual UI:
1. Buka `frontend/app.html` (dev/build).
2. Lihat section **Platform Stats** dan **Leaderboard** terisi dari chain.
3. Gunakan search/filter di ledger.
4. Jalankan flow tx; panel hasil tetap read-back on-chain.

## 7) Batasan Jujur

- Kontrak aktif saat ini adalah `0x49cb…C122` (Consensus v0.6 fee-aware); `0x4dc3…396f6` tetap proven sebagai arsip settlement.
- Fitur stats/leaderboard di frontend milestone ini dirancang agar tetap berguna dengan read yang tersedia dari kontrak live.
- Bukti veto-block end-to-end bergantung pada fixture PR yang merged setelah `created_at` bounty standby; runner sudah disiapkan di repo.
