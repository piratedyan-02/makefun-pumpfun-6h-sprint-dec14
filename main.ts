import { runBot } from "./vendor/makefun-bot.ts";
import type { Batch, BotState, OrderInput } from "./vendor/makefun-bot.ts";

// Mean-reversion paper bot for the pumpfun-replay/v2 harness (10 SOL paper).
// A curve that ran up, then fell well below its recent high while buyers are
// still stepping in, tends to bounce part of the way back. Buy that dip in
// small size, sell the whole position on a partial rebound, a stop, or when
// the trade goes stale. A small probe tier on shallower dips keeps the
// 20-coin round-trip guardrail reachable in a quiet window.
// Deterministic: no clock, no randomness, no I/O; every decision is a pure
// function of the batches the harness sends.

const SOL = 1_000_000_000n;
const MAIN_SIZE = 180_000_000n; // 0.18 SOL
const PROBE_SIZE = 15_000_000n; // 0.015 SOL
const MAX_MAIN = 10;
const MAX_PROBE = 36;
const MAX_NEW_PER_BATCH = 2;
const HIGH_LOOKBACK_SLOTS = 3000;
const COOLDOWN_SLOTS = 400;
const TAKE_PROFIT = 0.07;
const STOP_LOSS = -0.05;
const MAX_HOLD_SLOTS = 700;
const MIN_REAL_SOL = 3n * SOL;

interface Track {
  high: number;
  highSlot: number;
  price: number;
  buys: boolean[]; // last up to 8 trades
  entrySlot: number | null;
  probe: boolean;
  cooldownUntil: number;
}

const tracks = new Map<string, Track>();

function track(mint: string): Track {
  let t = tracks.get(mint);
  if (!t) {
    t = { high: 0, highSlot: -1, price: 0, buys: [], entrySlot: null, probe: false, cooldownUntil: -1 };
    tracks.set(mint, t);
  }
  return t;
}

function onBatch(state: BotState, batch: Batch): OrderInput[] {
  for (const ev of batch.events) {
    if (ev.event !== "TradeEvent") continue;
    const vt = Number(BigInt(ev.virtual_token_reserves));
    const vq = Number(BigInt(ev.virtual_quote_reserves));
    if (!(vt > 0) || !(vq > 0)) continue;
    const t = track(ev.mint);
    t.price = vq / vt;
    if (batch.slot - t.highSlot > HIGH_LOOKBACK_SLOTS || t.price > t.high) {
      t.high = t.price;
      t.highSlot = batch.slot;
    }
    t.buys.push(ev.is_buy);
    if (t.buys.length > 8) t.buys.shift();
  }

  const orders: OrderInput[] = [];
  const maxOrders = state.hello.caps.max_orders_per_batch;
  const pendingMints = new Set<string>();
  for (const p of state.pending.values()) pendingMints.add(p.order.mint);

  // Exits first: take profit, stop loss, or stale.
  for (const [mint, holding] of state.positions) {
    const t = track(mint);
    if (t.entrySlot === null) t.entrySlot = batch.slot;
    if (pendingMints.has(mint) || !(t.price > 0)) continue;
    const avgCost = Number(holding.cost_lamports) / Number(holding.token_amount);
    if (!(avgCost > 0)) continue;
    const pnl = t.price / avgCost - 1;
    const held = batch.slot - t.entrySlot;
    if (orders.length >= maxOrders) break;
    if (pnl >= TAKE_PROFIT || pnl <= STOP_LOSS || held > MAX_HOLD_SLOTS) {
      orders.push({ side: "sell", mint, token_amount: holding.token_amount, max_slippage_bps: 3000 });
      t.entrySlot = null;
      t.cooldownUntil = batch.slot + COOLDOWN_SLOTS;
    }
  }

  // Entries: deepest qualifying dips first, mint as deterministic tie-break.
  let mainOpen = 0;
  let probeOpen = 0;
  for (const mint of state.positions.keys()) {
    if (track(mint).probe) probeOpen++; else mainOpen++;
  }
  const candidates: { mint: string; dip: number; probe: boolean }[] = [];
  for (const [mint, curve] of state.curves) {
    if (curve.complete || state.positions.has(mint) || pendingMints.has(mint)) continue;
    const t = tracks.get(mint);
    if (!t || !(t.high > 0) || !(t.price > 0)) continue;
    if (batch.slot < t.cooldownUntil) continue;
    if (curve.real_quote_reserves < MIN_REAL_SOL) continue;
    const dip = 1 - t.price / t.high;
    const recent = t.buys.slice(-6);
    const buyCount = recent.filter(Boolean).length;
    if (recent.length < 4 || buyCount < 3 || !recent[recent.length - 1]) continue;
    if (dip >= 0.42 && dip <= 0.68) candidates.push({ mint, dip, probe: false });
    else if (dip >= 0.22 && dip < 0.42) candidates.push({ mint, dip, probe: true });
  }
  candidates.sort((a, b) => b.dip - a.dip || (a.mint < b.mint ? -1 : 1));

  let added = 0;
  for (const cand of candidates) {
    if (added >= MAX_NEW_PER_BATCH || orders.length >= maxOrders) break;
    if (cand.probe && probeOpen >= MAX_PROBE) continue;
    if (!cand.probe && mainOpen >= MAX_MAIN) continue;
    if (state.freeCashLamports() < SOL) break;
    const want = cand.probe ? PROBE_SIZE : MAIN_SIZE;
    const cap = (state.maxBuyLamports(cand.mint) * 95n) / 100n;
    const size = want < cap ? want : cap;
    if (size < 10_000_000n) continue; // keep round trips above 0.01 SOL
    orders.push({ side: "buy", mint: cand.mint, quote_lamports: size, max_slippage_bps: 500 });
    const t = track(cand.mint);
    t.entrySlot = batch.slot;
    t.probe = cand.probe;
    if (cand.probe) probeOpen++; else mainOpen++;
    added++;
  }
  return orders;
}

await runBot({ onBatch });
