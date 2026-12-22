// Remote symbol search for the pickers: real Yahoo Finance symbols beyond the
// curated catalog (UUUU in the US, CASH.MC in Madrid…), through /api/yahoo-search
// (server/yahoo.ts locally, a Vercel function online). The local catalogs stay
// the instant results and the fallback: any failure here resolves to «no remote
// results» and the picker keeps showing what it already had. No API key, no
// cookies, no tracking — one same-origin GET per debounced query, cached here.
import { parsePair } from './fx';
import { FX_CURRENCIES } from './macro-catalog';

export interface RemoteSymbol {
    /** Full app symbol, ready to chart or add: `YAHOO:UUUU`, `FX:EURMXN`. */
    symbol: string;
    ticker: string;
    description: string;
    type: string;
    provider: 'yahoo' | 'fx';
}

interface ApiResult {
    symbol: string;
    name: string;
    exchange: string;
    type: string;
}

const fold = (t: string): string =>
    t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

interface ParsedQuery {
    /** What to ask Yahoo, or null when a remote search makes no sense. */
    yahooQuery: string | null;
    /** FX pair when the query names one exactly (`EURMXN` → EUR/MXN). */
    pair: [string, string] | null;
    /** The query as typed, for descriptions that must echo it to be found. */
    typed: string;
}

export function parseSearchQuery(raw: string): ParsedQuery {
    const typed = raw.trim().replace(/\s+/g, ' ');
    const prefixed = /^(YAHOO|FX_IDC|FX):(.+)$/i.exec(typed);
    const core = (prefixed?.[2] ?? typed).trim();
    // A six-letter pair only counts when both sides are real covered currencies
    // typed exactly — «CASHMC» must not become a pair, and a mistyped code
    // («EURMEX» for EUR/MXN) returns nothing instead of being corrected.
    let pair: [string, string] | null = null;
    let mistypedPair = false;
    if (/^[A-Za-z]{3}[\s/_-]?[A-Za-z]{3}$/.test(core)) {
        const parsed = parsePair(core);
        if (parsed && parsed[0] in FX_CURRENCIES && parsed[1] in FX_CURRENCIES) {
            if (fold(core) === fold(`${parsed[0]}${parsed[1]}`)) pair = parsed;
            else mistypedPair = true; // parsePair corrected an alias (MEX→MXN)
        }
    }
    let yahooQuery: string | null = core;
    if (prefixed && !/^(YAHOO|FX_IDC|FX)$/i.test(prefixed[1]!)) yahooQuery = null;
    if (/^[A-Za-z][A-Za-z0-9_]*:/.test(typed) && !prefixed) yahooQuery = null; // BINANCE:… and friends
    if (/[*+()]/.test(typed)) yahooQuery = null; // macro expressions are not a search
    if (core.length < 2 || /^\d+$/.test(core)) yahooQuery = null;
    if (/(USDT|USDC|BUSD)$/i.test(core.replace(/[\s/_-]/g, ''))) yahooQuery = null; // crypto pairs: Binance's turf
    if (mistypedPair) yahooQuery = null;
    else if (pair && prefixed && /^FX/i.test(prefixed[1]!)) yahooQuery = `${pair[0]}${pair[1]}=X`;
    return { yahooQuery, pair, typed };
}

const CACHE_MS = 5 * 60_000;
const FAILURE_CACHE_MS = 30_000;
const cache = new Map<string, { until: number; results: RemoteSymbol[] }>();
const inflight = new Map<string, Promise<RemoteSymbol[]>>();

function toRemote(results: ApiResult[], parsed: ParsedQuery): RemoteSymbol[] {
    const out: RemoteSymbol[] = [];
    if (parsed.pair) {
        const [base, quote] = parsed.pair;
        out.push({
            symbol: `FX:${base}${quote}`,
            ticker: `${base}${quote}`,
            description: `${base} / ${quote} · forex (Yahoo)`,
            type: 'forex',
            provider: 'fx',
        });
    }
    for (const r of results) {
        const ticker = r.symbol.toUpperCase();
        let description = `${r.name}${r.exchange ? ` · ${r.exchange}` : ''} · Yahoo (puede ir con retraso)`;
        // Vela's picker filters rows by the typed text: a result Yahoo matched
        // by company name («santander» → SAN.MC) already carries that name, but
        // one matched some other way would be filtered straight back out.
        const typedCore = parsed.typed.replace(/^(YAHOO|FX_IDC|FX):/i, '');
        if (typedCore && !fold(`${ticker} ${description}`).includes(fold(typedCore))) {
            description += ` · ${typedCore.toUpperCase()}`;
        }
        out.push({ symbol: `YAHOO:${ticker}`, ticker, description, type: r.type, provider: 'yahoo' });
    }
    return out;
}

/**
 * Remote results for a typed query (debounce at the call site). Never rejects:
 * offline, rate-limited or unknown queries all resolve to an empty list.
 */
export function searchRemoteSymbols(raw: string): Promise<RemoteSymbol[]> {
    const parsed = parseSearchQuery(raw);
    if (!parsed.yahooQuery) return Promise.resolve(parsed.pair ? toRemote([], parsed) : []);
    const key = parsed.yahooQuery.toUpperCase();
    const hit = cache.get(key);
    if (hit && Date.now() < hit.until) return Promise.resolve(hit.results);
    const pending = inflight.get(key);
    if (pending) return pending;
    const promise = (async (): Promise<RemoteSymbol[]> => {
        try {
            const res = await fetch(`/api/yahoo-search?q=${encodeURIComponent(parsed.yahooQuery!)}`, {
                signal: AbortSignal.timeout(7_000),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const body = (await res.json()) as { results?: ApiResult[] };
            const results = toRemote(Array.isArray(body.results) ? body.results : [], parsed);
            cache.set(key, { until: Date.now() + CACHE_MS, results });
            return results;
        } catch {
            // Silent fallback to the local catalog; brief negative cache so a
            // Yahoo outage is not retried on every keystroke.
            const results = parsed.pair ? toRemote([], parsed) : [];
            cache.set(key, { until: Date.now() + FAILURE_CACHE_MS, results });
            return results;
        } finally {
            inflight.delete(key);
        }
    })();
    inflight.set(key, promise);
    return promise;
}
