// Estilo por defecto de cada herramienta según la temporalidad, automático.
//
// Vela recuerda un único estilo por herramienta (`toolDefaults`): el último
// dibujo de ese tipo que el usuario estiló siembra el siguiente, en cualquier
// temporalidad. Alexandre quiere que una línea horizontal pintada en 1M salga
// con un color/grosor, en 1W con otro, en 1D con otro y en 4H con otro, sin
// panel de configuración: el último estilo usado en cada temporalidad es el
// defecto de esa temporalidad.
//
// Cómo convive con el mecanismo de Vela sin pelearse con él:
// - Nuestro almacén (`oc.toolDefaultsByTimeframe`, lo lleva también la copia
//   de seguridad) guarda, por temporalidad y herramienta, el estilo recordado
//   (`null` = el usuario volvió al estilo de fábrica en esa temporalidad).
// - La primera vez se captura el `toolDefaults` global existente como base:
//   una temporalidad sin estilo propio usa esa base, como hasta ahora. La
//   base queda congelada en el almacén; estilar en una temporalidad solo
//   escribe en esa temporalidad, no contamina a las demás.
// - Al estilar/crear en la celda activa, Vela emite `drawing:defaults` con el
//   nuevo estilo recordado: lo guardamos bajo la temporalidad actual de esa
//   celda. Mover un dibujo sin cambiar su estilo no emite ese evento, así que
//   no pisa el defecto (misma semántica que Vela).
// - Al cambiar de temporalidad, al activar otra celda y al arrancar, se
//   aplica a la celda activa el mapa efectivo de su temporalidad (base +
//   entradas propias) con `setToolDefaults`. El workspace espeja los defaults
//   entre celdas, así que en multigráfico manda la celda activa: al pasar a
//   otra celda se aplican los de su temporalidad antes de dibujar en ella.
//   Nuestras aplicaciones no se registran como «estilado» (guarda `applying`
//   y solo se registra la celda activa, que es donde el usuario estila; los
//   ecos del espejo en celdas inactivas se ignoran).
// - No se reestila ningún dibujo existente: solo cambia con qué estilo nacen
//   los próximos de cada temporalidad.
import type { Vela } from '@luxalgo/vela';
import type { VelaWorkspace } from '@luxalgo/vela/workspace';
import { load, save } from './storage';

const STORE_KEY = 'toolDefaultsByTimeframe';

type ToolDefaults = Record<string, unknown>;
type DefaultsMap = Record<string, ToolDefaults>;

interface Store {
    /** Base global capturada al migrar: lo que usa una temporalidad sin estilo propio. */
    global: DefaultsMap;
    /** temporalidad -> herramienta -> estilo recordado (null = fábrica). */
    byTimeframe: Record<string, Record<string, ToolDefaults | null>>;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeStore(raw: unknown): Store | null {
    if (!isRecord(raw) || !isRecord(raw.global) || !isRecord(raw.byTimeframe)) return null;
    const byTimeframe: Store['byTimeframe'] = {};
    for (const [tf, tools] of Object.entries(raw.byTimeframe)) {
        if (!isRecord(tools)) continue;
        const entry: Record<string, ToolDefaults | null> = {};
        for (const [type, defaults] of Object.entries(tools)) {
            if (defaults === null || isRecord(defaults)) entry[type] = defaults as ToolDefaults | null;
        }
        byTimeframe[tf] = entry;
    }
    return { global: raw.global as DefaultsMap, byTimeframe };
}

export function registerToolDefaultsByTimeframe(ws: VelaWorkspace): void {
    let store = sanitizeStore(load<unknown>(STORE_KEY, null));
    if (!store) {
        // Migración: el estilo global que ya tenía guardado pasa a ser la base
        // de toda temporalidad que aún no tenga estilo propio.
        store = {
            global: clone(ws.chart.drawings.toolDefaults()) as DefaultsMap,
            byTimeframe: {},
        };
        save(STORE_KEY, store);
    }

    const applying = new Set<Vela>();
    const bound = new Set<Vela>();

    const effectiveFor = (timeframe: string): DefaultsMap => {
        const effective = clone(store.global);
        for (const [type, defaults] of Object.entries(store.byTimeframe[timeframe] ?? {})) {
            if (defaults === null) delete effective[type];
            else effective[type] = clone(defaults);
        }
        return effective;
    };

    /** Aplica a la celda el mapa efectivo de su temporalidad, si difiere del actual. */
    const applyFor = (chart: Vela, timeframe = chart.market.timeframe): void => {
        if (!timeframe) return;
        const effective = effectiveFor(timeframe);
        if (JSON.stringify(chart.drawings.toolDefaults()) === JSON.stringify(effective)) return;
        applying.add(chart);
        try {
            chart.drawings.setToolDefaults(effective);
        } finally {
            applying.delete(chart);
        }
    };

    const bind = (chart: Vela): void => {
        if (bound.has(chart)) return;
        bound.add(chart);
        chart.on('drawing:defaults', ({ type }) => {
            // Solo registra el estilado del usuario en la celda activa; nuestras
            // aplicaciones y los ecos del espejo del workspace no cuentan.
            if (applying.has(chart) || chart !== ws.chart) return;
            const timeframe = chart.market.timeframe;
            if (!timeframe) return;
            const current = (chart.drawings.toolDefaults() as DefaultsMap)[type];
            (store.byTimeframe[timeframe] ??= {})[type] = current ? clone(current) : null;
            save(STORE_KEY, store);
        });
        chart.on('market:changed', ({ timeframe }) => {
            if (chart === ws.chart) applyFor(chart, timeframe);
        });
    };

    const syncCells = (): void => {
        const charts = new Set(ws.cells().map((cell) => cell.chart));
        for (const chart of charts) bind(chart);
        for (const chart of [...bound]) {
            if (!charts.has(chart)) bound.delete(chart);
        }
        applyFor(ws.chart);
    };

    syncCells();
    ws.on('layout:changed', syncCells);
    ws.on('cell:active', () => applyFor(ws.chart));
}
