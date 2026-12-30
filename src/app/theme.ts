// Visual identity: Gráficos dark/light themes (Vela's theme registry), the brand button and
// the theme toggle in the topbar, and the "Acerca de" dialog with versions and attributions.
import { createTheme, registerTheme } from '@luxalgo/vela';
import { registerWidgetAction, type WidgetContext } from '@luxalgo/vela/plugin';
import { Dialog } from '@luxalgo/vela/ui';
import { workspace, VERSIONS } from './app';
import { load, save } from './storage';
import CHANGELOG from '../../CHANGELOG.md?raw';

export type ThemeMode = 'dark' | 'light';
export const THEME_IDS: Record<ThemeMode, string> = { dark: 'graficos-dark', light: 'graficos-light' };

/** Gráficos brandbook 2025: color palette (dark to light) and the gradient's mint end. */
export const BRAND = {
    ink: '#000000',
    ink2: '#0A0A0A',
    deep: '#042320',
    pine: '#02403B',
    teal: '#027268',
    green: '#25A091',
    mint: '#51DFC5',
} as const;

/** Montserrat is the brandbook's text face. It styles the app's chrome only: the chart canvas
 *  keeps the narrower system sans so prices still fit the fixed-width price axis. */
export const BRAND_FONT = "'Montserrat Variable', Montserrat, 'Segoe UI', system-ui, sans-serif";

/** Classic candle colours (Vela/TradingView originals), not the brand teal. */
export const CANDLE_UP = '#089981';
export const CANDLE_DOWN = '#F23645';

const CHART_LOOK: Record<ThemeMode, Record<string, unknown>> = {
    dark: {
        layout: { background: '#000000', textColor: '#B2B5BE', fontSize: 14 },
        grid: { vertLines: { color: '#161616' }, horzLines: { color: '#161616' } },
        priceScale: { borderColor: '#262626' },
        panes: { separatorColor: '#262626' },
    },
    light: {
        layout: { background: '#FFFFFF', textColor: '#131722', fontSize: 14 },
        grid: { vertLines: { color: '#E6E6E6' }, horzLines: { color: '#E6E6E6' } },
        priceScale: { borderColor: '#D6DCE5' },
        panes: { separatorColor: '#D6DCE5' },
    },
};

export function registerThemes(): void {
    registerTheme({
        id: THEME_IDS.dark,
        label: 'Negro',
        theme: createTheme({
            base: 'dark',
            accent: BRAND.green,
            radius: 'md',
            colors: { background: BRAND.ink, grid: '#161616', border: '#262626', up: CANDLE_UP, down: CANDLE_DOWN, accent: BRAND.green },
            tokens: { font: BRAND_FONT, 'accent-bright': '#2EB5A3', 'fg-on-fill': '#FFFFFF', 'surface-elev': BRAND.ink2, 'surface-overlay': BRAND.ink2 },
        }),
    });
    registerTheme({
        id: THEME_IDS.light,
        label: 'Claro',
        theme: createTheme({
            base: 'light',
            accent: BRAND.teal,
            radius: 'md',
            colors: { background: '#FFFFFF', grid: '#E6E6E6', border: '#D6DCE5', up: CANDLE_UP, down: CANDLE_DOWN, accent: BRAND.teal },
            tokens: { font: BRAND_FONT, 'accent-bright': '#03857A', 'fg-on-fill': '#FFFFFF' },
        }),
    });
}

export const themeMode = (): ThemeMode => load<ThemeMode>('theme', 'dark');

/** Push the chart look (incl. the 14 px axis/date font) onto every cell. Called on
 *  startup too, because a persisted workspace keeps its old rendererConfig. */
export function applyChartLook(mode: ThemeMode): void {
    const ws = workspace();
    if (!ws) return;
    const look = {
        ...CHART_LOOK[mode],
        candles: { upColor: CANDLE_UP, downColor: CANDLE_DOWN, borderUpColor: CANDLE_UP, borderDownColor: CANDLE_DOWN, wickUpColor: CANDLE_UP, wickDownColor: CANDLE_DOWN },
        bars: { upColor: CANDLE_UP, downColor: CANDLE_DOWN },
        columns: { upColor: 'rgba(8,153,129,0.5)', downColor: 'rgba(242,54,69,0.5)' },
    };
    for (const cell of ws.cells()) cell.chart.renderer.applyConfig?.(look);
}

export function applyThemeMode(mode: ThemeMode): void {
    save('theme', mode);
    document.documentElement.dataset.ocTheme = mode;
    const ws = workspace();
    if (!ws) return;
    ws.setTheme(THEME_IDS[mode]);
    applyChartLook(mode);
}

function aboutDialog(ctx: WidgetContext): void {
    const body = document.createElement('div');
    body.className = 'oc-about';
    body.innerHTML = `
      <div class="oc-about-head"><span class="oc-about-logo"></span><div><b>Gráficos</b><small>v${VERSIONS.app} · uso personal, no comercial</small></div></div>
      <p>Plataforma personal de análisis técnico. Datos de mercado públicos, sin claves de API:
      Binance, Coinbase y Hyperliquid para cripto; Yahoo Finance para acciones, índices, materias
      primas y forex; BME para el histórico diario del IBEX Medium Cap y el Small Cap; y fuentes
      oficiales (Reserva Federal/FRED y FMI) para las series macro.</p>
      <p><button type="button" class="oc-btn" data-testid="oc-changelog-btn">Ver registro de cambios</button></p>
      <table class="oc-kv">
        <tr><td>Motor de gráficos</td><td>Vela™ ${VERSIONS.vela} (LuxAlgo, Apache-2.0)</td></tr>
        <tr><td>Motor de scripts</td><td>PineTS ${VERSIONS.pinets} (LuxAlgo, AGPL-3.0)</td></tr>
        <tr><td>Puente Vela–PineTS</td><td>vela-pinets ${VERSIONS.velaPinets} (LuxAlgo, AGPL-3.0)</td></tr>
        <tr><td>Editor de código</td><td>Monaco Editor ${VERSIONS.monaco} (Microsoft, MIT)</td></tr>
      </table>
      <p class="oc-muted">Gráficos con tecnología <a href="https://velacharts.dev" target="_blank" rel="noopener noreferrer">Vela™</a>.
      Pine Script® es una marca de TradingView, Inc.; esta aplicación no está afiliada a TradingView ni a LuxAlgo.
      Las señales de los indicadores de ejemplo son ejemplos técnicos, no recomendaciones de inversión.</p>
      <h3 class="oc-compare-title">Gráficos vs TradingView gratis**</h3>
      <table class="oc-compare">
        <thead><tr><th></th><th>Gráficos</th><th>TradingView gratis</th></tr></thead>
        <tbody>
          <tr><td>Indicadores por gráfico</td><td><b>Sin límite</b></td><td>2</td></tr>
          <tr><td>Indicadores Domènec integrados</td><td><b>Sí</b></td><td>No</td></tr>
          <tr><td>Gráficos a la vez</td><td><b>Sin límite</b></td><td>1</td></tr>
          <tr><td>Diseños guardados</td><td><b>Sin límite</b></td><td>1</td></tr>
          <tr><td>Dibujos en total</td><td><b>Sin límite</b></td><td>30</td></tr>
          <tr><td>Listas de seguimiento</td><td><b>Sin límite</b></td><td>1</td></tr>
          <tr><td>Alertas</td><td><b>Sin límite*</b></td><td>3</td></tr>
          <tr><td>Histórico</td><td>Desde 2000</td><td><b>5.000 velas</b></td></tr>
          <tr><td>Publicidad</td><td><b>No</b></td><td>Sí</td></tr>
          <tr><td>Cookies de seguimiento</td><td><b>No</b></td><td>Sí</td></tr>
          <tr><td>Pine Script</td><td>Parcial</td><td><b>Completo</b></td></tr>
          <tr><td>Cuenta / sincronización</td><td>No</td><td><b>Sí</b></td></tr>
          <tr><td>Screeners y noticias</td><td>No</td><td><b>Sí</b></td></tr>
          <tr><td>Uso continuado</td><td><b>Sin límite</b></td><td>10 minutos</td></tr>
        </tbody>
      </table>
      <p class="oc-muted">* Solo con la app abierta.<br>
      ** Comparativa a 22 de diciembre de 2026; TradingView podría modificar las limitaciones de su software en el futuro.</p>`;
    body.querySelector('[data-testid="oc-changelog-btn"]')?.addEventListener('click', () => changelogDialog(ctx));
    const dlg = new Dialog({ title: 'Acerca de Gráficos', content: body, host: ctx.host, className: 'oc-about-dialog', closeOnBackdrop: true, onOpenChange: (o) => !o && setTimeout(() => dlg.destroy(), 300) });
    dlg.show();
}

/** Minimal Markdown rendering for CHANGELOG.md (headings, bullets, bold, code, links). */
function changelogHtml(md: string): string {
    const inline = (text: string): string =>
        text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\[([^\]]+)\]\((https:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    const out: string[] = [];
    let list = false;
    const closeList = (): void => {
        if (list) out.push('</ul>');
        list = false;
    };
    for (const raw of md.split('\n')) {
        const line = raw.trim();
        if (!line) {
            closeList();
        } else if (line.startsWith('### ')) {
            closeList();
            out.push(`<h3>${inline(line.slice(4))}</h3>`);
        } else if (line.startsWith('# ')) {
            closeList();
            out.push(`<h2>${inline(line.slice(2))}</h2>`);
        } else if (line.startsWith('- ')) {
            if (!list) out.push('<ul>');
            list = true;
            out.push(`<li>${inline(line.slice(2))}`);
        } else if (list && out.length && out[out.length - 1]!.startsWith('<li>')) {
            out[out.length - 1] += ` ${inline(line)}`;
        } else {
            closeList();
            out.push(`<p>${inline(line.replace(/^>\s*/, ''))}</p>`);
        }
    }
    closeList();
    return out.join('\n');
}

function changelogDialog(ctx: WidgetContext): void {
    const body = document.createElement('div');
    body.className = 'oc-changelog';
    body.innerHTML = changelogHtml(CHANGELOG);
    const dlg = new Dialog({ title: `Registro de cambios · v${VERSIONS.app}`, content: body, host: ctx.host, className: 'oc-changelog-dialog', closeOnBackdrop: true, onOpenChange: (o) => !o && setTimeout(() => dlg.destroy(), 300) });
    dlg.show();
}

export function registerThemeActions(): void {
    registerWidgetAction({
        id: 'oc.brand',
        target: 'topbar',
        align: 'left',
        order: -1000,
        icon: 'oc-logo',
        label: 'Gráficos',
        run: (ctx) => aboutDialog(ctx),
    });
    registerWidgetAction({
        id: 'oc.theme',
        target: 'topbar',
        icon: 'oc-sun',
        iconOnly: true,
        label: 'Cambiar tema claro/oscuro',
        run: () => applyThemeMode(themeMode() === 'dark' ? 'light' : 'dark'),
    });
}
