// Drawings belong to the symbol, not to the chart cell.
//
// Vela's persisted workspace saves each cell's drawings with the cell, and a
// drawing set stays on the chart through a symbol switch: a level drawn on
// SAB would still be there on SAN. Indicators are different — they stay
// global across symbols — but a cota, a trendline or a Fibonacci is anchored
// to one value's prices, so each symbol keeps its own set here.
//
// The store lives under `oc.drawingsBySymbol` (so the JSON backup carries it
// too), keyed by the normalized symbol (`YAHOO:SAN.MC`). On a symbol switch
// the outgoing set is saved under the old symbol and the incoming symbol's
// set is loaded (empty when it has none). Drawings that predate this module
// are migrated to the symbol the chart is showing when first seen, so nothing
// already drawn is lost.
import type { Vela } from '@luxalgo/vela';
import type { VelaWorkspace } from '@luxalgo/vela/workspace';
import { normalizeSymbol } from '../market/feed';
import { load, save } from './storage';

const STORE_KEY = 'drawingsBySymbol';
const POLL_MS = 700;

type DrawingDoc = unknown;
type Store = Record<string, DrawingDoc>;

interface CellState {
    symbol: string;
    /** JSON of the drawings as last saved/applied, to spot edits by polling. */
    snapshot: string;
    applying: boolean;
}

let store: Store = load<Store>(STORE_KEY, {});
if (!store || typeof store !== 'object' || Array.isArray(store)) store = {};

const states = new Map<Vela, CellState>();

function persist(): void {
    save(STORE_KEY, store);
}

function snapshotOf(chart: Vela): string {
    return JSON.stringify(chart.drawings.toJSON());
}

function applyDoc(chart: Vela, state: CellState, doc: DrawingDoc): void {
    state.applying = true;
    try {
        chart.drawings.fromJSON(doc ?? null);
        state.snapshot = snapshotOf(chart);
    } finally {
        state.applying = false;
    }
}

/** Save the chart's current drawings under its tracked symbol, if they changed. */
function saveCurrent(chart: Vela, state: CellState): void {
    if (state.applying || !state.symbol) return;
    const doc = chart.drawings.toJSON();
    const snapshot = JSON.stringify(doc);
    if (snapshot === state.snapshot) return;
    state.snapshot = snapshot;
    store[state.symbol] = doc;
    persist();
    // Another cell showing the same symbol shows the same drawings.
    for (const [other, otherState] of states) {
        if (other !== chart && otherState.symbol === state.symbol) applyDoc(other, otherState, doc);
    }
}

function bind(chart: Vela): void {
    if (states.has(chart)) return;
    const symbol = normalizeSymbol(chart.market.symbol ?? '');
    const state: CellState = { symbol, snapshot: '', applying: false };
    states.set(chart, state);

    if (symbol && symbol in store) {
        // The per-symbol store is the source of truth once it exists; the
        // workspace document may still carry the last symbol's set.
        applyDoc(chart, state, store[symbol]);
    } else {
        // Migration: drawings already on the chart (drawn before this module
        // existed, or restored from the workspace) belong to the symbol the
        // chart is showing now.
        state.snapshot = snapshotOf(chart);
        if (symbol && chart.drawings.all().length) {
            store[symbol] = chart.drawings.toJSON();
            persist();
        }
    }

    chart.on('market:changed', ({ symbol: nextRaw }) => {
        const next = normalizeSymbol(nextRaw ?? '');
        if (!next || next === state.symbol) return; // timeframe-only switch
        saveCurrent(chart, state);
        state.symbol = next;
        applyDoc(chart, state, store[next] ?? null);
    });
}

/**
 * Track every chart cell of the workspace (including cells added by a layout
 * change) and swap drawing sets on symbol switches. Edits are picked up by a
 * light poll of the serialized drawings, which covers create / move / style /
 * delete / undo without depending on individual drawing events.
 */
export function registerDrawingsBySymbol(ws: VelaWorkspace): void {
    const syncCells = (): void => {
        const charts = new Set(ws.cells().map((cell) => cell.chart));
        for (const chart of charts) bind(chart);
        for (const [chart, state] of [...states]) {
            if (!charts.has(chart)) {
                saveCurrent(chart, state);
                states.delete(chart);
            }
        }
        for (const [chart, state] of states) saveCurrent(chart, state);
    };
    syncCells();
    window.setInterval(syncCells, POLL_MS);
    window.addEventListener('beforeunload', () => {
        for (const [chart, state] of states) saveCurrent(chart, state);
    });
}
