// Vercel serverless proxy for the Yahoo Finance chart API (server/yahoo.ts), so real
// stocks/indices/futures (YAHOO:AAPL, YAHOO:SAN.MC, YAHOO:^IBEX, YAHOO:GC=F…) work online.
// Yahoo has no CORS for browsers and may 429 cloud IPs: answers are CDN-cached and the
// shared module serves its last good copy stale when Yahoo refuses.
import { getYahoo } from '../server/yahoo.ts';

export default async function handler(
    req: { query: Record<string, string | string[] | undefined> },
    res: {
        status(code: number): { json(body: unknown): void };
        setHeader(name: string, value: string): void;
    },
): Promise<void> {
    const symbol = String(req.query.symbol ?? '');
    const interval = String(req.query.interval ?? '1d');
    const range = String(req.query.range ?? '5y');
    // Aggressive CDN cache: intraday a minute, the rest longer; stale while revalidating.
    const sMaxAge = interval.endsWith('m') ? 60 : 1800;
    res.setHeader('Cache-Control', `s-maxage=${sMaxAge}, stale-while-revalidate=86400`);
    try {
        res.status(200).json(await getYahoo(symbol, interval, range));
    } catch (err) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(502).json({ error: err instanceof Error ? err.message : String(err) });
    }
}
