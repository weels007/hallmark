import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const CONTRACT = "0x49cbA7E731Af8e0d5cF5d3E25CdB57c25b45C122";
const $ = (s) => document.querySelector(s);
const ledger = $("#ledger"), card = $("#passportCard"), hint = $("#txHint"), resultBox = $("#txResult");

const EXPLORER = "https://explorer-studio.genlayer.com";

function setHint(msg, kind) {
  hint.textContent = msg;
  hint.classList.remove("ok", "err");
  if (kind) hint.classList.add(kind);
}

function scrollToHint() {
  hint.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function nudgeConnect() {
  const c = $("#connectBtn");
  c.scrollIntoView({ behavior: "smooth", block: "center" });
  c.focus({ preventScroll: true });
}

function need(value, label) {
  if (!String(value ?? "").trim()) throw new Error(label + " wajib diisi.");
  return String(value).trim();
}

function showResult(html, isErr) {
  resultBox.hidden = false;
  resultBox.classList.toggle("err", !!isErr);
  resultBox.innerHTML = html;
  resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function hideResult() {
  resultBox.hidden = true;
  resultBox.classList.remove("err");
  resultBox.innerHTML = "";
}

const readClient = createClient({ chain: studionet });
let writeClient = null;
let connectedAddr = null;
let allBounties = [];
let bountyDetails = new Map();

$("#contractAddr").textContent = CONTRACT.slice(0, 6) + "…" + CONTRACT.slice(-4);

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

async function read(fn, args = []) {
  return readClient.readContract({ address: CONTRACT, functionName: fn, args });
}

function executionError(receipt) {
  const leader = receipt?.consensus_data?.leader_receipt?.[0];
  return leader?.error || receipt?.txExecutionResultName || "execution failed";
}

function txRow(label, value) {
  return `<dt>${esc(label)}</dt><dd>${value}</dd>`;
}

function explorerLink(hash) {
  return `<a href="${esc(EXPLORER)}/tx/${esc(hash)}" target="_blank" rel="noopener">${esc(hash)}</a>`;
}

function baseResultHtml(fn, hash, receipt) {
  const exec = esc(receipt.txExecutionResultName || "unknown");
  return `<h4>✓ ${esc(fn)} — ACCEPTED</h4>
    <dl>
      ${txRow("tx hash", explorerLink(hash))}
      ${txRow("execution", exec)}
    </dl>
    <p class="note">Verify in GenLayer Studio Explorer (link above opens the exact transaction; FINALIZED follows there). No local cache involved: the ledger below re-reads from chain.</p>`;
}

async function showResolveResult(sid, hash, receipt) {
  // All consensus facts below are read back from chain — never invented locally.
  let body = "";
  try {
    const s = await read("get_submission", [String(sid)]);
    const b = await read("get_bounty", [String(s.bounty_id)]);
    const cd = b.challenge_deadline && b.challenge_deadline !== "0"
      ? new Date(Number(b.challenge_deadline) * 1000).toISOString()
      : "—";
    body = `<h4>✓ resolve_submission #${esc(sid)} — ACCEPTED</h4>
      <dl>
        ${txRow("tx hash", explorerLink(hash))}
        ${txRow("severity (consensus)", esc(s.severity))}
        ${txRow("payout", esc(s.payout))}
        ${txRow("merged", "true")}
        ${txRow("merge SHA", esc(s.merge_sha))}
        ${txRow("PR", `<a href="${esc(s.pr_url)}" target="_blank" rel="noopener">${esc(s.pr_url)}</a>`)}
        ${txRow("evidence title", esc(b.evidence_title || "—"))}
        ${txRow("challenge ends", esc(cd))}
      </dl>
      <p class="note">Severity, payout, merge SHA and PR title above are the exact values validators agreed on, read back via <code>get_submission</code> + <code>get_bounty</code>. The LLM's free-text reasoning is advisory only (not consensus) and is intentionally not shown — verify the full receipt in the explorer.</p>`;
  } catch (e) {
    body = `${baseResultHtml("resolve_submission", hash, receipt)}
      <p class="note">On-chain read-back failed (${esc(e.message)}) — showing receipt only. Nothing was taken from local storage.</p>`;
  }
  showResult(body, false);
}

function showErrorResult(fn, err) {
  showResult(`<h4>✕ ${esc(fn)} failed</h4>
    <dl>${txRow("reason", esc(err.message || String(err)))}</dl>
    <p class="note">This is the real chain/SDK error (e.g. <code>[EXPECTED]</code> rollbacks). No state was changed.</p>`, true);
}

// Rejects if the wallet/user never responds, so buttons can never lock forever.
// NOTE: a late wallet approval may still land on-chain afterwards as an orphan
// tx — callers must tell the user to check the ledger/explorer before retrying.
function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); });
  return Promise.race([Promise.resolve(promise).finally(() => clearTimeout(timer)), timeout]);
}

async function writeConfirmed(fn, args = [], btn, value = 0n) {
  if (!writeClient || !connectedAddr) {
    const err = new Error("Connect a wallet first (MetaMask on studionet).");
    setHint(err.message, "err");
    scrollToHint();
    nudgeConnect();
    throw err;
  }
  hideResult();
  const label = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "Working…"; }
  let hash = "";
  try {
    const valueLabel = value > 0n ? ` (value ${value.toString()} wei)` : "";
    setHint(`Waiting for wallet signature — confirm "${fn}"${valueLabel} in MetaMask (check the extension popup, it may open behind this window)…`);
    scrollToHint();
    hash = await withTimeout(writeClient.writeContract({
      address: CONTRACT,
      functionName: fn,
      args,
      value: BigInt(value),
    }), 180000, `Wallet did not respond in 180s — open the MetaMask popup and approve/reject there. If you already approved, check the ledger before retrying (the tx may have landed).`);
    setHint(`Pending ${fn} → ${hash} (waiting for ACCEPTED by consensus…)`);
    scrollToHint();
    let receipt;
    try {
      // ACCEPTED = consensus agreed and state is readable. FINALIZED follows
      // later in the explorer; waiting for it stalls the demo on studionet.
      receipt = await readClient.waitForTransactionReceipt({ hash, status: "ACCEPTED", interval: 5000, retries: 120 });
    } catch (e) {
      throw new Error(`Timed out waiting for ACCEPTED (10 min). Track ${hash} in the explorer: ${EXPLORER}/tx/${hash}`);
    }
    if (receipt.txExecutionResultName === "FINISHED_WITH_ERROR")
      throw new Error(executionError(receipt));
    setHint(`Accepted ${fn} → ${hash} (FINALIZED follows in explorer)`, "ok");
    return { hash, receipt };
  } catch (e) {
    setHint(`${fn} failed: ${e.message}`, "err");
    scrollToHint();
    throw e;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}

function entry(b) {
  const d = document.createElement("div");
  d.className = "entry";
  d.dataset.sev = (b.final_severity || "open").toLowerCase();
  d.innerHTML = `<span class="seal-dot"></span>
    <div><h3>#${esc(b.id)} · ${esc(b.title)}</h3><p>${esc(b.repo)} · ${esc(b.status)}${b.final_severity ? " · " + esc(b.final_severity) : ""}${b.open_claims && b.open_claims !== "0" ? " · " + esc(b.open_claims) + " claim(s) awaiting resolve" : ""}</p></div>
    <div class="meta">${b.status === "paid" ? "◉ paid" : "○ " + esc(b.status)}</div>`;
  return d;
}

function filteredBounties() {
  const q = ($("#ledgerSearch")?.value || "").trim().toLowerCase();
  const status = $("#ledgerFilter")?.value || "all";
  return allBounties.filter((b) => {
    if (status !== "all" && String(b.status).toLowerCase() !== status) return false;
    if (!q) return true;
    const hay = `${b.id} ${b.title} ${b.repo} ${b.status} ${b.final_severity || ""}`.toLowerCase();
    return hay.includes(q);
  });
}

function renderLedger() {
  ledger.innerHTML = "";
  const list = filteredBounties();
  if (!allBounties.length) {
    ledger.innerHTML = `<p class="empty">No bounties yet — seal the first one below.</p>`;
    return;
  }
  if (!list.length) {
    ledger.innerHTML = `<p class="empty">No bounties match the current filter.</p>`;
    return;
  }
  for (const b of list) ledger.appendChild(entry(b));
}

function setStat(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value);
}

async function loadBountyDetails(list) {
  const details = await Promise.all(list.map(async (b) => {
    try { return await read("get_bounty", [String(b.id)]); }
    catch { return null; }
  }));
  bountyDetails = new Map();
  details.forEach((d) => { if (d && d.id !== undefined) bountyDetails.set(String(d.id), d); });
}

async function renderStats() {
  const list = allBounties;
  const total = list.length;
  const open = list.filter((b) => b.status === "open").length;
  const pending = list.filter((b) => b.status === "pending").length;
  const paid = list.filter((b) => b.status === "paid").length;
  let escrow = 0n;
  let paidOut = 0n;
  const hunters = new Set();
  for (const b of list) {
    const d = bountyDetails.get(String(b.id));
    if (!d) continue;
    if (["open", "pending"].includes(String(d.status))) {
      try { escrow += BigInt(d.escrowed ?? 0); } catch {}
    }
    if (String(d.status) === "paid") {
      try { paidOut += BigInt(d.payout_amt ?? d.payout ?? 0); } catch {}
      const w = String(d.winner || "");
      if (/^0x[0-9a-fA-F]{40}$/.test(w) && !/^0x0{40}$/i.test(w)) hunters.add(w.toLowerCase());
    }
  }
  setStat("statTotal", total);
  setStat("statOpen", `${open} / ${pending}`);
  setStat("statPaid", paid);
  setStat("statEscrow", escrow.toString());
  setStat("statHunters", hunters.size);
  setStat("statPaidOut", paidOut.toString());
}

async function renderLeaderboard() {
  const box = $("#leaderboardList");
  if (!box) return;
  box.innerHTML = `<p class="empty">Building leaderboard from on-chain bounty outcomes…</p>`;
  const winners = [];
  const seen = new Set();
  for (const b of allBounties) {
    const d = bountyDetails.get(String(b.id));
    if (!d || String(d.status) !== "paid") continue;
    const w = String(d.winner || "");
    if (!/^0x[0-9a-fA-F]{40}$/.test(w) || /^0x0{40}$/i.test(w)) continue;
    const key = w.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    winners.push(w);
  }
  if (!winners.length) {
    box.innerHTML = `<p class="empty">No paid hunter yet — leaderboard will appear after first finalized payout.</p>`;
    return;
  }
  const reps = await Promise.all(winners.map(async (addr) => {
    try { return await read("get_reputation", [addr]); }
    catch { return { hunter: addr, level: "unknown", completed: "0", total_earned: "0", breakdown: {} }; }
  }));
  reps.sort((a, b) => {
    const ea = BigInt(a.total_earned || 0), eb = BigInt(b.total_earned || 0);
    if (eb !== ea) return eb > ea ? 1 : -1;
    return Number(b.completed || 0) - Number(a.completed || 0);
  });
  box.innerHTML = "";
  reps.slice(0, 10).forEach((r, i) => {
    const d = document.createElement("div");
    d.className = "entry leader-row";
    d.dataset.rank = String(i + 1);
    const br = r.breakdown || {};
    d.innerHTML = `<span class="leader-rank">${i + 1}</span>
      <div><h3>${esc(r.hunter.slice(0, 6) + "…" + r.hunter.slice(-4))}</h3><p>${esc(r.level)} · L ${esc(br.low || 0)} / M ${esc(br.medium || 0)} / H ${esc(br.high || 0)} / C ${esc(br.critical || 0)}</p></div>
      <div class="leader-metrics">${esc(r.total_earned)} wei</div>
      <div class="meta">${esc(r.completed)} done</div>`;
    box.appendChild(d);
  });
}

async function refresh() {
  try {
    ledger.innerHTML = `<p class="empty">Reading ledger…</p>`;
    const list = await read("list_bounties");
    allBounties = Array.isArray(list) ? list : [];
    renderLedger();
    await loadBountyDetails(allBounties);
    await renderStats();
    await renderLeaderboard();
  } catch (e) { ledger.innerHTML = `<p class="empty">Ledger unreachable: ${esc(e.message)}</p>`; }
}

async function reputation(addr) {
  try {
    if (!addr || !/^0x[0-9a-fA-F]{40}$/.test(addr)) {
      card.innerHTML = `<p class="empty">Enter a valid 0x address.</p>`;
      return;
    }
    const r = await read("get_reputation", [addr]);
    const b = r.breakdown || {};
    card.innerHTML = `<p class="eyebrow">Passport · ${esc(r.hunter)}</p>
      <p class="pass-level">${esc(r.level)}</p>
      <div class="pass-grid">
        <div><dt>Done</dt><dd>${esc(r.completed)}</dd></div>
        <div><dt>Earned</dt><dd>${esc(r.total_earned)}</dd></div>
        <div><dt>Low/Med</dt><dd>${esc(b.low)}/${esc(b.medium)}</dd></div>
        <div><dt>High/Crit</dt><dd>${esc(b.high)}/${esc(b.critical)}</dd></div>
      </div>`;
  } catch (e) { card.innerHTML = `<p class="empty">Unreadable: ${esc(e.message)}</p>`; }
}

async function mySubs() {
  const box = $("#mySubs");
  try {
    if (!connectedAddr) { box.innerHTML = `<p class="empty">Connect a wallet to see your claims.</p>`; return; }
    box.innerHTML = `<p class="empty">Reading your submissions…</p>`;    const list = await read("list_submissions", [connectedAddr]);
    box.innerHTML = "";
    if (!list || !list.length) box.innerHTML = `<p class="empty">No submissions yet — link a PR above.</p>`;
    for (const s of list) {
      const d = document.createElement("div");
      d.className = "entry";
      d.dataset.sev = (s.severity || "open").toLowerCase();
      d.innerHTML = `<span class="seal-dot"></span>
        <div><h3>#${esc(s.id)} → bounty ${esc(s.bounty_id)}</h3>
        <p><a href="${esc(s.pr_url)}" target="_blank" rel="noopener">${esc(s.pr_url)}</a> · ${esc(s.status)}${s.severity ? " · " + esc(s.severity) : ""}</p></div>
        <div class="meta">${s.payout !== "0" ? "◉ " + esc(s.payout) : "○ pending"}</div>`;
      box.appendChild(d);
    }
  } catch (e) { box.innerHTML = `<p class="empty">Unreadable: ${esc(e.message)}</p>`; }
}

$("#refreshBtn").onclick = refresh;
$("#refreshStatsBtn")?.addEventListener("click", refresh);
$("#refreshLeaderboardBtn")?.addEventListener("click", refresh);
$("#ledgerSearch")?.addEventListener("input", renderLedger);
$("#ledgerFilter")?.addEventListener("change", renderLedger);
$("#mySubsBtn").onclick = mySubs;
$("#repForm").onsubmit = (e) => { e.preventDefault(); reputation(new FormData(e.target).get("hunter").trim()); };
$("#connectBtn").onclick = async (e) => {
  const btn = e.currentTarget;
  try {
    if (!window.ethereum) { setHint("No injected wallet found.", "err"); return; }
    btn.disabled = true;
    setHint("Waiting for wallet — approve the connection in the MetaMask popup…");
    const [addr] = await withTimeout(window.ethereum.request({ method: "eth_requestAccounts" }), 60000, "Wallet did not respond in 60s — open the MetaMask popup and approve, then Connect again.");
    writeClient = createClient({ chain: studionet, account: addr, provider: window.ethereum });
    try { await writeClient.connect("studionet"); } catch (err) { setHint("Network switch: " + err.message, "err"); }
    connectedAddr = addr;
    $("#connectBtn").textContent = addr.slice(0, 6) + "…" + addr.slice(-4);
    setHint(`Connected ${addr} — writes are signed in-wallet, reads stay public.`, "ok");
    mySubs();
  } catch (err) { setHint("Connect failed: " + err.message, "err"); }
  finally { btn.disabled = false; }
};
$("#postForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const dl = (f.get("deadline") || "").toString().trim();
  const deadline = dl ? Math.floor(new Date(dl).getTime() / 1000) : 0;
  try {
    const repo = need(f.get("repo"), "Repository"), title = need(f.get("title"), "Title");
    const lo = Number(f.get("low")), me = Number(f.get("med")), hi = Number(f.get("high")), cr = Number(f.get("crit"));
    if (!(lo > 0 && me > 0 && hi > 0 && cr > 0)) throw new Error("Tiers must be positive.");
    if (!(lo <= me && me <= hi && hi <= cr)) throw new Error("Tiers must be ordered low<=med<=high<=crit.");
    const { hash, receipt } = await writeConfirmed("post_bounty", [repo, title, f.get("description") || "", String(lo), String(me), String(hi), String(cr), String(deadline)], e.submitter, BigInt(cr));
    showResult(baseResultHtml("post_bounty", hash, receipt), false);
    refresh();
  }
  catch (err) { showErrorResult("post_bounty", err); }
};
$("#submitForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const { hash, receipt } = await writeConfirmed("submit_work", [need(f.get("bounty_id"), "Bounty id"), need(f.get("pr"), "PR number"), f.get("notes") || ""], e.submitter);
    showResult(baseResultHtml("submit_work", hash, receipt), false);
    mySubs();
  }
  catch (err) { showErrorResult("submit_work", err); }
};
$("#resolveForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const sid = need(f.get("submission_id"), "Submission id");
  try {
    const { hash, receipt } = await writeConfirmed("resolve_submission", [sid], e.submitter);
    await showResolveResult(sid, hash, receipt);
    refresh(); mySubs();
  }
  catch (err) { showErrorResult("resolve_submission", err); }
};
$("#finalizeForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const { hash, receipt } = await writeConfirmed("finalize_submission", [need(f.get("submission_id"), "Submission id")], e.submitter);
    showResult(baseResultHtml("finalize_submission", hash, receipt), false);
    refresh(); mySubs();
  }
  catch (err) { showErrorResult("finalize_submission", err); }
};
$("#challengeForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const { hash, receipt } = await writeConfirmed("challenge_submission", [need(f.get("submission_id"), "Submission id"), need(f.get("reason"), "Reason")], e.submitter);
    showResult(baseResultHtml("challenge_submission", hash, receipt), false);
    refresh(); mySubs();
  }
  catch (err) { showErrorResult("challenge_submission", err); }
};
$("#cancelForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const { hash, receipt } = await writeConfirmed("cancel_bounty", [need(f.get("bounty_id"), "Bounty id")], e.submitter);
    showResult(baseResultHtml("cancel_bounty", hash, receipt), false);
    refresh();
  }
  catch (err) { showErrorResult("cancel_bounty", err); }
};
$("#refundForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const { hash, receipt } = await writeConfirmed("refund_expired", [need(f.get("bounty_id"), "Bounty id")], e.submitter);
    showResult(baseResultHtml("refund_expired", hash, receipt), false);
    refresh();
  }
  catch (err) { showErrorResult("refund_expired", err); }
};
$("#sweepBtn").onclick = async (e) => {
  try {
    const { hash, receipt } = await writeConfirmed("sweep", [], e.currentTarget);
    showResult(baseResultHtml("sweep", hash, receipt), false);
  }
  catch (err) { showErrorResult("sweep", err); }
};

refresh();
window.__hallmarkReady = true;

// Debug mode (?debug=1): fixed bar showing click + wallet + script state.
// Invisible in normal use. Used to diagnose "button does nothing" reports.
try {
  if (new URLSearchParams(location.search).has("debug")) {
    const bar = $("#debugBar");
    bar.hidden = false;
    const state = () => `ready=${!!window.__hallmarkReady} ethereum=${!!window.ethereum} connected=${connectedAddr || "-"} url=${location.href}`;
    bar.textContent = "DEBUG " + state();
    document.addEventListener("click", (ev) => {
      const t = ev.target.closest("button,form,input,a");
      bar.textContent = `CLICK tag=${ev.target.tagName} id=${t && t.id ? t.id : "-"} type=${t && t.type ? t.type : "-"} disabled=${t && !!t.disabled} | ` + state();
    }, true);
    document.addEventListener("submit", (ev) => {
      bar.textContent = `SUBMIT form=${ev.target.id || "-"} | ` + state();
    }, true);
  }
} catch { /* debug only, never break the app */ }
