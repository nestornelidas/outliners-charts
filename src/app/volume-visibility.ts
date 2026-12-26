// Los índices (y las divisas/macro) no tienen volumen: Yahoo devuelve 0 en
// todas las velas del ^IBEX. Si el indicador Volumen está en el gráfico, al
// pasar a un símbolo sin volumen se oculta —si no, la leyenda enseña un
// «Volumen 0,00» y el panel queda vacío— y al volver a un símbolo con
// volumen se muestra otra vez. Solo se toca lo que ocultamos nosotros: si el
// usuario lo ocultó a mano, se respeta.
import type { VelaWorkspace } from '@luxalgo/vela/workspace';

type AnyChart = {
    indicators(): Array<{ nativeType?: string; visible: boolean; setVisible(v: boolean): void }>;
    on(event: 'market:changed', cb: (e: { symbol?: string }) => void): () => void;
    symbol?: string;
};

/** Símbolos sin volumen real: índices Yahoo (^… e INDS/INDC.MC), FX y macro. */
function hasNoVolume(symbolRaw: string): boolean {
    const s = symbolRaw.trim().toUpperCase();
    if (s.startsWith('FX:') || s.startsWith('FX_IDC:') || s.startsWith('ECONOMICS:')) return true;
    const ticker = s.includes(':') ? s.slice(s.indexOf(':') + 1) : s;
    return ticker.startsWith('^') || ticker === 'INDS.MC' || ticker === 'INDC.MC' || ticker.endsWith('=X');
}

export function registerVolumeVisibility(ws: VelaWorkspace): void {
    const bound = new WeakSet<object>();
    const hiddenByUs = new WeakMap<object, boolean>();

    const apply = (chart: AnyChart, symbol: string): void => {
        const noVolume = hasNoVolume(symbol);
        for (const ind of chart.indicators()) {
            if (ind.nativeType !== 'volume') continue;
            if (noVolume && ind.visible) {
                ind.setVisible(false);
                hiddenByUs.set(chart, true);
            } else if (!noVolume && !ind.visible && hiddenByUs.get(chart)) {
                ind.setVisible(true);
                hiddenByUs.set(chart, false);
            }
        }
    };

    const syncCells = (): void => {
        for (const cell of ws.cells()) {
            const chart = cell.chart as unknown as AnyChart;
            if (bound.has(chart)) continue;
            bound.add(chart);
            chart.on('market:changed', ({ symbol }) => {
                if (symbol) apply(chart, symbol);
            });
            const current = (cell as { symbol?: string }).symbol ?? chart.symbol;
            if (current) apply(chart, current);
        }
    };
    syncCells();
    window.setInterval(syncCells, 2000);
}
