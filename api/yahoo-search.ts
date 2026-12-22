// Vercel serverless proxy for Yahoo Finance symbol search (api/_yahoo.ts), so the
// symbol pickers find real values beyond the curated catalog (UUUU, CASH.MC…).
// Read-only, no API key, no cookies set on the response; answers are CDN-cached
// and the client silently falls back to the local catalog if this fails.
import { searchYahoo } from './_yahoo.js';

type Req = { url?: string; query?: Record<string, string | string[] | undefined> };
type Res = {
    status(code: number): { json(body: unknown): void };
    setHeader(name: string, value: string): void;
};

export default async function handler(req: Req, res: Res): Promise<void> {
    try {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const fromQuery = req.query?.q;
        const q = String((Array.isArray(fromQuery) ? fromQuery[0] : fromQuery) ?? url.searchParams.get('q') ?? '');
        const results = await searchYahoo(q);
        res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=86400');
        res.status(200).json({ results });
    } catch (err) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(502).json({
            error: err instanceof Error ? err.message : String(err),
            detail: err instanceof Error ? err.name : typeof err,
        });
    }
}
