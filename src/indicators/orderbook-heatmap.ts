// Heatmap del libro de órdenes spot de Binance, en vivo y sin grabador:
// una columna por vela (la foto del libro agrupada por franjas de precio,
// actualizada mientras la vela se forma) y el perfil de profundidad actual
// a la derecha, al estilo de Trading Different. Binance no ofrece histórico
// del libro, así que el pasado empieza en blanco y se rellena desde que se
// activa el indicador con la app abierta.
import { defineHeatmap, type HeatmapSourceContext } from '@luxalgo/vela/plugin';

const TYPE = 'oc.orderbook-heatmap';
const REST_BASES = ['https://api.binance.com/api/v3/', 'https://data-api.binance.vision/api/v3/', 'https://api.binance.us/api/v3/'];
const WS_BASES = ['wss://stream.binance.com:9443/ws', 'wss://data-stream.binance.vision/ws', 'wss://stream.binance.us:9443/ws'];

/** `BINANCE:BTCUSDT` → `BTCUSDT`; null si no es spot de Binance. */
function spotSymbol(symbol: string): string | null {
    const m = /^BINANCE:([A-Z0-9]+)$/i.exec(symbol.trim());
    return m ? m[1]!.toUpperCase() : null;
}

interface DepthEvent {
    U: number;
    u: number;
    b: Array<[string, string]>;
    a: Array<[string, string]>;
}

export function registerOrderbookHeatmap(): void {
    defineHeatmap({
        type: TYPE,
        title: 'Heatmap libro de órdenes (Binance spot)',
        shortTitle: 'Heatmap libro',
        pane: 'price',
        placement: 'behind',
        inputs: [
            {
                key: 'franja',
                title: 'Franja de precio (% del precio)',
                type: 'string',
                defval: '0.25',
                options: ['0.05', '0.1', '0.25', '0.5', '1'],
                tooltip: 'Altura de cada bloque del heatmap. Al cambiarla, el heatmap acumulado se reinicia.',
            },
            {
                key: 'perfil',
                title: 'Perfil de profundidad a la derecha',
                type: 'bool',
                defval: true,
            },
        ],
        grid: { bucket: 'sum', aggregate: 'max', maxColumns: 3000 },
        view: (inputs) => ({
            mark: 'tiles',
            opacity: 0.88,
            gap: [0, 0],
            // Sin extendLast: la columna es solo la vela en curso; estirarla
            // hasta el borde tapaba el perfil y parecía liquidez futura.
            extendLast: false,
            profile: inputs.perfil === false ? false : { width: 0.22 },
            colorbar: { position: 'top-right', title: 'Liquidez (USDT)' },
            scale: { palette: 'turbo', transform: 'sqrt', robust: [0.7, 0.995], below: 'hide' },
            format: (v) => `${new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 }).format(v)} USDT`,
        }),
        // Sin isSupported: debe aparecer siempre en el buscador; si el símbolo
        // no es spot de Binance, la fuente queda en reposo sin pintar.
        source(ctx: HeatmapSourceContext) {
            const symbol = spotSymbol(ctx.symbol);
            if (!symbol || !ctx.live) {
                ctx.setStatus('idle');
                return;
            }
            ctx.setStatus('loading');

            let stopped = false;
            let suspended = false;
            let ws: WebSocket | null = null;
            let wsIndex = 0;
            let retryTimer = 0;
            let paintTimer = 0;
            const bids = new Map<number, number>();
            const asks = new Map<number, number>();
            let lastUpdateId = -1;
            let buffered: DepthEvent[] = [];
            let synced = false;
            let step = 0;

            const franjaPct = (): number => {
                const v = Number(ctx.inputs.franja);
                return Number.isFinite(v) && v > 0 ? v : 0.25;
            };

            const ensureRows = (): boolean => {
                const bars = ctx.bars();
                const last = bars[bars.length - 1];
                if (!last || !(last.close > 0)) return false;
                const wanted = (last.close * franjaPct()) / 100;
                if (step > 0 && Math.abs(wanted - step) / step < 0.001) return true;
                step = wanted;
                ctx.grid.setRows({ step, origin: 0 });
                return true;
            };

            const paint = (): void => {
                if (stopped || suspended || !synced || !ensureRows()) return;
                const bars = ctx.bars();
                const last = bars[bars.length - 1];
                if (!last) return;
                const prev = bars[bars.length - 2];
                const barMs = prev ? Math.max(1, last.time - prev.time) : 60_000;
                const levels: number[] = [];
                // Solo ±5 % del precio: fuera hay órdenes a precios absurdos
                // que ensucian la escala y no significan nada para el precio.
                const min = last.close * 0.95;
                const max = last.close * 1.05;
                for (const book of [bids, asks]) {
                    for (const [price, qty] of book) {
                        if (qty > 0 && price >= min && price <= max) levels.push(price, price * qty);
                    }
                }
                if (!levels.length) return;
                ctx.grid.add({ time: last.time, end: last.time + barMs, levels });
                ctx.setStatus('live');
            };

            const applyEvent = (ev: DepthEvent): void => {
                for (const [p, q] of ev.b) {
                    const price = Number(p);
                    const qty = Number(q);
                    if (qty > 0) bids.set(price, qty);
                    else bids.delete(price);
                }
                for (const [p, q] of ev.a) {
                    const price = Number(p);
                    const qty = Number(q);
                    if (qty > 0) asks.set(price, qty);
                    else asks.delete(price);
                }
                lastUpdateId = ev.u;
            };

            const snapshot = async (): Promise<boolean> => {
                for (const base of REST_BASES) {
                    try {
                        const res = await fetch(`${base}depth?symbol=${symbol}&limit=5000`);
                        if (!res.ok) continue;
                        const body = (await res.json()) as {
                            lastUpdateId: number;
                            bids: Array<[string, string]>;
                            asks: Array<[string, string]>;
                        };
                        bids.clear();
                        asks.clear();
                        for (const [p, q] of body.bids) bids.set(Number(p), Number(q));
                        for (const [p, q] of body.asks) asks.set(Number(p), Number(q));
                        lastUpdateId = body.lastUpdateId;
                        return true;
                    } catch {
                        /* siguiente base */
                    }
                }
                return false;
            };

            const connect = (): void => {
                if (stopped) return;
                synced = false;
                buffered = [];
                const socket = new WebSocket(`${WS_BASES[wsIndex % WS_BASES.length]}/${symbol.toLowerCase()}@depth@100ms`);
                ws = socket;
                let snapshotStarted = false;
                socket.onmessage = (msg) => {
                    let ev: DepthEvent;
                    try {
                        ev = JSON.parse(String(msg.data)) as DepthEvent;
                    } catch {
                        return;
                    }
                    if (!synced) {
                        buffered.push(ev);
                        if (!snapshotStarted) {
                            snapshotStarted = true;
                            void snapshot().then((ok) => {
                                if (stopped || ws !== socket) return;
                                if (!ok) {
                                    socket.close();
                                    return;
                                }
                                // Procedimiento oficial: descartar lo ya incluido en la
                                // foto y aplicar el resto en orden; si hay hueco, resincronizar.
                                const pending = buffered.filter((e) => e.u > lastUpdateId);
                                buffered = [];
                                if (pending.length && pending[0]!.U > lastUpdateId + 1) {
                                    socket.close();
                                    return;
                                }
                                for (const e of pending) applyEvent(e);
                                synced = true;
                                paint();
                            });
                        }
                        return;
                    }
                    if (ev.U > lastUpdateId + 1) {
                        socket.close(); // hueco: resincronizar desde cero
                        return;
                    }
                    if (ev.u > lastUpdateId) applyEvent(ev);
                };
                socket.onclose = () => {
                    if (stopped || ws !== socket) return;
                    ws = null;
                    synced = false;
                    wsIndex++;
                    ctx.setStatus('loading');
                    retryTimer = window.setTimeout(connect, 2000);
                };
                socket.onerror = () => socket.close();
            };

            connect();
            paintTimer = window.setInterval(paint, 2000);

            return {
                onBars: () => paint(),
                onInputs: () => {
                    step = 0; // la franja puede haber cambiado: filas nuevas, acumulado fuera
                    ensureRows();
                    paint();
                },
                suspend: () => {
                    suspended = true;
                },
                resume: () => {
                    suspended = false;
                    paint();
                },
                stop: () => {
                    stopped = true;
                    window.clearTimeout(retryTimer);
                    window.clearInterval(paintTimer);
                    ws?.close();
                    ws = null;
                },
            };
        },
    });
}
