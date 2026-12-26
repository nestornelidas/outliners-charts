// Real, non-tokenized stocks, indices and futures from Yahoo Finance (unofficial chart
// API, no key), through the /api/yahoo proxy (server/yahoo.ts locally, Vercel function
// online). Symbols keep Yahoo's spelling: YAHOO:AAPL, YAHOO:SAN.MC, YAHOO:^IBEX,
// YAHOO:^GSPC, YAHOO:GC=F (gold), YAHOO:HG=F (copper). Any Yahoo symbol can be typed;
// the curated list below only seeds the search. Quotes may be delayed depending on the
// exchange; this is not a real-time feed.
import type { BarRange, DataProvider, OHLCV, ProviderInfo, SymbolDescriptor, SymbolInfo } from '@luxalgo/vela';
import { workspace } from '../app/app';

interface CatalogEntry {
    ticker: string;
    description: string;
    type: string;
    currency: string;
}

const stock = (ticker: string, name: string, currency = 'USD'): CatalogEntry => ({
    ticker,
    description: `${name} · Yahoo (puede ir con retraso)`,
    type: 'stock',
    currency,
});
const index = (ticker: string, name: string, currency: string, source = 'Yahoo (puede ir con retraso)'): CatalogEntry => ({
    ticker,
    description: `${name} · índice · ${source}`,
    type: 'index',
    currency,
});
const future = (ticker: string, name: string): CatalogEntry => ({
    ticker,
    description: `${name} · futuro · Yahoo (puede ir con retraso)`,
    type: 'futures',
    currency: 'USD',
});

const forex = (pair: string): CatalogEntry => ({
    ticker: `${pair}=X`,
    description: `${pair.slice(0, 3)} / ${pair.slice(3)} · forex · Yahoo (puede ir con retraso)`,
    type: 'forex',
    currency: pair.slice(3),
});

export const YAHOO_CATALOG: CatalogEntry[] = [
    // Forex (también como FX:EURGBP, FX:EURMXN… cualquier par)
    forex('EURUSD'), forex('EURGBP'), forex('GBPEUR'), forex('EURMXN'), forex('GBPUSD'),
    forex('USDJPY'), forex('EURJPY'), forex('USDCHF'), forex('AUDUSD'), forex('USDCAD'),
    forex('NZDUSD'), forex('EURCHF'), forex('GBPJPY'), forex('USDMXN'),
    // Índices
    index('^IBEX', 'IBEX 35', 'EUR'),
    // Yahoo solo da una vela diaria de estos dos: el histórico diario/semanal/
    // mensual viene de BME en el proxy (api/_yahoo.ts), el intradía de Yahoo.
    index('INDC.MC', 'IBEX Medium Cap', 'EUR', 'BME en diario/semanal/mensual, Yahoo en intradía'),
    index('INDS.MC', 'IBEX Small Cap', 'EUR', 'BME en diario/semanal/mensual, Yahoo en intradía'),
    index('^GSPC', 'S&P 500', 'USD'),
    index('^IXIC', 'Nasdaq Composite', 'USD'),
    index('^NDX', 'Nasdaq-100', 'USD'),
    index('^DJI', 'Dow Jones Industrial', 'USD'),
    index('^STOXX50E', 'Euro Stoxx 50', 'EUR'),
    index('^GDAXI', 'DAX', 'EUR'),
    index('^FCHI', 'CAC 40', 'EUR'),
    index('^FTSE', 'FTSE 100', 'GBP'),
    index('^N225', 'Nikkei 225', 'JPY'),
    index('^VIX', 'VIX', 'USD'),
    // Materias primas (futuros)
    future('GC=F', 'Oro'),
    future('SI=F', 'Plata'),
    future('HG=F', 'Cobre'),
    future('CL=F', 'Petróleo WTI'),
    future('BZ=F', 'Petróleo Brent'),
    future('NG=F', 'Gas natural'),
    future('PL=F', 'Platino'),
    future('PA=F', 'Paladio'),
    future('ZW=F', 'Trigo'),
    future('ZC=F', 'Maíz'),
    // IBEX 35 / España (.MC)
    stock('SAN.MC', 'Banco Santander', 'EUR'),
    stock('BBVA.MC', 'BBVA', 'EUR'),
    stock('ITX.MC', 'Inditex', 'EUR'),
    stock('IBE.MC', 'Iberdrola', 'EUR'),
    stock('TEF.MC', 'Telefónica', 'EUR'),
    stock('REP.MC', 'Repsol', 'EUR'),
    stock('CABK.MC', 'CaixaBank', 'EUR'),
    stock('FER.MC', 'Ferrovial', 'EUR'),
    stock('AENA.MC', 'Aena', 'EUR'),
    stock('AMS.MC', 'Amadeus', 'EUR'),
    stock('ELE.MC', 'Endesa', 'EUR'),
    stock('NTGY.MC', 'Naturgy', 'EUR'),
    stock('IAG.MC', 'IAG (Iberia)', 'EUR'),
    stock('ACS.MC', 'ACS', 'EUR'),
    stock('CLNX.MC', 'Cellnex', 'EUR'),
    stock('GRF.MC', 'Grifols', 'EUR'),
    stock('MAP.MC', 'Mapfre', 'EUR'),
    stock('SAB.MC', 'Banco Sabadell', 'EUR'),
    stock('BKT.MC', 'Bankinter', 'EUR'),
    stock('ANA.MC', 'Acciona', 'EUR'),
    stock('ANE.MC', 'Acciona Energía', 'EUR'),
    stock('MEL.MC', 'Meliá Hotels', 'EUR'),
    stock('ROVI.MC', 'Laboratorios Rovi', 'EUR'),
    stock('LOG.MC', 'Logista', 'EUR'),
    stock('ENG.MC', 'Enagás', 'EUR'),
    stock('RED.MC', 'Redeia', 'EUR'),
    stock('SCYR.MC', 'Sacyr', 'EUR'),
    stock('MRL.MC', 'Merlin Properties', 'EUR'),
    stock('COL.MC', 'Inmobiliaria Colonial', 'EUR'),
    stock('UNI.MC', 'Unicaja', 'EUR'),
    stock('FDR.MC', 'Fluidra', 'EUR'),
    stock('PUIG.MC', 'Puig', 'EUR'),
    stock('IDR.MC', 'Indra', 'EUR'),
    stock('ACX.MC', 'Acerinox', 'EUR'),
    stock('MTS.MC', 'ArcelorMittal', 'EUR'),
    // Grandes EE. UU. y ETF
    stock('AAPL', 'Apple'),
    stock('MSFT', 'Microsoft'),
    stock('NVDA', 'NVIDIA'),
    stock('AMZN', 'Amazon'),
    stock('GOOGL', 'Alphabet'),
    stock('META', 'Meta Platforms'),
    stock('TSLA', 'Tesla'),
    stock('BRK-B', 'Berkshire Hathaway B'),
    stock('JPM', 'JPMorgan Chase'),
    stock('V', 'Visa'),
    stock('SPY', 'SPDR S&P 500 ETF'),
    stock('QQQ', 'Invesco QQQ (Nasdaq-100)'),
    stock('GLD', 'SPDR Gold Shares'),
];

const byTicker = new Map(YAHOO_CATALOG.map((e) => [e.ticker, e]));

/** App timeframe → Yahoo interval/range, aggregating client-side where Yahoo has no match. */
interface Mapping {
    interval: string;
    range: string;
    /** Aggregate this many Yahoo bars into one app bar (epoch-aligned buckets). */
    group?: number;
    groupMs?: number;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function mappingOf(timeframe: string): Mapping {
    switch (timeframe) {
        case '1':
            return { interval: '1m', range: '5d' };
        case '3':
            return { interval: '1m', range: '5d', group: 3, groupMs: 3 * MIN };
        case '5':
            return { interval: '5m', range: '1mo' };
        case '15':
            return { interval: '15m', range: '3mo' };
        case '30':
            return { interval: '30m', range: '3mo' };
        case '60':
        case '1H':
            return { interval: '60m', range: '2y' };
        case '120':
            return { interval: '60m', range: '2y', group: 2, groupMs: 2 * HOUR };
        case '240':
            return { interval: '60m', range: '2y', group: 4, groupMs: 4 * HOUR };
        case '360':
            return { interval: '60m', range: '2y', group: 6, groupMs: 6 * HOUR };
        case '480':
            return { interval: '60m', range: '2y', group: 8, groupMs: 8 * HOUR };
        case '720':
            return { interval: '60m', range: '2y', group: 12, groupMs: 12 * HOUR };
        case 'D':
        case '1D':
            return { interval: '1d', range: '10y' };
        case '3D':
            return { interval: '1d', range: '10y', group: 3, groupMs: 3 * DAY };
        case 'W':
        case '1W':
            // range=max makes Yahoo coarsen 1wk to monthly/quarterly bars; 10y keeps weeks.
            return { interval: '1wk', range: '10y' };
        case 'M':
        case '1M':
            return { interval: '1mo', range: 'max' };
        default:
            throw new Error(`Temporalidad ${timeframe} no disponible en Yahoo Finance.`);
    }
}

interface Payload {
    symbol: string;
    currency?: string;
    exchange?: string;
    timezone?: string;
    instrumentType?: string;
    bars: OHLCV[];
    stale?: boolean;
}

const told = new Set<string>();
function tellOnce(key: string, text: string, kind: 'info' | 'error'): void {
    if (told.has(key)) return;
    told.add(key);
    workspace()?.toast(text, kind, 12_000);
}

async function load(ticker: string, m: Mapping): Promise<Payload> {
    const q = new URLSearchParams({ symbol: ticker, interval: m.interval, range: m.range });
    const res = await fetch(`/api/yahoo?${q}`);
    const body = (await res.json().catch(() => ({}))) as Partial<Payload> & { error?: string };
    if (!res.ok || !Array.isArray(body.bars)) {
        throw new Error(body.error ?? `El servidor de datos respondió ${res.status} para YAHOO:${ticker}.`);
    }
    if (body.stale) {
        tellOnce(`stale:${ticker}`, `La fuente de datos no respondió: se muestra la última copia guardada de ${ticker}.`, 'info');
    }
    return body as Payload;
}

function aggregate(bars: OHLCV[], groupMs: number): OHLCV[] {
    const out: OHLCV[] = [];
    for (const bar of bars) {
        const bucket = Math.floor(bar.time / groupMs) * groupMs;
        const last = out[out.length - 1];
        if (last && last.time === bucket) {
            last.high = Math.max(last.high, bar.high);
            last.low = Math.min(last.low, bar.low);
            last.close = bar.close;
            if (bar.volume != null) last.volume = (last.volume ?? 0) + bar.volume;
        } else {
            out.push({ ...bar, time: bucket });
        }
    }
    return out;
}

/**
 * Yahoo's daily FX bars (=X) are fixing-style: open ≈ close every day (median
 * |close-open| is ~0.5% of the day's range for EURGBP), so candles render as
 * long wicks with no body. Hourly bars have real OHLC (median body ~40% of
 * range), so the last 2 years of daily bars are aggregated from 60m bars
 * (open = first hour, close = last). Older history keeps Yahoo's daily
 * high/low/close with open = previous close — how a 24h market actually
 * opens — expanding high/low to include it. Weekly/monthly Yahoo bars
 * already have real bodies and are untouched.
 */
export function fxDailyBars(daily: OHLCV[], hourly: OHLCV[]): OHLCV[] {
    const aggregated = aggregate(hourly, DAY);
    const firstAggregated = aggregated[0]?.time ?? Infinity;
    const older: OHLCV[] = [];
    for (let i = 0; i < daily.length; i++) {
        const bar = daily[i]!;
        if (bar.time >= firstAggregated) break;
        const open = i > 0 ? daily[i - 1]!.close : bar.open;
        older.push({
            ...bar,
            open,
            high: Math.max(bar.high, open, bar.close),
            low: Math.min(bar.low, open, bar.close),
        });
    }
    return [...older, ...aggregated];
}

export class YahooProvider implements DataProvider {
    info(): ProviderInfo {
        return { name: 'yahoo', displayName: 'Yahoo Finance', capabilities: { enumerate: true, stream: true, symbolInfo: true } };
    }

    async listSymbols(): Promise<SymbolDescriptor[]> {
        return YAHOO_CATALOG.map((e) => ({ ticker: e.ticker, description: e.description, type: e.type }));
    }

    async getSymbolInfo(tickerRaw: string): Promise<SymbolInfo | undefined> {
        const ticker = tickerRaw.trim().toUpperCase();
        const known = byTicker.get(ticker);
        return {
            ticker,
            description: known?.description ?? `${ticker} · Yahoo Finance (puede ir con retraso)`,
            type: known?.type ?? 'stock',
            timezone: 'Etc/UTC',
            session: '24x7',
            ohlc: true,
            // Los índices no cotizan y Yahoo devuelve volumen 0 en todas sus
            // velas (p. ej. ^IBEX): declarar que no hay volumen para que el
            // panel no enseñe un «Volumen 0,00» vacío. Igual en divisas (=X).
            volume: known?.type !== 'index' && !ticker.startsWith('^') && !ticker.endsWith('=X'),
            mintick: ticker.endsWith('=X') ? 0.00001 : 0.01,
            currency_code: known?.currency,
            timeframes: { finest: '1', default: 'D' },
        };
    }

    async getBars(tickerRaw: string, timeframe: string, range: BarRange): Promise<OHLCV[]> {
        const ticker = tickerRaw.trim().toUpperCase();
        const m = mappingOf(timeframe);
        let payload: Payload;
        try {
            payload = await load(ticker, m);
        } catch (err) {
            // Vela swallows provider errors into an empty chart: surface it ourselves.
            tellOnce(`error:${ticker}:${timeframe}`, err instanceof Error ? err.message : String(err), 'error');
            throw err;
        }
        if (!payload.bars.length) {
            tellOnce(`empty:${ticker}:${timeframe}`, `Yahoo Finance no devolvió velas de ${ticker} en ${timeframe}.`, 'error');
        }
        let bars = payload.bars;
        if (ticker.endsWith('=X') && (timeframe === 'D' || timeframe === '1D' || timeframe === '3D')) {
            const hourly = await load(ticker, { interval: '60m', range: '2y' });
            bars = fxDailyBars(bars, hourly.bars);
        }
        if (m.groupMs) bars = aggregate(bars, m.groupMs);
        if (range.from != null) bars = bars.filter((b) => b.time >= range.from!);
        if (range.to != null) bars = bars.filter((b) => b.time <= range.to!);
        if (range.limit != null && bars.length > range.limit) bars = bars.slice(-range.limit);
        return bars;
    }

    subscribe(ticker: string, timeframe: string, onBar: (bar: OHLCV) => void): () => void {
        // Yahoo is polled, not streamed: refresh the last bar every minute (quotes may be
        // delayed by the exchange anyway).
        let last: OHLCV | undefined;
        const timer = window.setInterval(() => {
            this.getBars(ticker, timeframe, { limit: 2 })
                .then((bars) => {
                    const bar = bars[bars.length - 1];
                    if (bar && (bar.time !== last?.time || bar.close !== last.close)) {
                        last = bar;
                        onBar(bar);
                    }
                })
                .catch(() => undefined);
        }, 60_000);
        return () => window.clearInterval(timer);
    }
}
