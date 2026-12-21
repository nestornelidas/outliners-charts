// Forex charts (FX: / FX_IDC:) with real OHLC candles from Yahoo Finance
// (BASEQUOTE=X through the existing /api/yahoo proxy, no key). The previous
// source was the official daily fixing series behind /api/macro/fx/<CUR>
// (FRED H.10 / ECB): on Vercel that function timed out on first download
// (504 FUNCTION_INVOCATION_TIMEOUT), so FX charts came back empty, and the
// symbol list only offered XUSD pairs even though crosses were computable.
// Any pair can now be typed: FX:EURGBP, FX:GBP/EUR, FX:EURMXN, FX:USDJPY…
// Macro expressions (ECONOMICS:EUM2*FX:EURUSD) still go to MacroProvider,
// which keeps the official daily series for Pine request.security use.
import type { BarRange, DataProvider, OHLCV, ProviderInfo, SymbolDescriptor, SymbolInfo } from '@luxalgo/vela';
import { MacroProvider } from './macro';
import { FX_CURRENCIES } from './macro-catalog';
import { YahooProvider } from './yahoo';

/** Common spellings people type for a currency code. */
const ALIAS: Record<string, string> = { MEX: 'MXN' };
const normCur = (c: string): string => ALIAS[c] ?? c;

/** `EURGBP`, `EUR/GBP`, `eur-gbp`, `EURMEX` → ['EUR', 'GBP'] / ['EUR', 'MXN'], else null. */
export function parsePair(ticker: string): [string, string] | null {
    const t = ticker.trim().toUpperCase().replace(/[\s/_-]/g, '');
    const m = /^([A-Z]{3})([A-Z]{3})$/.exec(t);
    if (!m) return null;
    const base = normCur(m[1]!);
    const quote = normCur(m[2]!);
    if (base === quote) return null;
    return [base, quote];
}

const MAJORS = ['EUR', 'USD', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD', 'MXN', 'CNY'];

export class FxProvider implements DataProvider {
    private readonly yahoo = new YahooProvider();
    private readonly macro: MacroProvider;

    constructor(private readonly name: 'fx' | 'fx_idc') {
        this.macro = new MacroProvider(name);
    }

    info(): ProviderInfo {
        return { name: this.name, displayName: 'Divisas', capabilities: { enumerate: true, stream: true, symbolInfo: true } };
    }

    async listSymbols(): Promise<SymbolDescriptor[]> {
        // Majors crossed with every covered currency, both ways: EURGBP, GBPEUR,
        // EURMXN, USDJPY… Any other pair can still be typed as FX:BASEQUOTE.
        const all = Object.keys(FX_CURRENCIES).filter((c) => c !== 'FIM');
        const seen = new Set<string>();
        const out: SymbolDescriptor[] = [];
        for (const base of MAJORS) {
            for (const quote of all) {
                if (base === quote) continue;
                for (const [b, q] of [[base, quote], [quote, base]] as const) {
                    const ticker = `${b}${q}`;
                    if (seen.has(ticker)) continue;
                    seen.add(ticker);
                    out.push({ ticker, description: `${b} / ${q} · forex (Yahoo)`, type: 'forex' });
                }
            }
        }
        return out;
    }

    async getSymbolInfo(ticker: string): Promise<SymbolInfo | undefined> {
        const pair = parsePair(ticker);
        if (!pair) return this.macro.getSymbolInfo(ticker);
        const [base, quote] = pair;
        return {
            ticker: `${base}${quote}`,
            description: `${base} / ${quote} · forex (Yahoo, puede ir con retraso)`,
            type: 'forex',
            timezone: 'Etc/UTC',
            session: '24x5',
            ohlc: true,
            volume: false,
            mintick: quote === 'JPY' ? 0.001 : 0.00001,
            currency_code: quote,
            timeframes: { finest: '1', default: 'D' },
        };
    }

    async getBars(ticker: string, timeframe: string, range: BarRange): Promise<OHLCV[]> {
        const pair = parsePair(ticker);
        if (!pair) return this.macro.getBars(ticker, timeframe, range);
        return this.yahoo.getBars(`${pair[0]}${pair[1]}=X`, timeframe, range);
    }

    subscribe(ticker: string, timeframe: string, onBar: (bar: OHLCV) => void): () => void {
        const pair = parsePair(ticker);
        if (!pair) return this.macro.subscribe(ticker, timeframe, onBar);
        return this.yahoo.subscribe(`${pair[0]}${pair[1]}=X`, timeframe, onBar);
    }
}
