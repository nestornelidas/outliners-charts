// Imported FIRST by main.ts: applies a queued backup import / reset before any other module
// reads the stores (some, like the alerts store, read localStorage when they are loaded).
import { runPendingBootAction } from './backup';
import { EXAMPLES } from '../pine/examples';

// Migration: the saved workspace document (key 'graficos', NOT under the oc.
// prefix) embeds each chart's rendererConfig — background, grid and candle colours.
// Older versions saved the greenish #041111 background and brand-teal candles there,
// and the theme toggle does not rewrite that config, so the chart stayed greenish
// and never turned white. Normalise the saved look to the current theme on boot:
// dark = pure black, light = white, classic candle colours in both.
try {
    const mode = JSON.parse(localStorage.getItem('oc.theme') ?? '"dark"') === 'light' ? 'light' : 'dark';
    const look =
        mode === 'light'
            ? { background: '#FFFFFF', textColor: '#131722', grid: '#E6E6E6', border: '#D6DCE5' }
            : { background: '#000000', textColor: '#B2B5BE', grid: '#161616', border: '#262626' };
    const raw = localStorage.getItem('graficos');
    if (raw) {
        const doc = JSON.parse(raw) as { charts?: Array<{ rendererConfig?: Record<string, any> }> };
        let changed = false;
        for (const chart of doc.charts ?? []) {
            const cfg = chart.rendererConfig;
            if (!cfg) continue;
            cfg.layout = { ...cfg.layout, background: look.background, textColor: look.textColor };
            cfg.grid = {
                vertLines: { ...cfg.grid?.vertLines, color: look.grid },
                horzLines: { ...cfg.grid?.horzLines, color: look.grid },
            };
            cfg.priceScale = { ...cfg.priceScale, borderColor: look.border };
            cfg.panes = { ...cfg.panes, separatorColor: look.border };
            cfg.candles = {
                ...cfg.candles,
                upColor: '#089981',
                downColor: '#F23645',
                borderUpColor: '#089981',
                borderDownColor: '#F23645',
                wickUpColor: '#089981',
                wickDownColor: '#F23645',
            };
            cfg.bars = { ...cfg.bars, upColor: '#089981', downColor: '#F23645' };
            cfg.columns = { ...cfg.columns, upColor: 'rgba(8,153,129,0.5)', downColor: 'rgba(242,54,69,0.5)' };
            changed = true;
        }
        if (changed) localStorage.setItem('graficos', JSON.stringify(doc));
    }
} catch {
    /* storage unavailable or malformed: theme defaults still apply */
}

// Rebrand migration: workspace key renamed; copy the saved document (drawings,
// indicators, layouts) from the legacy key so nothing is lost.
try {
    const legacy = 'outliners' + '-charts';
    if (!localStorage.getItem('graficos') && localStorage.getItem(legacy)) {
        localStorage.setItem('graficos', localStorage.getItem(legacy) as string);
    }
} catch { /* storage unavailable */ }

export const bootNotice = runPendingBootAction();

// Migration: chart instances embed their own copy of the Pine source in the
// workspace document (cell state `oc.scripts`). Updating the shipped Domenec
// examples never reached an already-added Control Total, which kept painting
// with the old palette. Rewrite those saved sources to the shipped ones on boot,
// before the workspace restores them.
try {
    const titles = new Map([
        ['control total', 'control-total'],
        ['tunel domenec', 'tunel-domenec'],
        ['tunel de domenec', 'tunel-domenec'],
        ['multiavisos', 'multiavisos'],
    ]);
    const raw = localStorage.getItem('graficos');
    if (raw) {
        const doc = JSON.parse(raw) as unknown;
        let changed = false;
        const walk = (o: unknown): void => {
            if (!o || typeof o !== 'object') return;
            if (Array.isArray(o)) return o.forEach(walk);
            for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
                if (k === 'oc.scripts' && Array.isArray(v)) {
                    for (const item of v as Array<{ source?: unknown; inputs?: unknown; exampleVersion?: unknown }>) {
                        if (typeof item?.source !== 'string') continue;
                        const m = /indicator\s*\(\s*(?:title\s*[=:]\s*)?["'`]([^"'`]+)["'`]/.exec(item.source);
                        const title = (m?.[1] ?? '')
                            .normalize('NFD')
                            .replace(/[\u0300-\u036f]/g, '')
                            .toLowerCase()
                            .trim();
                        const key = titles.get(title);
                        const ex = key ? EXAMPLES.find((e) => e.key === key) : undefined;
                        if (ex && (item.source !== ex.source || item.exampleVersion !== ex.version)) {
                            item.source = ex.source;
                            // Inputs guardados de una versión anterior pueden
                            // pisar los valores por defecto nuevos (p. ej.
                            // lenAdx=14 del Control Total reconstruido frente
                            // al 7 original): al migrar, volver a defaults.
                            if (ex.key === 'control-total' || item.exampleVersion != null) item.inputs = {};
                            item.exampleVersion = ex.version;
                            changed = true;
                        }
                    }
                } else walk(v);
            }
        };
        walk(doc);
        if (changed) localStorage.setItem('graficos', JSON.stringify(doc));
    }
} catch {
    /* malformed storage: restore-time migration in scripts.ts still applies */
}
