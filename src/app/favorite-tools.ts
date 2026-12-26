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
import { load, remove, save } from './storage';

/** Funciones (modos) que también pueden marcarse como favoritas. */
const FAV_FUNCTIONS = [
    { mode: 'measure', label: 'Medir', toolbarLabel: 'Medir' },
    { mode: 'eraser', label: 'Borrador', toolbarLabel: 'Borrador' },
] as const;
type FavFunction = (typeof FAV_FUNCTIONS)[number]['mode'];

const STAR = '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" fill="currentColor"/></svg>';
const GRIP = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g></svg>';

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

    // Funciones favoritas (Medir/Borrador): la estrella de Vela solo cubre
    // herramientas de dibujo, así que estas se guardan aparte.
    let favFunctions = load<FavFunction[]>('favFunctions', []).filter((m) => FAV_FUNCTIONS.some((f) => f.mode === m));
    const toggleFavFunction = (mode: FavFunction): void => {
        favFunctions = favFunctions.includes(mode) ? favFunctions.filter((m) => m !== mode) : [...favFunctions, mode];
        save('favFunctions', favFunctions);
        paintStars();
        render();
    };

    // Posición arrastrada de la barra (sin guardar = sitio por defecto).
    interface BarPos { left: number; top: number }
    let barPos = load<BarPos | null>('favToolsPos', null);
    const applyPos = (): void => {
        if (!barPos) {
            bar.style.left = '';
            bar.style.top = '';
            bar.style.bottom = '';
            bar.style.transform = '';
            return;
        }
        const w = bar.offsetWidth || 44;
        const h = bar.offsetHeight || 44;
        barPos = {
            left: Math.min(Math.max(0, barPos.left), Math.max(0, window.innerWidth - w)),
            top: Math.min(Math.max(0, barPos.top), Math.max(0, window.innerHeight - h)),
        };
        bar.style.left = `${barPos.left}px`;
        bar.style.top = `${barPos.top}px`;
        bar.style.bottom = 'auto';
        bar.style.transform = 'none';
    };
    const resetPos = (): void => {
        barPos = null;
        remove('favToolsPos');
        applyPos();
    };
    window.addEventListener('resize', applyPos);

    const makeHandle = (): HTMLDivElement => {
        const handle = document.createElement('div');
        handle.className = 'oc-favtools-handle';
        handle.dataset.testid = 'fav-tools-handle';
        handle.title = 'Arrastrar para mover la barra · doble clic para volver a su sitio';
        handle.setAttribute('aria-label', handle.title);
        handle.innerHTML = GRIP;
        handle.addEventListener('dblclick', (e) => {
            e.preventDefault();
            resetPos();
        });
        handle.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            const rect = bar.getBoundingClientRect();
            const dx = e.clientX - rect.left;
            const dy = e.clientY - rect.top;
            handle.setPointerCapture(e.pointerId);
            const move = (ev: PointerEvent): void => {
                barPos = { left: ev.clientX - dx, top: ev.clientY - dy };
                applyPos();
            };
            const up = (): void => {
                handle.removeEventListener('pointermove', move);
                handle.removeEventListener('pointerup', up);
                handle.removeEventListener('pointercancel', up);
                if (barPos) save('favToolsPos', barPos);
            };
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', up);
            handle.addEventListener('pointercancel', up);
        });
        return handle;
    };

    // Estrella sobre los botones Medir/Borrador de la barra de dibujo: es la
    // forma de marcarlos como favoritos, igual que las herramientas.
    const paintStars = (): void => {
        document.querySelectorAll<HTMLElement>('.oc-fav-star').forEach((star) => {
            const mode = star.dataset.mode as FavFunction;
            const on = favFunctions.includes(mode);
            star.classList.toggle('on', on);
            star.title = on ? 'Quitar de favoritos' : 'Agregar a favoritos';
            star.setAttribute('aria-label', star.title);
        });
    };
    const injectStars = (): void => {
        for (const fn of FAV_FUNCTIONS) {
            document
                .querySelectorAll<HTMLButtonElement>(`.vela-dtb-btn[aria-label="${fn.toolbarLabel}"], .vela-dtb-btn[aria-label^="${fn.toolbarLabel} ("]`)
                .forEach((btn) => {
                    if (btn.querySelector('.oc-fav-star')) return;
                    btn.classList.add('oc-fav-host');
                    const star = document.createElement('span');
                    star.className = 'oc-fav-star';
                    star.dataset.testid = 'fav-function-star';
                    star.dataset.mode = fn.mode;
                    star.setAttribute('role', 'button');
                    star.innerHTML = STAR;
                    star.addEventListener('pointerdown', (e) => e.stopPropagation());
                    star.addEventListener('click', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleFavFunction(fn.mode);
                    });
                    btn.appendChild(star);
                });
        }
        paintStars();
    };
    new MutationObserver(injectStars).observe(document.body, { childList: true, subtree: true });
    injectStars();

    const render = (): void => {
        const chart = ws.chart;
        const favorites = chart.drawings.favorites();
        const activeTool = chart.drawings.getTool();
        bar.replaceChildren();
        bar.appendChild(makeHandle());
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
        const activeMode = chart.drawings.getMode();
        for (const fn of FAV_FUNCTIONS) {
            if (!favFunctions.includes(fn.mode)) continue;
            shown++;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'oc-favtool' + (activeMode === fn.mode ? ' on' : '');
            btn.dataset.testid = 'fav-function';
            btn.dataset.mode = fn.mode;
            btn.title = fn.label;
            btn.setAttribute('aria-label', fn.label);
            btn.setAttribute('aria-pressed', activeMode === fn.mode ? 'true' : 'false');
            const glyph = document.createElement('span');
            glyph.className = 'oc-favtool-icon';
            const toolbarBtn = document.querySelector(`.vela-dtb-btn[aria-label="${fn.toolbarLabel}"], .vela-dtb-btn[aria-label^="${fn.toolbarLabel} ("]`);
            glyph.innerHTML = toolbarBtn?.querySelector('svg')?.outerHTML ?? STAR;
            btn.appendChild(glyph);
            btn.addEventListener('mousedown', (e) => e.preventDefault());
            btn.addEventListener('click', () => {
                const active = ws.chart;
                active.drawings.setMode(active.drawings.getMode() === fn.mode ? null : fn.mode);
                render();
            });
            bar.appendChild(btn);
        }
        bar.hidden = shown === 0;
        applyPos();
    };

    const bind = (chart: Vela): void => {
        if (bound.has(chart)) return;
        bound.set(chart, [
            chart.on('drawing:favorites', () => render()),
            chart.on('drawing:tool', () => render()),
            chart.on('drawing:mode', () => render()),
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
