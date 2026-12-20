// Vite dev/preview middleware for /api/yahoo. The fetch/cache logic lives in api/_yahoo.ts
// so Vercel bundles it into the serverless function; this wrapper only serves it locally.
import type { Plugin } from 'vite';
import { getYahoo } from '../api/_yahoo.ts';

export { getYahoo } from '../api/_yahoo.ts';
export type { YahooBar, YahooPayload } from '../api/_yahoo.ts';

type Req = { url?: string };
type Res = {
    setHeader(name: string, value: string): void;
    end(body: string): void;
    statusCode: number;
};

function handler(req: Req, res: Res): void {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const send = (status: number, body: unknown): void => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(body));
    };
    getYahoo(url.searchParams.get('symbol') ?? '', url.searchParams.get('interval') ?? '1d', url.searchParams.get('range') ?? '5y').then(
        (payload) => send(200, payload),
        (err: unknown) => send(502, { error: err instanceof Error ? err.message : String(err) }),
    );
}

/** Serves /api/yahoo from the dev server and from `vite preview`. */
export function yahooData(): Plugin {
    return {
        name: 'oc-yahoo-data',
        configureServer(server) {
            server.middlewares.use('/api/yahoo', handler);
        },
        configurePreviewServer(server) {
            server.middlewares.use('/api/yahoo', handler);
        },
    };
}
