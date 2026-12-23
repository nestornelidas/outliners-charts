// Shift+clic mide también empezando sobre un dibujo.
//
// El atajo de Vela es Shift+clic («Medir desde el punto de clic»), pero su
// InputController resuelve el pointerdown en este orden: primero pregunta si
// la capa de dibujos reclama el gesto —y lo reclama si hay un dibujo bajo el
// cursor, para seleccionarlo/arrastrarlo— y solo si nadie lo reclama mira si
// Shift pide medir. Resultado: Shift+clic justo sobre una línea horizontal
// la selecciona (selección aditiva) en vez de empezar la medición ahí,
// mientras que con el icono de medir sí funciona, porque el modo medir
// reclama el gesto antes que el dibujo.
//
// Arreglo desde la app, sin tocar la librería: en fase de captura, antes de
// que Vela procese el pointerdown, si es Shift+clic primario sobre el lienzo
// de una celda, sin herramienta armada ni modo activo, y hay un dibujo bajo
// el cursor (drawings.at, la misma condición que usa Vela para reclamar),
// activamos el modo medir. El pointerdown sigue su curso y es el propio
// Vela quien inicia la regla en ese punto, igual que con el icono. En zona
// libre no intervenimos: ahí su rama de Shift ya mide como siempre.
//
// Contrapartida asumida: Shift+clic sobre un dibujo deja de ser selección
// aditiva, porque el atajo documentado de Shift+clic es medir.
import type { VelaWorkspace } from '@luxalgo/vela/workspace';

export function registerShiftMeasure(ws: VelaWorkspace): void {
    document.addEventListener(
        'pointerdown',
        (e) => {
            if (e.button !== 0 || !e.isPrimary || !e.shiftKey) return;
            const target = e.target;
            if (!(target instanceof HTMLCanvasElement) || target.getAttribute('role') !== 'application') return;
            const cellId = target.closest('.vela-cell')?.getAttribute('data-cell-id');
            const chart = ws.cells().find((cell) => cell.id === cellId)?.chart ?? ws.chart;
            const drawings = chart.drawings;
            // Con herramienta armada Shift es otra cosa (bloqueo a 45° al
            // colocar); con un modo activo, el gesto ya es de ese modo.
            if (drawings.getTool() !== null || drawings.getMode() !== null) return;
            const rect = target.getBoundingClientRect();
            if (!drawings.at(e.clientX - rect.left, e.clientY - rect.top)) return;
            drawings.setMode('measure');
        },
        true, // captura: antes que el handler del lienzo de Vela
    );
}
