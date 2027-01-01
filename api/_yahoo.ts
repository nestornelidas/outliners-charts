// Yahoo Finance chart API (unofficial, no API key) for real, non-tokenized stocks, indices
// and futures: AAPL, SAN.MC, ^IBEX, ^GSPC, GC=F (gold), HG=F (copper)…
//   GET /api/yahoo?symbol=AAPL&interval=1d&range=5y
// Browsers cannot call Yahoo directly (no CORS), so the app goes through this proxy: the
// Vite dev/preview server locally and a Vercel serverless function online (api/yahoo.ts).
// Responses are cached in memory per instance; Yahoo may rate-limit cloud IPs (HTTP 429),
// in which case the last good copy is served stale when there is one.
export interface YahooBar {
    time: number; // ms epoch, bar open
    open: number;
    high: number;
    low: number;
    close: number;
    volume?: number;
}

export interface YahooPayload {
    symbol: string;
    currency?: string;
    exchange?: string;
    timezone?: string;
    instrumentType?: string;
    regularMarketPrice?: number;
    previousClose?: number;
    bars: YahooBar[];
    stale?: boolean;
    /** 'bme' for the IBEX Medium/Small Cap daily history served from BME (below). */
    source?: string;
}

const INTERVALS = new Set(['1m', '2m', '5m', '15m', '30m', '60m', '90m', '1d', '5d', '1wk', '1mo', '3mo']);
const RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', '10y', 'ytd', 'max']);
const SYMBOL_RE = /^[A-Za-z0-9^=.\-]{1,24}$/;

const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HEADERS = {
    'User-Agent': UA,
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    Referer: 'https://finance.yahoo.com/',
    Origin: 'https://finance.yahoo.com',
};

// Yahoo increasingly 429s datacenter IPs (Vercel) without a session cookie + crumb.
// Best effort: fetch both once and reuse; if that fails, plain requests still go out.
let session: { cookie: string; crumb: string } | null = null;
async function yahooSession(): Promise<{ cookie: string; crumb: string } | null> {
    if (session) return session;
    try {
        const seed = await fetch('https://fc.yahoo.com', { headers: HEADERS, signal: AbortSignal.timeout(10_000) });
        const cookie = (seed.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
        if (!cookie) return null;
        const res = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
            headers: { ...HEADERS, Cookie: cookie },
            signal: AbortSignal.timeout(10_000),
        });
        const crumb = (await res.text()).trim();
        if (!res.ok || !crumb || crumb.length > 64) return null;
        session = { cookie, crumb };
        return session;
    } catch {
        return null;
    }
}

/** Cache lifetime by bar size: intraday refreshes often, daily+ rarely. */
function ttlMs(interval: string): number {
    if (interval === '1m' || interval === '2m') return 60_000;
    if (interval.endsWith('m')) return 5 * 60_000;
    if (interval === '1d' || interval === '5d') return 30 * 60_000;
    return 6 * 60 * 60_000;
}

const cache = new Map<string, { until: number; payload: YahooPayload }>();
const inflight = new Map<string, Promise<YahooPayload>>();

interface YahooChart {
    chart?: {
        result?: Array<{
            meta?: Record<string, unknown>;
            timestamp?: number[];
            indicators?: { quote?: Array<Record<string, Array<number | null>>> };
        }> | null;
        error?: { code?: string; description?: string } | null;
    };
}

async function fetchYahoo(symbol: string, interval: string, range: string): Promise<YahooPayload> {
    const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false`;
    let lastError = '';
    const sess = await yahooSession();
    const attempts: Array<{ host: string; auth: boolean }> = [
        { host: 'query1.finance.yahoo.com', auth: !!sess },
        { host: 'query2.finance.yahoo.com', auth: !!sess },
        { host: 'query1.finance.yahoo.com', auth: false },
        { host: 'query2.finance.yahoo.com', auth: false },
    ];
    for (const [i, attempt] of attempts.entries()) {
        const host = attempt.host;
        try {
            if (i > 0) await new Promise((r) => setTimeout(r, 600 * i));
            const url = `https://${host}${path}${attempt.auth && sess ? `&crumb=${encodeURIComponent(sess.crumb)}` : ''}`;
            const res = await fetch(url, {
                headers: attempt.auth && sess ? { ...HEADERS, Cookie: sess.cookie } : HEADERS,
                signal: AbortSignal.timeout(20_000),
            });
            if (res.status === 429) {
                lastError = 'Yahoo Finance ha limitado las peticiones (429) desde este servidor; inténtalo de nuevo en unos minutos.';
                continue;
            }
            if (res.status === 404) throw new Error(`Yahoo Finance no conoce el símbolo «${symbol}».`);
            if (!res.ok) {
                lastError = `Yahoo Finance respondió ${res.status}.`;
                continue;
            }
            const body = (await res.json()) as YahooChart;
            const result = body.chart?.result?.[0];
            if (!result) {
                const desc = body.chart?.error?.description;
                throw new Error(desc ? `Yahoo Finance: ${desc}` : `Yahoo Finance no devolvió datos para «${symbol}».`);
            }
            const meta = result.meta ?? {};
            const quote = result.indicators?.quote?.[0] ?? {};
            const bars: YahooBar[] = [];
            (result.timestamp ?? []).forEach((t, i) => {
                const open = quote.open?.[i];
                const high = quote.high?.[i];
                const low = quote.low?.[i];
                const close = quote.close?.[i];
                if (open == null || high == null || low == null || close == null) return;
                const volume = quote.volume?.[i];
                bars.push({
                    time: t * 1000,
                    open,
                    high,
                    low,
                    close,
                    ...(volume != null ? { volume } : {}),
                });
            });
            if (!bars.length) throw new Error(`Yahoo Finance no tiene velas de «${symbol}» en ese rango.`);
            return {
                symbol: String(meta.symbol ?? symbol),
                currency: typeof meta.currency === 'string' ? meta.currency : undefined,
                exchange: typeof meta.fullExchangeName === 'string' ? meta.fullExchangeName : undefined,
                timezone: typeof meta.exchangeTimezoneName === 'string' ? meta.exchangeTimezoneName : undefined,
                instrumentType: typeof meta.instrumentType === 'string' ? meta.instrumentType : undefined,
                regularMarketPrice: typeof meta.regularMarketPrice === 'number' ? meta.regularMarketPrice : undefined,
                previousClose:
                    typeof meta.chartPreviousClose === 'number'
                        ? meta.chartPreviousClose
                        : typeof meta.previousClose === 'number'
                          ? meta.previousClose
                          : undefined,
                bars,
            };
        } catch (err) {
            if (err instanceof Error && /no conoce|no devolvió|no tiene velas/.test(err.message)) throw err;
            lastError = err instanceof Error ? err.message : String(err);
        }
    }
    throw new Error(lastError || 'Yahoo Finance no respondió.');
}

// ── Monthly bars: Yahoo ignores the interval when range=max ────────────────
// With range=max Yahoo picks the granularity by history length (~150–400
// bars), whatever interval was asked: a short-history symbol (IB01L.XC, from
// 2022) comes back WEEKLY and a long one (AAPL, from 1984) QUARTERLY, both
// labelled 1mo. Weekly bars are aggregated into real months here, keeping the
// full history; quarterly bars cannot be split back, so those fall back to
// range=10y, which does return true monthly bars.
function medianGapDays(bars: YahooBar[]): number {
    if (bars.length < 3) return 31;
    const gaps = bars
        .slice(1)
        .map((bar, i) => (bar.time - bars[i]!.time) / 86_400_000)
        .sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)]!;
}

function aggregateMonths(bars: YahooBar[]): YahooBar[] {
    const out: YahooBar[] = [];
    for (const bar of bars) {
        const date = new Date(bar.time);
        const time = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
        const last = out[out.length - 1];
        if (last && last.time === time) {
            last.high = Math.max(last.high, bar.high);
            last.low = Math.min(last.low, bar.low);
            last.close = bar.close;
            if (bar.volume != null) last.volume = (last.volume ?? 0) + bar.volume;
        } else {
            out.push({ ...bar, time });
        }
    }
    return out;
}

async function fetchMonthly(symbol: string): Promise<YahooPayload> {
    const payload = await fetchYahoo(symbol, '1mo', 'max');
    const gap = medianGapDays(payload.bars);
    if (gap < 20) return { ...payload, bars: aggregateMonths(payload.bars) };
    if (gap > 40) return fetchYahoo(symbol, '1mo', '10y');
    return payload;
}

// ── IBEX Medium / Small Cap daily history from BME ───────────────────────────
// Yahoo only serves ONE daily/weekly/monthly bar for INDC.MC / INDS.MC (its
// intraday bars are fine), so those two indices had no analysable history.
// BME's own website loads its historical chart from a public, keyless service
// (apiweb.bolsasymercados.es) with 5 years of daily OHLC by ISIN; weekly and
// monthly bars are aggregated from that daily series here. Intraday keeps
// coming from Yahoo, and Yahoo's latest daily bar is merged in so today's
// session still updates before BME publishes the official close. If BME
// fails, getYahoo falls back to Yahoo (the single bar) marked stale.
const BME_INDICES: Record<string, { isin: string; name: string }> = {
    'INDC.MC': { isin: 'ES0SI0000013', name: 'IBEX MEDIUM CAP' },
    'INDS.MC': { isin: 'ES0SI0000021', name: 'IBEX SMALL CAP' },
};
const BME_INTERVALS = new Set(['1d', '1wk', '1mo', '3mo']);

/** 09:00 Europe/Madrid on a YYYYMMDD date, as ms epoch (CET/CEST by EU rules). */
function madridOpenMs(yyyymmdd: string): number {
    const y = Number(yyyymmdd.slice(0, 4));
    const m = Number(yyyymmdd.slice(4, 6));
    const d = Number(yyyymmdd.slice(6, 8));
    const lastSunday = (year: number, month: number): number => {
        const last = new Date(Date.UTC(year, month, 0));
        return last.getUTCDate() - last.getUTCDay();
    };
    const cest =
        (m > 3 && m < 10) ||
        (m === 3 && d > lastSunday(y, 3)) ||
        (m === 10 && d < lastSunday(y, 10));
    return Date.UTC(y, m - 1, d, 9 - (cest ? 2 : 1));
}

function yyyymmdd(date: Date): string {
    return date.toISOString().slice(0, 10).replaceAll('-', '');
}

interface BmeRow {
    date?: string;
    open?: number;
    high?: number;
    low?: number;
    close?: number;
}

async function fetchBmeDaily(isin: string): Promise<YahooBar[]> {
    const now = new Date();
    const from = `${now.getUTCFullYear() - 6}0101`;
    const to = yyyymmdd(new Date(now.getTime() + 24 * 60 * 60 * 1000));
    const params = new URLSearchParams({ pageSize: '0', page: '0', ISIN: isin, from, to, type: 'V' });
    const res = await fetch(`https://apiweb.bolsasymercados.es/Market/v1/EQ/HistoricalIndicesPrices?${params}`, {
        headers: {
            'User-Agent': UA,
            Accept: 'application/json, text/plain, */*',
            'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
            Origin: 'https://www.bolsasymercados.es',
            Referer: 'https://www.bolsasymercados.es/',
        },
        signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`BME respondió ${res.status} al pedir el histórico del índice.`);
    const body = (await res.json()) as { data?: BmeRow[] };
    const byDate = new Map<string, YahooBar>();
    for (const row of body.data ?? []) {
        if (!row.date || !/^\d{8}$/.test(row.date)) continue;
        const { open, high, low, close } = row;
        if (open == null || high == null || low == null || close == null) continue;
        byDate.set(row.date, { time: madridOpenMs(row.date), open, high, low, close });
    }
    const bars = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, bar]) => bar);
    if (!bars.length) throw new Error('BME no devolvió histórico para el índice.');
    return bars;
}

/** Replace/append the latest session with Yahoo's daily bar (live before BME closes). */
async function mergeYahooLatest(symbol: string, bars: YahooBar[]): Promise<YahooBar[]> {
    try {
        const yahoo = await fetchYahoo(symbol, '1d', '5d');
        const latest = yahoo.bars[yahoo.bars.length - 1];
        if (!latest) return bars;
        const madridDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' })
            .format(new Date(latest.time))
            .replaceAll('-', '');
        const bar: YahooBar = {
            time: madridOpenMs(madridDate),
            open: latest.open,
            high: latest.high,
            low: latest.low,
            close: latest.close,
        };
        const last = bars[bars.length - 1]!;
        if (bar.time > last.time) return [...bars, bar];
        if (bar.time === last.time) return [...bars.slice(0, -1), bar];
        return bars;
    } catch {
        return bars; // BME history alone is still the point of this source.
    }
}

function aggregateBme(daily: YahooBar[], interval: string): YahooBar[] {
    if (interval === '1d') return daily;
    const out: YahooBar[] = [];
    for (const bar of daily) {
        const date = new Date(bar.time);
        const y = date.getUTCFullYear();
        const m = date.getUTCMonth();
        let bucket: string;
        if (interval === '1wk') {
            const monday = new Date(Date.UTC(y, m, date.getUTCDate() - ((date.getUTCDay() + 6) % 7)));
            bucket = yyyymmdd(monday);
        } else if (interval === '1mo') {
            bucket = `${y}${String(m + 1).padStart(2, '0')}01`;
        } else {
            bucket = `${y}${String(Math.floor(m / 3) * 3 + 1).padStart(2, '0')}01`;
        }
        const time = madridOpenMs(bucket);
        const last = out[out.length - 1];
        if (last && last.time === time) {
            last.high = Math.max(last.high, bar.high);
            last.low = Math.min(last.low, bar.low);
            last.close = bar.close;
        } else {
            out.push({ ...bar, time });
        }
    }
    return out;
}

const RANGE_DAYS: Record<string, number> = {
    '1d': 2, '5d': 7, '1mo': 32, '3mo': 95, '6mo': 190, '1y': 370, '2y': 740, '5y': 1900,
};

async function fetchBme(symbol: string, interval: string, range: string): Promise<YahooPayload> {
    const index = BME_INDICES[symbol]!;
    const daily = await mergeYahooLatest(symbol, await fetchBmeDaily(index.isin));
    let bars = aggregateBme(daily, interval);
    const days = RANGE_DAYS[range];
    if (days != null) bars = bars.filter((b) => b.time >= Date.now() - days * 24 * 60 * 60 * 1000);
    if (range === 'ytd') bars = bars.filter((b) => new Date(b.time).getUTCFullYear() === new Date().getUTCFullYear());
    if (!bars.length) throw new Error(`BME no tiene velas de «${symbol}» en ese rango.`);
    return {
        symbol,
        currency: 'EUR',
        exchange: 'Bolsa de Madrid',
        timezone: 'Europe/Madrid',
        instrumentType: 'INDEX',
        regularMarketPrice: daily[daily.length - 1]!.close,
        previousClose: daily[daily.length - 2]?.close,
        bars,
        source: 'bme',
    };
}

// ── Symbol search ─────────────────────────────────────────────────────────────
// Yahoo's unofficial search endpoint (no API key), so the pickers can find real
// symbols beyond the curated catalog in src/market/yahoo.ts (UUUU, CASH.MC…).
// `lang=es-ES&region=ES` matters: searching «CASH» then also returns CASH.MC
// (Prosegur Cash, Bolsa de Madrid), which the default region leaves out.
// Plain requests go first (they answer in well under a second and need no
// session); the cookie+crumb session above is only a fallback for 429s. No
// cookie is ever set on our own response — this is a read-only lookup, cached
// per instance, and the client falls back to the local catalog on any failure.
export interface YahooSearchResult {
    symbol: string;
    name: string;
    exchange: string;
    /** App instrument class: stock | etf | index | futures | forex. */
    type: string;
}

const SEARCH_TYPES: Record<string, string> = {
    EQUITY: 'stock',
    ETF: 'etf',
    INDEX: 'index',
    FUTURE: 'futures',
    CURRENCY: 'forex',
    // OPTION / MUTUALFUND / CRYPTOCURRENCY are left out on purpose: options and
    // funds are not chartable here, and crypto already has Binance/Coinbase/
    // Hyperliquid as its sources.
};
const SEARCH_QUERY_RE = /^[\p{L}\p{N}\s.^=\-'/&]{2,40}$/u;
const SEARCH_TTL_MS = 30 * 60_000;
const searchCache = new Map<string, { until: number; results: YahooSearchResult[] }>();
const searchInflight = new Map<string, Promise<YahooSearchResult[]>>();

interface YahooSearchBody {
    quotes?: Array<{
        symbol?: string;
        shortname?: string;
        longname?: string;
        exchDisp?: string;
        quoteType?: string;
    }>;
}

async function fetchYahooSearch(query: string): Promise<YahooSearchResult[]> {
    const params = new URLSearchParams({
        q: query,
        quotesCount: '20',
        newsCount: '0',
        enableFuzzyQuery: 'false',
        lang: 'es-ES',
        region: 'ES',
    });
    const path = `/v1/finance/search?${params}`;
    let lastError = '';
    const attempts: Array<{ host: string; auth: boolean }> = [
        { host: 'query1.finance.yahoo.com', auth: false },
        { host: 'query2.finance.yahoo.com', auth: false },
        { host: 'query1.finance.yahoo.com', auth: true },
    ];
    for (const attempt of attempts) {
        try {
            const sess = attempt.auth ? await yahooSession() : null;
            if (attempt.auth && !sess) continue;
            const url = `https://${attempt.host}${path}${sess ? `&crumb=${encodeURIComponent(sess.crumb)}` : ''}`;
            const res = await fetch(url, {
                headers: sess ? { ...HEADERS, Cookie: sess.cookie } : HEADERS,
                // Search must stay snappy: a slow answer is worth less than the
                // local catalog the client already shows.
                signal: AbortSignal.timeout(5_000),
            });
            if (!res.ok) {
                lastError = `Yahoo Finance respondió ${res.status} al buscar.`;
                continue;
            }
            const body = (await res.json()) as YahooSearchBody;
            const upper = query.toUpperCase();
            const rank = (symbol: string): number => (symbol === upper ? 0 : symbol.startsWith(upper) ? 1 : 2);
            return (body.quotes ?? [])
                .flatMap((q) => {
                    const symbol = (q.symbol ?? '').trim().toUpperCase();
                    const type = SEARCH_TYPES[q.quoteType ?? ''];
                    // Only symbols the chart endpoint can actually load.
                    if (!type || !SYMBOL_RE.test(symbol)) return [];
                    return [{
                        symbol,
                        name: (q.longname ?? q.shortname ?? symbol).trim(),
                        exchange: (q.exchDisp ?? '').trim(),
                        type,
                    }];
                })
                .sort((a, b) => rank(a.symbol) - rank(b.symbol))
                .slice(0, 12);
        } catch (err) {
            lastError = err instanceof Error ? err.message : String(err);
        }
    }
    throw new Error(lastError || 'Yahoo Finance no respondió al buscar.');
}

export async function searchYahoo(queryRaw: string): Promise<YahooSearchResult[]> {
    const query = queryRaw.trim().replace(/\s+/g, ' ');
    if (!SEARCH_QUERY_RE.test(query)) return [];
    const key = query.toUpperCase();
    const hit = searchCache.get(key);
    if (hit && Date.now() < hit.until) return hit.results;
    const pending = searchInflight.get(key);
    if (pending) return pending;
    const promise = fetchYahooSearch(query)
        .then((results) => {
            searchCache.set(key, { until: Date.now() + SEARCH_TTL_MS, results });
            return results;
        })
        .catch((err: unknown) => {
            if (hit) return hit.results; // serve the last good answer stale
            throw err;
        })
        .finally(() => searchInflight.delete(key));
    searchInflight.set(key, promise);
    return promise;
}

export async function getYahoo(symbolRaw: string, interval: string, range: string): Promise<YahooPayload> {
    const symbol = symbolRaw.trim().toUpperCase();
    if (!SYMBOL_RE.test(symbol)) throw new Error(`Símbolo no válido: «${symbolRaw}».`);
    if (!INTERVALS.has(interval) || !RANGES.has(range)) throw new Error('Intervalo o rango no válido.');
    const bme = BME_INDICES[symbol] != null && BME_INTERVALS.has(interval);
    const monthly = !bme && interval === '1mo' && range === 'max';
    // Versioned key: instances alive across the BME deploy still hold Yahoo's
    // single-bar weekly/monthly payloads under the plain key (6 h TTL), and
    // instances alive across the monthly fix hold weekly bars labelled 1mo.
    const key = `${bme ? 'bme1|' : monthly ? 'm1|' : ''}${symbol}|${interval}|${range}`;
    const hit = cache.get(key);
    if (hit && Date.now() < hit.until) return hit.payload;
    const pending = inflight.get(key);
    if (pending) return pending;
    const fetched = bme
        ? fetchBme(symbol, interval, range).catch(async () => ({ ...(await fetchYahoo(symbol, interval, range)), stale: true }))
        : monthly
          ? fetchMonthly(symbol)
          : fetchYahoo(symbol, interval, range);
    const promise = fetched
        .then((payload) => {
            cache.set(key, { until: Date.now() + (bme ? 5 * 60_000 : ttlMs(interval)), payload });
            return payload;
        })
        .catch((err: unknown) => {
            if (hit) return { ...hit.payload, stale: true }; // serve last good copy on 429/outage
            throw err;
        })
        .finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
}
