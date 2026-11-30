import { runBars } from './vendor/makefun-bars.ts';
/* Vol-Scaled True-Anchor Washout Sniper V154-24h: latch-armed washout sniper, staged entry 3 x $203 satu chunk per bar, match fill client_id. */
const MIC = 1000000n; const CHUNK = 203000000n; const MICRO = 1500000n; const TP = 248n; const SL = 145n; const TRAIL_ARM = 130n; const TRAIL_GIVE = 80n; const KVOL = 3.8; const OFF = 0.9921; const WIN_LO = 60; const WIN_HI = 1350; const INS_BAR = 1436;
let SYM = 'CBBTC'; const closes: number[] = []; let firstOpen: number | null = null; let armed = false; let trough = 0; let troughBar = -1; let entered = false; let triggerBar = -1; let stageSent = 0; let stageFilled = 0; let pendCid: string | null = null; let pendSellCid: string | null = null; let sellRetry = false; let shots = 0; let lastShot = -1; let peak = 0n; let filledTrades = 0;
function sma(n: number): number { const a = closes.slice(-n); let s = 0; for (const v of a) s += v; return s / a.length; }
function maxN(n: number): number { const a = closes.slice(-n); let m = -Infinity; for (const v of a) if (v > m) m = v; return m; }
function ret(k: number): number { const n = closes.length; return n > k ? ((closes[n - 1] - closes[n - 1 - k]) / closes[n - 1 - k]) * 10000 : 0; }
await runBars({
  onHello(state) { const s0 = state.hello.symbols[0]; if (s0) SYM = s0.symbol; },
  onBatch(state, batch) {
    for (const f of batch.fills) { if (f.status === 'filled') filledTrades++; if (pendCid !== null && f.client_id === pendCid) { if (f.status === 'filled') { stageFilled++; if (stageFilled >= 3) { stageSent = 0; stageFilled = 0; } } pendCid = null; } if (pendSellCid !== null && f.client_id === pendSellCid) { if (f.status === 'filled') { armed = false; trough = 0; troughBar = -1; entered = false; peak = 0n; shots++; lastShot = state.seq - state.warmupBars; } else { sellRetry = true; } pendSellCid = null; } }
    const bar = batch.bars.find((b) => b.symbol === SYM); if (!bar) return [];
    if (firstOpen === null) firstOpen = Number(bar.o); closes.push(Number(bar.c));
    if (state.warmingUp) return []; const n = closes.length; if (n < 50) return [];
    const i = state.seq - state.warmupBars; const c = closes[n - 1];
    const anchor = Math.min(firstOpen ?? closes[0], sma(360)); const dropHi = (1 - c / maxN(480)) * 10000;
    let ss = 0; let cnt = 0; for (let k = Math.max(1, n - 120); k < n; k++) { const r = ((closes[k] - closes[k - 1]) / closes[k - 1]) * 10000; ss += r * r; cnt++; } const vol60 = Math.sqrt(ss / cnt) * Math.sqrt(60); const dynDip = Math.max(130, KVOL * vol60);
    const r5 = ret(5); const r30 = ret(30);
    const held = state.positions.get(SYM); const hq = held ? held.qty : 0n; const val = held ? state.value(SYM, held.qty) : 0n; const cost = held ? held.cost : 0n; const holding = val >= MIC;
    if (!holding) sellRetry = false;
    if (i === INS_BAR && filledTrades === 0 && state.cash >= 2n * MIC) return [{ side: 'buy', symbol: SYM, notional_quote_units: MICRO, max_slippage_bps: 30, client_id: 'ins1436' }];
    if (holding) { if (sellRetry) { sellRetry = false; const cid = 'x' + i; pendSellCid = cid; return [{ side: 'sell', symbol: SYM, qty: hq, max_slippage_bps: 100, client_id: cid }]; } const gain = ((val - cost) * 10000n) / cost; if (gain > peak) peak = gain; if (gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && gain <= peak - TRAIL_GIVE)) { const cid = 'x' + i; pendSellCid = cid; return [{ side: 'sell', symbol: SYM, qty: hq, max_slippage_bps: 100, client_id: cid }]; } }
    if (stageSent > 0) { if (stageFilled === 0 && i - triggerBar > 10) { stageSent = 0; stageFilled = 0; pendCid = null; entered = false; armed = false; trough = 0; troughBar = -1; peak = 0n; } else if (i - triggerBar > 30) { stageSent = 0; stageFilled = 0; pendCid = null; } else if (pendCid === null && stageFilled < 3 && state.cash >= CHUNK) { const st = stageFilled + 1; const cid = 'c' + i + 's' + st; stageSent = st; pendCid = cid; return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: cid }]; } }
    if (!holding && stageSent === 0 && !entered) { if (!armed) { if (dropHi >= dynDip && c <= anchor * OFF) { armed = true; trough = c; troughBar = i; } } else { if (c < trough) { trough = c; troughBar = i; } const reb = ((c - trough) / trough) * 10000; if (i - troughBar >= 8 && reb >= 20 && r5 > 0 && r30 >= -40 && i >= WIN_LO && i <= WIN_HI && shots < 2 && (lastShot < 0 || i - lastShot >= 120) && state.cash >= CHUNK) { const cid = 'c' + i + 's1'; stageSent = 1; stageFilled = 0; triggerBar = i; entered = true; peak = 0n; pendCid = cid; return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: cid }]; } } }
    return [];
  },
});
