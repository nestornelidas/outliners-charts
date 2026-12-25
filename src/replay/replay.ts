// Bar Replay controls over Vela's replay engine (workspace.replay): pick the start bar with a
// click or a date, then play / pause / step / change speed / exit. Vela reveals bars one at a
// time to the chart and to the scripts: no future bar is visible while replaying.
import { registerWidgetAction, registerWidgetAttachment, type WidgetContext } from '@luxalgo/vela/plugin';
import { workspace } from '../app/app';
import { btn, h } from '../app/ui';

const SPEEDS: Array<[string, number]> = [
    ['0,5×', 2000],
    ['1×', 1000],
    ['2×', 500],
    ['4×', 250],
    ['10×', 100],
];

const formatWhen = (time: number): string =>
    new Date(time).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });

class ReplayStrip {
    readonly root: HTMLElement;
    private undock: ReturnType<WidgetContext['dockStrip']> | null = null;
    private readonly status: HTMLElement;
    private readonly playBtn: HTMLButtonElement;
    private readonly speedSel: HTMLSelectElement;
    private readonly dateInput: HTMLInputElement;
    private picking: (() => void) | null = null;
    private pickingKey: ((e: KeyboardEvent) => void) | null = null;
    private offs: Array<() => void> = [];
    private chartOffs: Array<() => void> = [];
    /** Sticky explanation (finished, clamped date, invalid start…) that a plain
     *  repaint must not erase: stepping onto the last bar emits `replay:end`
     *  synchronously, and the click handler repaints right after. */
    private notice: string | null = null;

    constructor(private readonly ctx: WidgetContext) {
        this.status = h('span.oc-replay-status', { text: 'Elige el punto de inicio.', 'data-testid': 'replay-status' });
        this.dateInput = h('input.oc-input', { type: 'datetime-local', 'aria-label': 'Fecha de inicio' });
        this.speedSel = h('select.oc-select', { 'aria-label': 'Velocidad' });
        for (const [label, ms] of SPEEDS) this.speedSel.append(h('option', { value: String(ms), text: label, selected: ms === 1000 }));
        this.speedSel.addEventListener('change', () => {
            const r = this.replay();
            if (r?.state.playing) r.play(Number(this.speedSel.value));
        });
        this.playBtn = btn('Reproducir / pausar', { icon: 'oc-play', text: 'Reproducir', testid: 'replay-play', onClick: () => this.togglePlay() });
        this.root = h(
            'div.oc-replay',
            { 'data-testid': 'replay-strip' },
            h('b.oc-replay-title', { text: 'Bar Replay' }),
            btn('Haz clic en el gráfico para elegir la vela de inicio', { text: 'Elegir vela', cls: 'oc-btn-primary', testid: 'replay-pick', onClick: () => this.pickBar() }),
            this.dateInput,
            btn('Iniciar desde la fecha', { text: 'Ir a fecha', onClick: () => void this.startFromDate() }),
            this.playBtn,
            btn('Avanzar una vela', { icon: 'oc-step', text: 'Paso', testid: 'replay-step', onClick: () => this.step() }),
            this.speedSel,
            btn('Salir del replay y volver al tiempo real', { icon: 'oc-stop', text: 'Salir', testid: 'replay-exit', onClick: () => this.exit() }),
            this.status,
        );
    }

    private replay() {
        return workspace()?.replay ?? null;
    }

    get isOpen(): boolean {
        return this.undock !== null;
    }

    open(): void {
        if (this.undock) return;
        this.notice = null;
        this.undock = this.ctx.dockStrip(this.root, { position: 'above-bottombar' });
        const r = this.replay();
        if (r) {
            this.offs.push(
                r.on('replay:start', (e) => {
                    if (e.clamped) {
                        const oldest = e.oldest != null ? ` (desde ${formatWhen(e.oldest)})` : '';
                        this.notice = `La fecha pedida es anterior al historial disponible${oldest}; empieza en la primera zona disponible`;
                    } else if (e.waiting) {
                        const oldest = e.oldest != null ? ` (desde ${formatWhen(e.oldest)})` : '';
                        this.notice = `La fecha pedida es anterior al historial disponible${oldest}; esperando la primera vela`;
                    } else {
                        this.notice = null;
                    }
                    this.paint();
                }),
                r.on('replay:step', () => {
                    this.notice = null;
                    this.paint();
                }),
                // Play/pause keep a sticky notice (e.g. the clamped-date warning
                // when seeking while playing); the next revealed bar clears it.
                r.on('replay:play', () => this.paint()),
                r.on('replay:pause', () => this.paint()),
                r.on('replay:end', (e) => {
                    this.notice = e.reason === 'finished' ? 'Fin del historial: el replay terminó.' : 'Replay finalizado.';
                    this.paint();
                }),
            );
        }
        // The strip reports the ACTIVE cell: repaint when that cell changes, when
        // the layout rebuilds the grid, and when the active chart finishes a
        // symbol/timeframe switch (the replay carries over, but cursor and
        // remaining are re-read on the new bars — no replay:* event fires).
        const ws = workspace();
        if (ws) {
            this.offs.push(
                ws.on('cell:active', () => {
                    this.bindChartEvents();
                    this.repaintSoon();
                }),
                ws.on('layout:changed', () => {
                    this.bindChartEvents();
                    this.repaintSoon();
                }),
            );
        }
        this.bindChartEvents();
        this.paint();
    }

    close(): void {
        this.cancelPick();
        for (const off of this.offs.splice(0)) off();
        for (const off of this.chartOffs.splice(0)) off();
        this.notice = null;
        this.undock?.();
        this.undock = null;
    }

    /** Follow the active chart's market switches; rebind when the active cell changes. */
    private bindChartEvents(): void {
        for (const off of this.chartOffs.splice(0)) off();
        const chart = workspace()?.chart ?? this.ctx.chart;
        this.chartOffs.push(
            chart.on('market:changed', () => this.repaintSoon()),
            chart.on('load:end', () => this.repaintSoon()),
        );
    }

    private repaintSoon(): void {
        this.paint();
        // The replay state can settle a tick after the event (new bars landing,
        // a cell joining the shared clock): repaint once more on the next tick.
        setTimeout(() => {
            if (this.isOpen) this.paint();
        }, 0);
    }

    private paint(message?: string): void {
        if (message) this.notice = message;
        const r = this.replay();
        const st = r?.state;
        const playing = !!st?.playing;
        this.playBtn.querySelector('span:last-child')!.textContent = playing ? 'Pausar' : 'Reproducir';
        if (this.picking) {
            this.status.textContent = 'Haz clic en la vela desde la que quieres empezar… (Esc para cancelar)';
            return;
        }
        if (!st?.active) {
            this.status.textContent = this.notice ?? 'Elige la vela de inicio (clic en el gráfico) o una fecha.';
            return;
        }
        if (st.cursorTime == null) {
            this.status.textContent = 'Cargando las velas del replay…';
            return;
        }
        const base = `${playing ? 'Reproduciendo' : 'En pausa'} · ${formatWhen(st.cursorTime)} · faltan ${st.remaining} velas`;
        this.status.textContent = this.notice ? `${this.notice} · ${base}` : base;
    }

    private pickBar(): void {
        if (this.picking) {
            this.cancelPick();
            this.paint();
            return;
        }
        const chart = this.ctx.chart;
        const off = chart.renderer.onClick((e) => {
            if (e.time === null) return;
            this.cancelPick();
            void this.start(e.time);
        });
        this.picking = off;
        this.pickingKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            this.cancelPick();
            this.paint();
        };
        document.addEventListener('keydown', this.pickingKey, true);
        this.paint();
    }

    private cancelPick(): void {
        this.picking?.();
        this.picking = null;
        if (this.pickingKey) document.removeEventListener('keydown', this.pickingKey, true);
        this.pickingKey = null;
    }

    private async startFromDate(): Promise<void> {
        const t = Date.parse(this.dateInput.value);
        if (!Number.isFinite(t)) {
            this.paint('Fecha inválida.');
            return;
        }
        await this.start(t);
    }

    private async start(from: number): Promise<void> {
        const r = this.replay();
        if (!r) return;
        const bounds = r.bounds;
        if (bounds && from >= bounds.last) {
            this.paint(`No hay velas posteriores a esa fecha: la última es ${formatWhen(bounds.last)}. Elige una anterior.`);
            return;
        }
        try {
            await r.start({ from });
            this.paint();
        } catch (err) {
            this.paint(`No se pudo iniciar: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    private togglePlay(): void {
        const r = this.replay();
        if (!r?.state.active) {
            this.paint('Primero elige la vela de inicio.');
            return;
        }
        if (r.state.playing) r.pause();
        else r.play(Number(this.speedSel.value));
        this.paint();
    }

    private step(): void {
        const r = this.replay();
        if (!r?.state.active) {
            this.paint('Primero elige la vela de inicio.');
            return;
        }
        r.step();
        this.paint();
    }

    exit(): void {
        const r = this.replay();
        if (r?.state.active) r.stop();
        this.close();
    }
}

let strip: ReplayStrip | null = null;

export function registerReplay(): void {
    registerWidgetAttachment({
        id: 'oc.replay',
        mount(ctx) {
            strip = new ReplayStrip(ctx);
            return () => {
                strip?.close();
                strip = null;
            };
        },
    });
    registerWidgetAction({
        id: 'oc.replay',
        target: 'topbar',
        align: 'left',
        icon: 'oc-replay',
        label: 'Replay',
        run: () => {
            if (!strip) return;
            if (strip.isOpen) strip.exit();
            else strip.open();
        },
    });
}
