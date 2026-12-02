import { runBars } from './vendor/makefun-bars.ts';

const symbol = 'CBBTC';
const lookback = 60;
const closes: number[] = [];
let peakEquity = 0n;
let halted = false;
let exitPending = false;
let target = 0;
let entryPrice = 0;
let entrySeq = 0;

await runBars({
  onHello(state) {
    peakEquity = state.equity;
  },
  onBatch(state, batch) {
    if (state.equity > peakEquity) peakEquity = state.equity;
    if (state.equity * 100n <= peakEquity * 80n) halted = true;
    for (const fill of batch.fills) {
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
    if (!bar || halted || state.warmingUp || history.length < lookback) return [];

    const close = Number(bar.c);
    if (close <= Math.max(...history.slice(-3))) return [];
    const ordered = history.sort((a, b) => a - b);
    const median = (ordered[29] + ordered[30]) / 2;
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
