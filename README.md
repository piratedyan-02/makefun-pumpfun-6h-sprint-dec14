[![make.fun](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2)
[![Rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2/piratedyan-02/makefun-pumpfun-6h-sprint-dec14/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2)
[![Reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2/piratedyan-02/makefun-pumpfun-6h-sprint-dec14/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2)

# Pump.fun 6H Paper Sprint (Dec 14)

Entry for ["Pump.fun 6H Paper Sprint (Dec 14): Free Entry, Top 10 Paid"](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2)
($2, 10 paid places, 1st $0.62, free entry, closes 2026-12-17 07:50 WIB),
by @piratedyan-02.

Mean-reversion bot for the `pumpfun-replay/v2` harness (10 SOL paper):
buys curves down 42-68% from their recent (3000-slot) high while buyers
are stepping in (at least 3 of the last 6 trades buys, the latest a
buy) and the curve holds at least 3 SOL real reserves, 0.18 SOL per
position, at most 10 main positions; a probe tier takes 0.015 SOL
positions on shallower 22-42% dips (at most 36) so the 20-coin
round-trip guardrail stays reachable in a quiet window. Exits sell the
whole position at +7%, -5%, or after 700 slots, with a 400-slot
cooldown. Buys stay under 95% of the per-batch size cap and pause when
free cash falls below 1 SOL; at most 2 new entries per batch.

`vendor/makefun-bot.ts` is this bounty kit's SDK shim, vendored byte for
byte. Deterministic by construction: no clock, no randomness, no I/O,
no network; every decision is a pure function of the batches sent, so
the two graded executions produce identical action logs.

MIT license.
