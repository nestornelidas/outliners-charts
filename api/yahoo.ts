// Vercel serverless proxy for the Yahoo Finance chart API (server/yahoo.ts), so real
// stocks/indices/futures (YAHOO:AAPL, YAHOO:SAN.MC, YAHOO:^IBEX, YAHOO:GC=F…) work online.
// Yahoo has no CORS for browsers and may 429 cloud IPs: answers are CDN-cached and the
// shared module serves its last good copy stale when Yahoo refuses.
import { getYahoo } from '../server/yahoo.ts';

type Req = { url?: string; query?: Record<string, string | string[] | undefined> };
type Res = {
    status(code: number): { json(body: unknown): void };
    setHeader(name: string, value: string): void;
};

export default async function handler(req: Req, res: Res): Promise<void> {
    // Everything inside the try, and params parsed from the URL as a fallback:
    // req.query is not guaranteed by every Node runtime, and reading it outside
    // the try crashed the function with a generic platform 500.
    try {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const param = (name: string, fallback: string): string => {
            const fromQuery = req.query?.[name];
            return String((Array.isArray(fromQuery) ? fromQuery[0] : fromQuery) ?? url.searchParams.get(name) ?? fallback);
        };
        const symbol = param('symbol', '');
        const interval = param('interval', '1d');
        const range = param('range', '5y');
        const payload = await getYahoo(symbol, interval, range);
        const sMaxAge = interval.endsWith('m') ? 60 : 1800;
        res.setHeader('Cache-Control', `s-maxage=${sMaxAge}, stale-while-revalidate=86400`);
        res.status(200).json(payload);
    } catch (err) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(502).json({
            error: err instanceof Error ? err.message : String(err),
            detail: err instanceof Error ? err.name : typeof err,
        });
    }
}
