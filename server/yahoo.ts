// Vite dev/preview middleware for /api/yahoo and /api/yahoo-search. The fetch/cache
// logic lives in api/_yahoo.ts so Vercel bundles it into the serverless functions;
// this wrapper only serves it locally.
import type { Plugin } from 'vite';
import { getYahoo, searchYahoo } from '../api/_yahoo.ts';

export { getYahoo, searchYahoo } from '../api/_yahoo.ts';
export type { YahooBar, YahooPayload, YahooSearchResult } from '../api/_yahoo.ts';

type Req = { url?: string; originalUrl?: string };
type Res = {
    setHeader(name: string, value: string): void;
    end(body: string): void;
    statusCode: number;
};

function handler(req: Req, res: Res): void {
    // Connect strips the mount path from req.url; originalUrl keeps it.
    const url = new URL(req.originalUrl ?? req.url ?? '/', 'http://localhost');
    const send = (status: number, body: unknown): void => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(body));
    };
    const fail = (err: unknown): void => send(502, { error: err instanceof Error ? err.message : String(err) });
    if (url.pathname === '/api/yahoo-search') {
        searchYahoo(url.searchParams.get('q') ?? '').then((results) => send(200, { results }), fail);
        return;
    }
    getYahoo(url.searchParams.get('symbol') ?? '', url.searchParams.get('interval') ?? '1d', url.searchParams.get('range') ?? '5y').then(
        (payload) => send(200, payload),
        fail,
    );
}

/** Serves /api/yahoo and /api/yahoo-search from the dev server and `vite preview`. */
export function yahooData(): Plugin {
    return {
        name: 'oc-yahoo-data',
        configureServer(server) {
            server.middlewares.use('/api/yahoo-search', handler);
            server.middlewares.use('/api/yahoo', handler);
        },
        configurePreviewServer(server) {
            server.middlewares.use('/api/yahoo-search', handler);
            server.middlewares.use('/api/yahoo', handler);
        },
    };
}
