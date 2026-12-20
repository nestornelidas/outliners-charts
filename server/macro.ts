// Vite dev/preview middleware for /api/macro/*. The download/cache logic lives in
// api/_macro.ts so Vercel bundles it into the serverless function; this wrapper only
// serves it locally.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { getSeries, knownMacroSeries, setMacroCacheDir } from '../api/_macro.ts';

export { getSeries } from '../api/_macro.ts';

function handler(req: IncomingMessage, res: ServerResponse, next: () => void): void {
    const m = /^\/(m2|fx)\/([A-Za-z0-9]{2,8})(?:[?#].*)?$/.exec(req.url ?? '');
    if (!m) return next();
    const kind = m[1] as 'm2' | 'fx';
    const code = m[2]!.toUpperCase();
    const send = (status: number, body: unknown): void => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(body));
    };
    if (!knownMacroSeries(kind, code)) {
        send(404, { error: `Serie desconocida: ${code}` });
        return;
    }
    getSeries(kind, code).then(
        (payload) => send(200, payload),
        (err: unknown) => send(502, { error: err instanceof Error ? err.message : String(err) }),
    );
}

/** Serves /api/macro/* from the dev server and from `vite preview`. */
export function macroData(): Plugin {
    return {
        name: 'oc-macro-data',
        configResolved(config) {
            setMacroCacheDir(join(config.root, 'node_modules', '.cache', 'outliners-macro'));
        },
        configureServer(server) {
            server.middlewares.use('/api/macro', handler);
        },
        configurePreviewServer(server) {
            server.middlewares.use('/api/macro', handler);
        },
    };
}
