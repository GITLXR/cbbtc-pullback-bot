/*
 * Trade CBBTC rebounds toward the median of the previous 30 closes. Buy only
 * after the close clears both preceding closes and the move back to the median
 * offers at least 1.2 times the estimated round-trip cost (floored at 26 bps).
 * Size each entry at 70% of equity, or 35% at a drawdown of 15% or more.
 * Require enough cash, the minimum order value, and usable depth to price impact.
 * Once filled, sell at a close at or above the original median, a close 2% or
 * more below the fill, or after 120 batches. At 20% drawdown from peak equity,
 * seek a full exit and halt new entries for the rest of the run. Each order
 * carries a 100 bps slippage limit.
 */
import { runBars } from './vendor/makefun-bars.ts';

const symbol = 'CBBTC';
const lookback = 30;
const closes: number[] = [];
let peakEquity = 0n;
let halted = false;
let exitPending = false;
let target = 0;
let entryPrice = 0;
let entrySeq = 0;
let lastExitSeq = -Infinity;

await runBars({
  onHello(state) {
    peakEquity = state.equity;
  },
  onBatch(state, batch) {
    if (state.equity > peakEquity) peakEquity = state.equity;
    if (state.equity * 100n <= peakEquity * 80n) halted = true;
    for (const fill of batch.fills) {
      if (fill.symbol === symbol && fill.side === 'sell' && fill.status === 'filled') {
        lastExitSeq = batch.seq;
      }
      if (fill.side === 'buy' && fill.status === 'filled') {
        entryPrice = Number(fill.price);
        entrySeq = batch.seq;
      }
    }
    const bar = batch.bars.find(b => b.symbol === symbol);
    const history = closes.slice();
    if (bar) {
      closes.push(Number(bar.c));
      if (closes.length > lookback) closes.shift();
    } else {
      closes.length = 0;
    }
    const position = state.positions.get(symbol);
    if (position) {
      const close = Number(bar?.c);
      if (halted || close <= entryPrice * 0.98 || close >= target || batch.seq - entrySeq >= 120) {
        exitPending = true;
      }
      if (exitPending) return [{ side: 'sell', symbol, qty: position.qty, max_slippage_bps: 100 }];
      return [];
    }
    exitPending = false;
    if (batch.seq - lastExitSeq <= 1) return [];
    if (!bar || halted || state.warmingUp || history.length < lookback) return [];

    const close = Number(bar.c);
    if (close <= Math.max(...history.slice(-2))) return [];
    const ordered = history.sort((a, b) => a - b);
    const median = (ordered[14] + ordered[15]) / 2;
    const weight = state.equity * 100n <= peakEquity * 85n ? 35n : 70n;
    const spend = state.equity * weight / 100n;
    if (spend > state.cash || spend < BigInt(state.hello.fees.min_notional_quote_units)) return [];
    if (!bar.c_depth.length || bar.c_depth.some(d => BigInt(d) === 0n)) return [];
    const impact = state.impactBps(symbol, spend);
    if (impact === null) return [];
    const { fee_bps, slippage_bps } = state.hello.fees;
    const costBps = Math.max(26, 2 * (fee_bps + slippage_bps + Number(impact) + 1));
    if ((median / close - 1) * 10_000 < 1.2 * costBps) return [];
    target = median;
    return [{ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: 100 }];
  },
});
