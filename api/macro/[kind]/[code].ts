// Vercel serverless version of the local macro service (server/macro.ts), so the
// ECONOMICS:/FX: symbols also work when the app is deployed online. The disk cache
// is best-effort on Vercel (read-only fs); the in-memory cache still applies per instance.
import { getSeries } from '../../../server/macro.ts';

export default async function handler(req: { query: Record<string, string | string[] | undefined> }, res: {
    status(code: number): { json(body: unknown): void };
    setHeader(name: string, value: string): void;
}): Promise<void> {
    const kind = String(req.query.kind ?? '');
    const code = String(req.query.code ?? '').toUpperCase();
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    if ((kind !== 'm2' && kind !== 'fx') || !/^[A-Z0-9]{2,8}$/.test(code)) {
        res.status(404).json({ error: `Serie desconocida: ${code}` });
        return;
    }
    try {
        res.status(200).json(await getSeries(kind, code));
    } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : String(err) });
    }
}
