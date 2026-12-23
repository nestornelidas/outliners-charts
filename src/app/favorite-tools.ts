// Barra rápida de herramientas de dibujo favoritas.
//
// La estrella del menú de dibujo (Vela) guarda el conjunto de favoritas en el
// estado del workspace — persiste tras recargar y se sincroniza entre celdas —
// pero la librería no las muestra en ningún sitio: marcar la línea horizontal
// como favorita no servía para nada visible. Esta barra las surfacing: una
// pastilla flotante junto a la barra de dibujo, visible solo si hay al menos
// una favorita, con un botón por herramienta que la arma en el gráfico activo
// (y la desarma si ya estaba armada). Se actualiza al momento con el evento
// `drawing:favorites`, sin recargar, y resalta la herramienta armada siguiendo
// `drawing:tool`.
import type { Vela } from '@luxalgo/vela';
import type { VelaWorkspace } from '@luxalgo/vela/workspace';
import { getDrawingType, onDrawingTypesChange } from '@luxalgo/vela/plugin';

export function registerFavoriteTools(ws: VelaWorkspace): void {
    const bar = document.createElement('div');
    bar.className = 'oc-favtools';
    bar.dataset.testid = 'fav-tools';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Herramientas favoritas');
    bar.hidden = true;
    // Dentro del workspace para heredar las variables de tema de Vela
    // (--vela-* viven en .vela-workspace, no en body); position:fixed la
    // mantiene flotante sin afectar al layout.
    (document.querySelector('.vela-workspace') ?? document.body).appendChild(bar);

    const bound = new Map<Vela, Array<() => void>>();

    const render = (): void => {
        const chart = ws.chart;
        const favorites = chart.drawings.favorites();
        const activeTool = chart.drawings.getTool();
        bar.replaceChildren();
        let shown = 0;
        for (const type of favorites) {
            const meta = getDrawingType(type, ws.i18n);
            if (!meta) continue; // tipo aún no registrado: queda guardado, no se pinta
            shown++;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'oc-favtool' + (type === activeTool ? ' on' : '');
            btn.dataset.testid = 'fav-tool';
            btn.dataset.tool = type;
            btn.title = meta.label;
            btn.setAttribute('aria-label', meta.label);
            btn.setAttribute('aria-pressed', type === activeTool ? 'true' : 'false');
            const glyph = document.createElement('span');
            glyph.className = 'oc-favtool-icon';
            glyph.innerHTML = meta.icon;
            btn.appendChild(glyph);
            // No robar el foco al gráfico: los atajos de teclado deben seguir vivos.
            btn.addEventListener('mousedown', (e) => e.preventDefault());
            btn.addEventListener('click', () => {
                const active = ws.chart;
                active.drawings.setTool(active.drawings.getTool() === type ? null : type);
                render();
            });
            bar.appendChild(btn);
        }
        bar.hidden = shown === 0;
    };

    const bind = (chart: Vela): void => {
        if (bound.has(chart)) return;
        bound.set(chart, [
            chart.on('drawing:favorites', () => render()),
            chart.on('drawing:tool', () => render()),
        ]);
    };

    const syncCells = (): void => {
        const charts = new Set(ws.cells().map((cell) => cell.chart));
        for (const chart of charts) bind(chart);
        for (const [chart, offs] of [...bound]) {
            if (!charts.has(chart)) {
                for (const off of offs) off();
                bound.delete(chart);
            }
        }
        render();
    };

    syncCells();
    ws.on('layout:changed', syncCells);
    ws.on('cell:active', () => render());
    onDrawingTypesChange(render);
}
