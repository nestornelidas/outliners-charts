// Remote results inside Vela's main symbol search (and the compare picker,
// which shares it). Vela's picker filters the providers' enumerated catalogs
// and has no async search hook, so Yahoo results beyond the curated catalog
// (UUUU, CASH.MC…) are injected through the official seams it does offer:
// a provider whose `listSymbols()` returns the latest remote results, with
// each descriptor's `prefix` set to YAHOO/FX so picking a row loads exactly
// `YAHOO:UUUU` / `FX:EURMXN` through the real providers. The catalogs stay
// untouched and remain the instant results and the offline fallback.
//
// One contained quirk: the picker only repaints on a query change, so after
// swapping the injected set we nudge the input with a trailing space and back
// (invisible, same query) — only while it is still focused, unchanged since
// the search started and with the caret at the end. If the user has moved on,
// the results simply appear on their next keystroke.
import type { BarRange, DataProvider, OHLCV, ProviderInfo, SymbolDescriptor, SymbolInfo } from '@luxalgo/vela';
import type { VelaWorkspace } from '@luxalgo/vela/workspace';
import { YahooProvider, YAHOO_CATALOG } from '../market/yahoo';
import { FxProvider } from '../market/fx';
import { searchRemoteSymbols, type RemoteSymbol } from '../market/yahoo-search';

/** Internal provider id; filtered out of the watchlist index (it merges remote results itself). */
export const YAHOO_SEARCH_PROVIDER = 'yahoosearch';

const DEBOUNCE_MS = 350;

class YahooSearchProvider implements DataProvider {
    private readonly yahoo = new YahooProvider();
    constructor(private readonly descriptors: SymbolDescriptor[]) {}
    info(): ProviderInfo {
        return { name: YAHOO_SEARCH_PROVIDER, displayName: 'Yahoo Finance', capabilities: { enumerate: true, stream: true, symbolInfo: true } };
    }
    async listSymbols(): Promise<SymbolDescriptor[]> {
        return this.descriptors;
    }
    async getSymbolInfo(ticker: string): Promise<SymbolInfo | undefined> {
        return this.yahoo.getSymbolInfo(ticker);
    }
    async getBars(ticker: string, timeframe: string, range: BarRange): Promise<OHLCV[]> {
        return this.yahoo.getBars(ticker, timeframe, range);
    }
    subscribe(ticker: string, timeframe: string, onBar: (bar: OHLCV) => void): () => void {
        return this.yahoo.subscribe(ticker, timeframe, onBar);
    }
}

// Catalog rows already show for these; injecting them again would duplicate
// the row (Vela dedupes by venue+ticker, and the injected venue spelling
// differs from the catalog provider's).
const yahooCatalog = new Set(YAHOO_CATALOG.map((e) => e.ticker));
let fxCatalog: Set<string> | null = null;
void new FxProvider('fx').listSymbols().then((list) => {
    fxCatalog = new Set(list.map((d) => d.ticker));
});
const beyondCatalog = (r: RemoteSymbol): boolean =>
    (r.provider === 'yahoo' ? !yahooCatalog.has(r.ticker) : !(fxCatalog?.has(r.ticker) ?? false));

const descriptorOf = (r: RemoteSymbol): SymbolDescriptor => ({
    ticker: r.ticker,
    description: r.description,
    type: r.type,
    prefix: r.provider === 'fx' ? 'FX' : 'YAHOO',
});

export function registerYahooSymbolSearch(ws: VelaWorkspace): void {
    let timer = 0;
    let sequence = 0;
    let nudging = false;
    let injectedKey = '';
    let registered = false;
    let swapping: Promise<void> = Promise.resolve();

    const swap = (results: RemoteSymbol[]): Promise<void> => {
        const descriptors = results.filter(beyondCatalog).map(descriptorOf);
        const key = descriptors.map((d) => `${d.prefix}:${d.ticker}`).join('|');
        if (key === injectedKey) return swapping;
        injectedKey = key;
        swapping = swapping.then(async () => {
            try {
                if (registered) ws.chart.data.unregisterProvider(YAHOO_SEARCH_PROVIDER);
                registered = false;
                if (descriptors.length) {
                    await ws.chart.data.registerProvider(YAHOO_SEARCH_PROVIDER, new YahooSearchProvider(descriptors));
                    registered = true;
                }
            } catch {
                registered = false; // the catalog search keeps working regardless
            }
        });
        return swapping;
    };

    const nudge = (input: HTMLInputElement, typed: string): void => {
        if (!input.isConnected || document.activeElement !== input || input.value !== typed) return;
        // Never nudge a closed picker: Vela reads input on a closed picker as
        // type-to-search and would reopen the dialog the user just left.
        const dialog = input.closest('[data-slot="dialog-content"]');
        if (dialog && dialog.getAttribute('data-state') !== 'open') return;
        if (!input.getClientRects().length) return;
        if (input.selectionStart !== null && input.selectionStart !== input.value.length) return;
        nudging = true;
        try {
            input.value = `${typed} `;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.value = typed;
            input.dispatchEvent(new Event('input', { bubbles: true }));
        } finally {
            nudging = false;
        }
    };

    // Choosing (Enter/click) or leaving (Escape) ends the search: a late
    // answer must not repaint — or reopen — a picker that is already gone.
    const cancelPending = (): void => {
        sequence++;
        window.clearTimeout(timer);
    };
    // Main symbol search (.vela-sp-input) and compare picker (.vela-cp-input).
    const isPickerInput = (el: EventTarget | null): el is HTMLInputElement =>
        el instanceof HTMLInputElement && (el.classList.contains('vela-sp-input') || el.classList.contains('vela-cp-input'));
    document.addEventListener('keydown', (event) => {
        if (isPickerInput(event.target) && (event.key === 'Enter' || event.key === 'Escape')) cancelPending();
    }, true);
    document.addEventListener('click', (event) => {
        const el = event.target instanceof Element ? event.target : null;
        if (el?.closest('[data-slot="dialog-content"] button') && !el.closest('[role="tab"]')) cancelPending();
    }, true);

    document.addEventListener('input', (event) => {
        if (nudging) return;
        const input = event.target;
        if (!isPickerInput(input)) return;
        const typed = input.value;
        const mine = ++sequence;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
            void searchRemoteSymbols(typed).then(async (results) => {
                if (mine !== sequence) return; // a newer query superseded this one
                await swap(results);
                if (mine === sequence) nudge(input, typed);
            });
        }, DEBOUNCE_MS);
    });
}
