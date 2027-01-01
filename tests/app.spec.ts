// Gráficos — end-to-end suite (Playwright + the installed Google Chrome).
// Every test starts from an empty browser profile against live public market data.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
    addNativeFromPicker,
    addScriptApi,
    chartBox,
    clickChart,
    closeDialogs,
    consoleText,
    editorText,
    expect,
    freezeWithReplay,
    indicatorByTitle,
    indicators,
    type IndicatorInfo,
    market,
    openEditor,
    openPanel,
    pasteCode,
    readout,
    scriptPlots,
    setTimeframeUi,
    test,
    waitConsole,
    waitLoaded,
    waitReady,
} from './helpers';
import { ema, parseEs, rsi, sma } from './reference';
import * as S from './scripts';

const ENGINE_FAILED = /\[vela\] indicator "[^"]+" failed/;

async function closes(page: Page): Promise<Array<{ time: number; value: number }>> {
    const plots = await scriptPlots(page, 'VERIF');
    return plots.c!.filter((p): p is { time: number; value: number } => p.value !== null);
}

async function clickWatchRow(page: Page, symbol: string): Promise<void> {
    await openPanel(page, 'Lista de seguimiento');
    await page.locator(`[data-testid="watch-row"][data-symbol="${symbol}"]`).click();
}

async function runFromEditor(page: Page, code: string, title: string): Promise<void> {
    await pasteCode(page, code);
    await page.click('[data-testid="ed-run"]');
    await waitConsole(page, new RegExp(`«${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}» (agregado|actualizado)`));
}

// ── 1. Arranque y datos ──────────────────────────────────────────────────────────────

test('01 · la app abre sin errores', async ({ app }) => {
    const { page } = app;
    await expect(page).toHaveTitle(/Gráficos/);
    await expect(page.locator('[data-action-id="oc.brand"]').first()).toBeVisible();
    await expect(page.locator('#oc-splash')).toHaveCount(0);
    for (const id of ['indicators', 'oc.editor', 'oc.replay', 'oc.status', 'oc.theme', 'oc.backup']) {
        await expect(page.locator(`[data-action-id="${id}"]`).first()).toBeVisible();
    }
    for (const label of ['Lista de seguimiento', 'Alertas de precio', 'Mis indicadores', 'Probador de estrategias']) {
        await expect(page.locator(`button[aria-label="${label}"]`)).toBeVisible();
    }
    await expect(page.locator('[data-action-id="oc.status"]')).toContainText('En vivo', { timeout: 30_000 });
});

test('02 · BTC/USDT 4h con datos reales de Binance', async ({ app, request }) => {
    const { page } = app;
    expect(await market(page)).toEqual({ symbol: 'BINANCE:BTCUSDT', timeframe: '240' });
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await indicatorByTitle(page, 'VERIF');
    const bars = await closes(page);
    expect(bars.length).toBeGreaterThan(1000);
    const resp = await request.get('https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=4h&limit=12');
    test.skip(!resp.ok(), `La API REST de Binance no respondió desde Node (${resp.status()})`);
    const klines = (await resp.json()) as Array<[number, string, string, string, string]>;
    const closed = klines.slice(0, -1); // the last kline is still forming
    const byTime = new Map(bars.map((b) => [b.time, b.value]));
    for (const k of closed) expect(byTime.get(k[0]), `cierre de ${new Date(k[0]).toISOString()}`).toBe(Number(k[4]));
});

test('03 · cambiar a ETH (lista) y a SOL (buscador de símbolos)', async ({ app }) => {
    const { page } = app;
    await clickWatchRow(page, 'BINANCE:ETHUSDT');
    await waitLoaded(page, 'ETHUSDT');
    expect((await market(page)).symbol).toBe('BINANCE:ETHUSDT');
    await page.locator('button', { hasText: /^ETHUSDT$/ }).first().click();
    const dialog = page.locator('[data-slot="dialog-content"]', { hasText: 'Búsqueda de símbolos' });
    await expect(dialog).toBeVisible();
    await dialog.locator('input').first().fill('SOLUSDT');
    await dialog.getByText('SOLUSDT', { exact: true }).first().click();
    await waitLoaded(page, 'SOLUSDT');
    expect((await market(page)).symbol).toMatch(/SOLUSDT/);
});

test('03b · buscador: valores reales de Yahoo fuera del catálogo (UUUU, CASH.MC)', async ({ app, request }) => {
    const { page } = app;
    app.allowErrors(/ERR_TUNNEL_CONNECTION_FAILED|tunnel via proxy/);
    // Remote search needs Yahoo; without it the catalog fallback is the contract.
    const probe = await request.get('/api/yahoo-search?q=UUUU');
    test.skip(!probe.ok(), `La búsqueda de Yahoo no respondió (${probe.status()})`);
    const probeBody = (await probe.json()) as { results?: Array<{ symbol: string }> };
    test.skip(!probeBody.results?.some((r) => r.symbol === 'UUUU'), 'Yahoo no devolvió UUUU al buscar');

    const dialog = page.locator('[data-slot="dialog-content"]', { hasText: 'Búsqueda de símbolos' });
    const openPicker = async (current: RegExp): Promise<void> => {
        await page.locator('button', { hasText: current }).first().click();
        await expect(dialog).toBeVisible();
    };
    // UUUU (EE. UU.) is not in the curated catalog: it must come from Yahoo.
    await openPicker(/^BTCUSDT$/);
    await dialog.locator('input').first().fill('UUUU');
    await expect(dialog.getByText('Energy Fuels').first()).toBeVisible({ timeout: 20_000 });
    await dialog.getByText('UUUU', { exact: true }).first().click();
    await waitLoaded(page, 'UUUU');
    expect((await market(page)).symbol).toBe('YAHOO:UUUU');
    // «CASH» finds both the US value and Prosegur Cash (CASH.MC, Madrid).
    await openPicker(/^UUUU$/);
    await dialog.locator('input').first().fill('CASH');
    await expect(dialog.getByText('Prosegur Cash').first()).toBeVisible({ timeout: 20_000 });
    await dialog.getByText('CASH.MC', { exact: true }).first().click();
    await waitLoaded(page, 'CASH.MC');
    expect((await market(page)).symbol).toBe('YAHOO:CASH.MC');
    // A mistyped currency code («EURMEX» for EUR/MXN) returns nothing: the
    // search does not correct what the user typed.
    await openPicker(/^CASH\.MC$/);
    await dialog.locator('input').first().fill('EURMEX');
    await page.waitForTimeout(2_500);
    await expect(dialog.getByText('EURMXN', { exact: true })).toHaveCount(0);
    // Catalog regressions: EURGBP and SAN.MC still show exactly once each venue.
    await dialog.locator('input').first().fill('EURGBP');
    await expect(dialog.getByText('EURGBP', { exact: true }).first()).toBeVisible();
    await dialog.locator('input').first().fill('SAN.MC');
    await expect(dialog.getByText('Banco Santander').first()).toBeVisible();
    await expect(dialog.getByText('SAN.MC', { exact: true })).toHaveCount(1);
    await page.keyboard.press('Escape');

    // The watchlist search merges the same remote results.
    await openPanel(page, 'Lista de seguimiento');
    await page.fill('[data-testid="watch-add"]', 'UUUU');
    await page.locator('.oc-suggest-item[data-symbol="YAHOO:UUUU"]').first().click();
    await expect(page.locator('[data-testid="watch-row"][data-symbol="YAHOO:UUUU"]')).toBeVisible();
    await page.fill('[data-testid="watch-add"]', 'CASH');
    await page.locator('.oc-suggest-item[data-symbol="YAHOO:CASH.MC"]').first().click();
    await expect(page.locator('[data-testid="watch-row"][data-symbol="YAHOO:CASH.MC"]')).toBeVisible();
    await page.fill('[data-testid="watch-add"]', 'EURGBP');
    await page.locator('.oc-suggest-item[data-symbol="FX:EURGBP"]').first().click();
    await expect(page.locator('[data-testid="watch-row"][data-symbol="FX:EURGBP"]')).toBeVisible();
    await page.fill('[data-testid="watch-add"]', 'EURMEX');
    await page.waitForTimeout(2_500);
    await expect(page.locator('.oc-suggest-item[data-symbol="FX:EURMXN"]')).toHaveCount(0);
});


test('03c · IBEX Medium/Small Cap: histórico diario/semanal/mensual desde BME', async ({ request }) => {
    // Yahoo serves a single daily bar for INDC.MC/INDS.MC; the proxy must
    // bring ~5 years of BME daily history and aggregate weekly/monthly.
    const barsOf = async (symbol: string, interval: string, range: string) => {
        const res = await request.get(`/api/yahoo?symbol=${symbol}&interval=${interval}&range=${range}`);
        test.skip(!res.ok(), `El proxy de datos no respondió (${res.status()})`);
        const body = (await res.json()) as { bars?: Array<{ time: number; close: number }>; source?: string };
        return body;
    };
    for (const symbol of ['INDS.MC', 'INDC.MC']) {
        const daily = await barsOf(symbol, '1d', '10y');
        expect(daily.source).toBe('bme');
        expect(daily.bars!.length).toBeGreaterThan(1000);
        const weekly = await barsOf(symbol, '1wk', '10y');
        expect(weekly.bars!.length).toBeGreaterThan(200);
        const monthly = await barsOf(symbol, '1mo', 'max');
        expect(monthly.bars!.length).toBeGreaterThanOrEqual(55);
        // Aggregated closes must end at the same last close as the daily series.
        expect(weekly.bars!.at(-1)!.close).toBeCloseTo(daily.bars!.at(-1)!.close, 6);
        expect(monthly.bars!.at(-1)!.close).toBeCloseTo(daily.bars!.at(-1)!.close, 6);
    }
});


test('03e · mensual Yahoo: una vela por mes, no semanal ni trimestral', async ({ request }) => {
    // range=max makes Yahoo pick granularity by history length: IB01L.XC
    // (short history) came back weekly and AAPL (long) quarterly, both as
    // 1mo. The proxy must return true monthly bars for both.
    for (const symbol of ['IB01L.XC', 'AAPL']) {
        const res = await request.get(`/api/yahoo?symbol=${symbol}&interval=1mo&range=max`);
        test.skip(!res.ok(), `El proxy de datos no respondió (${res.status()})`);
        const body = (await res.json()) as { bars: Array<{ time: number }> };
        const gaps = body.bars
            .slice(1)
            .map((bar, i) => (bar.time - body.bars[i]!.time) / 86_400_000)
            .sort((a, b) => a - b);
        const median = gaps[Math.floor(gaps.length / 2)]!;
        expect(median).toBeGreaterThan(20);
        expect(median).toBeLessThan(40);
    }
});


test('03d · «Acerca de»: fuentes, sin fila Datos .MC, versión y registro de cambios', async ({ app }) => {
    const { page } = app;
    app.allowErrors(/ERR_TUNNEL_CONNECTION_FAILED|tunnel via proxy/);
    await page.locator('button', { hasText: /^Gráficos$/ }).first().click();
    const about = page.locator('[data-slot="dialog-content"]', { hasText: 'Acerca de Gráficos' });
    await expect(about).toBeVisible();
    expect((await about.boundingBox())!.width).toBeGreaterThan(700);
    await expect(about).toContainText('Yahoo Finance');
    await expect(about).toContainText('BME para el histórico diario del IBEX Medium Cap');
    await expect(about).toContainText('v1.0.');
    await expect(about).not.toContainText('Datos .MC');
    await about.locator('[data-testid="oc-changelog-btn"]').click();
    const changelog = page.locator('.oc-changelog-dialog');
    await expect(changelog).toBeVisible();
    await expect(changelog).toContainText('IBEX Medium Cap y Small Cap con histórico');
    await page.keyboard.press('Escape');
});

test('04 · todas las temporalidades (1m … 1M) cargan', async ({ app }) => {
    test.setTimeout(420_000); // 15 real loads in a row
    const { page } = app;
    for (const tf of ['1', '3', '5', '15', '30', '60', '120', '360', '480', '720', 'D', '3D', 'W', 'M', '240']) {
        await setTimeframeUi(page, tf);
        await waitLoaded(page, 'BTCUSDT', tf);
    }
    expect(await page.evaluate(() => window.__ocTest.unavailable)).toEqual([]);
});

test('05 · la vela actual se actualiza en tiempo real (WebSocket)', async ({ app }) => {
    const { page } = app;
    await page.evaluate(() => {
        (window as any).__closes = [];
        window.__ws.chart.on('bar', (b: { close: number }) => (window as any).__closes.push(b.close));
    });
    await expect.poll(() => page.evaluate(() => (window as any).__closes.length), { timeout: 60_000 }).toBeGreaterThan(2);
    await expect.poll(() => page.evaluate(() => new Set((window as any).__closes).size), { timeout: 90_000 }).toBeGreaterThan(1);
    await expect(page.locator('[data-action-id="oc.status"]')).toContainText('En vivo');
});

// ── 2. Indicadores estándar ─────────────────────────────────────────────────────────

test('06 · 12 indicadores simultáneos desde el buscador', async ({ app }) => {
    const { page } = app;
    const list: Array<[string, string, string]> = [
        ['simple', 'sma', 'Media móvil simple'],
        ['exponencial', 'ema', 'Media móvil exponencial'],
        ['Bollinger', 'bollinger-bands', 'Bandas de Bollinger'],
        ['RSI', 'rsi', 'Índice de fuerza relativa'],
        ['MACD', 'macd', 'MACD'],
        ['Rango verdadero', 'average-true-range', 'Rango verdadero medio'],
        ['SuperTrend', 'supertrend', 'SuperTrend'],
        ['Ichimoku', 'ichimoku-cloud', 'Nube de Ichimoku'],
        ['ponderado por volumen', 'vwap', 'Precio medio ponderado por volumen'],
        ['balance', 'on-balance-volume', 'Volumen en balance'],
        ['Estocástico', 'stochastic', 'Estocástico'],
        ['direccional', 'average-directional-index', 'Índice direccional medio'],
    ];
    for (const [q, type] of list) await addNativeFromPicker(page, q, type);
    await closeDialogs(page);
    for (const [, , title] of list) await indicatorByTitle(page, title);
    expect((await indicators(page)).length).toBeGreaterThanOrEqual(13);
    await page.screenshot({ path: 'tests/.output/06-doce-indicadores.png' });
});

test('07 · modificar parámetros de la EMA (20 → 50) y verificar el valor', async ({ app }) => {
    const { page } = app;
    await addNativeFromPicker(page, 'exponencial', 'ema');
    await closeDialogs(page);
    await indicatorByTitle(page, 'Media móvil exponencial');
    const changed = await page.evaluate(() => {
        const h = window.__ws.chart.indicators().find((i: any) => i.nativeType === 'ema');
        h.setInputs({ length: 50 });
        return h.inputValues().length;
    });
    expect(changed).toBe(50);
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await indicatorByTitle(page, 'VERIF');
    const all = await closes(page);
    await freezeWithReplay(page, 100, all);
    let shown = NaN;
    let ref = NaN;
    await expect
        .poll(
            async () => {
                const frozen = await closes(page);
                const values = frozen.map((p) => p.value);
                ref = ema(values, 50).at(-1)!;
                shown = parseEs((await readout(page))['Media móvil exponencial']?.['EMA'] ?? 'NaN');
                return Math.abs(shown - ref);
            },
            { timeout: 30_000 },
        )
        .toBeLessThan(0.006);
    expect(Number.isFinite(shown) && Number.isFinite(ref)).toBe(true);
});

test('08 · agregar RSI y MACD (paneles propios)', async ({ app }) => {
    const { page } = app;
    await addNativeFromPicker(page, 'RSI', 'rsi');
    await addNativeFromPicker(page, 'MACD', 'macd');
    await closeDialogs(page);
    const r = await indicatorByTitle(page, 'Índice de fuerza relativa');
    const m = await indicatorByTitle(page, 'MACD');
    expect(r.overlay).toBe(false);
    expect(m.overlay).toBe(false);
    expect(r.paneId).not.toBe(m.paneId);
    const rd = await readout(page);
    expect(parseEs(rd['Índice de fuerza relativa']!['RSI']!)).toBeGreaterThanOrEqual(0);
    expect(Object.keys(rd['MACD'] ?? {}).length).toBeGreaterThanOrEqual(2);
});

// ── 3. Dibujos ──────────────────────────────────────────────────────────────────────

const drawings = (page: Page): Promise<Array<{ id: string; type: string; anchors: Array<{ time: number; price: number }>; locked: boolean; style: any }>> =>
    page.evaluate(() => window.__ws.chart.drawings.all());

async function drawTwoPoint(page: Page, toolLabel: string, expectedTool: string, a: [number, number], b: [number, number]): Promise<void> {
    await page.click(`button[aria-label="${toolLabel}"]`);
    expect(await page.evaluate(() => window.__ws.chart.drawings.getTool())).toBe(expectedTool);
    await clickChart(page, a[0], a[1]);
    await clickChart(page, b[0], b[1]);
}

test('09 · dibujar una línea de tendencia (barra de dibujo)', async ({ app }) => {
    const { page } = app;
    await drawTwoPoint(page, 'Líneas', 'trendline', [0.35, 0.45], [0.65, 0.3]);
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    const [d] = await drawings(page);
    expect(d!.type).toBe('trendline');
    expect(d!.anchors).toHaveLength(2);
    expect(d!.anchors[1]!.time).toBeGreaterThan(d!.anchors[0]!.time);
    expect(d!.anchors[1]!.price).toBeGreaterThan(d!.anchors[0]!.price);
});

test('10 · dibujar un retroceso de Fibonacci', async ({ app }) => {
    const { page } = app;
    await drawTwoPoint(page, 'Fibonacci', 'fibretracement', [0.3, 0.7], [0.6, 0.25]);
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    const [d] = await drawings(page);
    expect(d!.type).toBe('fibretracement');
    expect(d!.anchors).toHaveLength(2);
    await page.screenshot({ path: 'tests/.output/10-fibonacci.png' });
});

test('11 · modificar, bloquear, duplicar, eliminar, deshacer y borrar dibujos', async ({ app }) => {
    const { page } = app;
    await drawTwoPoint(page, 'Líneas', 'trendline', [0.3, 0.5], [0.6, 0.5]);
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    const before = (await drawings(page))[0]!;
    // Move it by dragging the middle of the line.
    const box = await chartBox(page);
    const mid = { x: box.x + box.width * 0.45, y: box.y + box.height * 0.5 };
    await page.mouse.click(mid.x, mid.y);
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y + 40, { steps: 8 });
    await page.mouse.move(mid.x, mid.y + 80, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await drawings(page))[0]!.anchors[0]!.price).not.toBe(before.anchors[0]!.price);
    const moved = (await drawings(page))[0]!;
    expect(moved.anchors[0]!.price).toBeLessThan(before.anchors[0]!.price);
    // Style + lock via the drawings API (same calls the drawing settings use).
    await page.evaluate((id) => window.__ws.chart.drawings.update(id, { style: { lineColor: '#ff0000', lineWidth: 3 } }), moved.id);
    expect((await drawings(page))[0]!.style.lineColor).toBe('#ff0000');
    await page.evaluate((id) => window.__ws.chart.drawings.lock(id, true), moved.id);
    expect((await drawings(page))[0]!.locked).toBe(true);
    await page.evaluate((id) => window.__ws.chart.drawings.lock(id, false), moved.id);
    // Delete with the keyboard after selecting it with a click.
    await page.mouse.click(mid.x, mid.y + 80);
    await page.keyboard.press('Delete');
    await expect.poll(async () => (await drawings(page)).length).toBe(0);
    // Undo from the top bar.
    await page.click('button[aria-label="Deshacer"]');
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    await page.evaluate((id) => window.__ws.chart.drawings.duplicate([id]), moved.id);
    await expect.poll(async () => (await drawings(page)).length).toBe(2);
    await page.evaluate(() => window.__ws.chart.drawings.clear());
    await expect.poll(async () => (await drawings(page)).length).toBe(0);
});

test('11b · los dibujos son por símbolo: no se comparten entre valores', async ({ app }) => {
    const { page } = app;
    // Draw on BTC (the starting symbol).
    await drawTwoPoint(page, 'Líneas', 'trendline', [0.35, 0.45], [0.65, 0.3]);
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    const btcDrawing = (await drawings(page))[0]!;

    // Switching to ETH must not carry the BTC line over.
    await clickWatchRow(page, 'BINANCE:ETHUSDT');
    await waitLoaded(page, 'ETHUSDT');
    await expect.poll(async () => (await drawings(page)).length).toBe(0);

    // ETH gets its own drawing.
    await drawTwoPoint(page, 'Fibonacci', 'fibretracement', [0.3, 0.7], [0.6, 0.25]);
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    expect((await drawings(page))[0]!.type).toBe('fibretracement');

    // Back on BTC, its own line returns (same id) and the ETH Fibonacci is gone.
    await clickWatchRow(page, 'BINANCE:BTCUSDT');
    await waitLoaded(page, 'BTCUSDT');
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    expect((await drawings(page))[0]!.id).toBe(btcDrawing.id);
    expect((await drawings(page))[0]!.type).toBe('trendline');

    // After a reload the BTC set is still BTC's, and ETH still has only its own.
    await page.waitForTimeout(1500); // let the per-symbol store and autosaves settle
    await page.reload();
    await waitReady(page);
    expect((await market(page)).symbol).toBe('BINANCE:BTCUSDT');
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    expect((await drawings(page))[0]!.id).toBe(btcDrawing.id);
    await clickWatchRow(page, 'BINANCE:ETHUSDT');
    await waitLoaded(page, 'ETHUSDT');
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    expect((await drawings(page))[0]!.type).toBe('fibretracement');
});

test('11c · barra de herramientas favoritas: estrella, clic que arma, persiste y desaparece', async ({ app }) => {
    const { page } = app;
    app.allowErrors(/ERR_TUNNEL_CONNECTION_FAILED|tunnel via proxy/);
    const bar = page.locator('[data-testid="fav-tools"]');
    const hlineBtn = page.locator('[data-testid="fav-tool"][data-tool="hline"]');
    // Sin favoritas no hay barra.
    await expect(bar).toBeHidden();
    await expect(hlineBtn).toHaveCount(0);

    const openLinesFlyout = async (): Promise<void> => {
        await page.hover('button[aria-label="Líneas"]');
        await page.click('button[aria-label="Líneas — más"]');
        await expect(page.locator('.vela-dtb-item', { hasText: 'Línea horizontal' }).first()).toBeVisible();
    };
    const hlineRow = () => page.locator('.vela-dtb-item', { hasText: 'Línea horizontal' }).first();

    // Marcar la línea horizontal con la estrella: aparece en la barra al momento.
    await openLinesFlyout();
    await hlineRow().locator('[aria-label="Agregar a favoritos"]').click();
    await expect(bar).toBeVisible();
    await expect(hlineBtn).toBeVisible();
    await expect(hlineBtn).toHaveAttribute('aria-label', 'Línea horizontal');
    await page.keyboard.press('Escape');

    // Clic en la barra arma la herramienta; otro clic la desarma.
    await hlineBtn.click();
    expect(await page.evaluate(() => window.__ws.chart.drawings.getTool())).toBe('hline');
    await expect(hlineBtn).toHaveAttribute('aria-pressed', 'true');
    await hlineBtn.click();
    expect(await page.evaluate(() => window.__ws.chart.drawings.getTool())).toBeNull();
    await expect(hlineBtn).toHaveAttribute('aria-pressed', 'false');

    // Persiste tras recargar (estado del workspace) y sigue armando.
    await page.waitForTimeout(1500); // let the workspace autosave settle
    await page.reload();
    await waitReady(page);
    await expect(hlineBtn).toBeVisible();
    await hlineBtn.click();
    expect(await page.evaluate(() => window.__ws.chart.drawings.getTool())).toBe('hline');
    await page.keyboard.press('Escape');

    // Desmarcar la estrella la quita de la barra y la barra se oculta.
    await openLinesFlyout();
    await hlineRow().locator('[aria-label="Quitar de favoritos"]').click();
    await expect(hlineBtn).toHaveCount(0);
    await expect(bar).toBeHidden();
    await page.keyboard.press('Escape');
});


test('11f · favoritas: Medir/Borrador con estrella, barra arrastrable y sin sincronizar dibujos', async ({ app }) => {
    const { page } = app;
    app.allowErrors(/ERR_TUNNEL_CONNECTION_FAILED|tunnel via proxy/);
    const bar = page.locator('[data-testid="fav-tools"]');
    // La sincronización de dibujos entre gráficos está oculta.
    await expect(page.locator('button[aria-label="Sincronizar dibujos en todos los gráficos"]')).toBeHidden();

    // Marcar Medir y Borrador con su estrella: aparecen en la barra.
    await page.locator('[data-testid="fav-function-star"][data-mode="measure"]').first().click({ force: true });
    await page.locator('[data-testid="fav-function-star"][data-mode="eraser"]').first().click({ force: true });
    await expect(bar).toBeVisible();
    const measureBtn = page.locator('[data-testid="fav-function"][data-mode="measure"]');
    const eraserBtn = page.locator('[data-testid="fav-function"][data-mode="eraser"]');
    await expect(measureBtn).toBeVisible();
    await expect(eraserBtn).toBeVisible();

    // Clic en la barra activa el modo; otro clic lo desactiva.
    await measureBtn.click();
    expect(await page.evaluate(() => window.__ws.chart.drawings.getMode())).toBe('measure');
    await expect(measureBtn).toHaveAttribute('aria-pressed', 'true');
    await measureBtn.click();
    expect(await page.evaluate(() => window.__ws.chart.drawings.getMode())).toBeNull();
    await eraserBtn.click();
    expect(await page.evaluate(() => window.__ws.chart.drawings.getMode())).toBe('eraser');
    await page.keyboard.press('Escape');

    // Arrastrar la barra por el asa la mueve y recuerda la posición al recargar.
    const handle = page.locator('[data-testid="fav-tools-handle"]');
    const before = (await bar.boundingBox())!;
    const hb = (await handle.boundingBox())!;
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + 320, hb.y + 160, { steps: 10 });
    await page.mouse.up();
    const moved = (await bar.boundingBox())!;
    expect(moved.x).toBeGreaterThan(before.x + 200);
    expect(moved.y).toBeGreaterThan(before.y + 80);
    await page.reload();
    await waitReady(page);
    await expect(measureBtn).toBeVisible();
    const afterReload = (await bar.boundingBox())!;
    expect(Math.abs(afterReload.x - moved.x)).toBeLessThan(3);
    expect(Math.abs(afterReload.y - moved.y)).toBeLessThan(3);

    // Doble clic en el asa la devuelve a su sitio por defecto.
    await handle.dblclick();
    const reset = (await bar.boundingBox())!;
    expect(Math.abs(reset.x - before.x)).toBeLessThan(3);
});


test('11g · heatmap del libro de órdenes: aparece en el buscador y se añade al gráfico', async ({ app }) => {
    const { page } = app;
    app.allowErrors(/ERR_TUNNEL_CONNECTION_FAILED|tunnel via proxy/);
    await page.evaluate(() => window.__ws.chart.addNativeIndicator('oc.orderbook-heatmap'));
    await expect
        .poll(async () => page.evaluate(() => window.__ws.chart.indicators().map((i: any) => i.nativeType ?? i.title)))
        .toContain('oc.orderbook-heatmap');
    // La columna en vivo llega tras sincronizar el libro (foto + stream).
    await page.waitForTimeout(6000);
    await page.screenshot({ path: 'test-results/heatmap.png' });
});

test('11d · Shift+clic sobre una línea horizontal mide desde ahí, no la selecciona ni la mueve', async ({ app }) => {
    const { page } = app;
    app.allowErrors(/ERR_TUNNEL_CONNECTION_FAILED|tunnel via proxy/);
    const box = await chartBox(page);
    const at = (fx: number, fy: number) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
    const mode = () => page.evaluate(() => window.__ws.chart.drawings.getMode());

    // Dibujar una línea horizontal a media altura.
    await page.hover('button[aria-label="Líneas"]');
    await page.click('button[aria-label="Líneas — más"]');
    await page.locator('.vela-dtb-item', { hasText: 'Línea horizontal' }).first().click();
    expect(await page.evaluate(() => window.__ws.chart.drawings.getTool())).toBe('hline');
    const onLine = at(0.45, 0.5);
    await page.mouse.click(onLine.x, onLine.y);
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    const line = (await drawings(page))[0]!;
    expect(line.type).toBe('hline');
    await page.keyboard.press('Escape'); // deseleccionar: el Shift+clic parte de reposo

    // Shift+arrastrar empezando justo sobre la línea: debe medir, no moverla.
    const measureEnd = at(0.62, 0.34);
    await page.keyboard.down('Shift');
    await page.mouse.move(onLine.x, onLine.y);
    await page.mouse.down();
    await page.mouse.move(measureEnd.x, measureEnd.y, { steps: 8 });
    expect(await mode()).toBe('measure');
    await page.mouse.up();
    await page.keyboard.up('Shift');
    expect((await drawings(page))[0]!.anchors[0]!.price).toBe(line.anchors[0]!.price);

    // Vecino: Shift+arrastrar en zona libre sigue midiendo igual que antes.
    const freeStart = at(0.3, 0.82);
    const freeEnd = at(0.46, 0.66);
    await page.keyboard.down('Shift');
    await page.mouse.move(freeStart.x, freeStart.y);
    await page.mouse.down();
    await page.mouse.move(freeEnd.x, freeEnd.y, { steps: 8 });
    expect(await mode()).toBe('measure');
    await page.mouse.up();
    await page.keyboard.up('Shift');
    expect((await drawings(page))[0]!.anchors[0]!.price).toBe(line.anchors[0]!.price);

    // Vecino: arrastrar la línea sin Shift sigue seleccionándola y moviéndola.
    await page.mouse.move(onLine.x, onLine.y);
    await page.mouse.down();
    await page.mouse.move(onLine.x, onLine.y + 60, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await drawings(page))[0]!.anchors[0]!.price).not.toBe(line.anchors[0]!.price);
});

test('11e · estilo por defecto automático por temporalidad: 1D y 1W recuerdan el suyo', async ({ app }) => {
    const { page } = app;
    app.allowErrors(/ERR_TUNNEL_CONNECTION_FAILED|tunnel via proxy/);

    const drawHline = async (fy: number) => {
        const before = new Set((await drawings(page)).map((d) => d.id));
        await page.hover('button[aria-label="Líneas"]');
        await page.click('button[aria-label="Líneas — más"]');
        await page.locator('.vela-dtb-item', { hasText: 'Línea horizontal' }).first().click();
        expect(await page.evaluate(() => window.__ws.chart.drawings.getTool())).toBe('hline');
        await clickChart(page, 0.45, fy);
        await expect.poll(async () => (await drawings(page)).length).toBe(before.size + 1);
        const created = (await drawings(page)).find((d) => !before.has(d.id))!;
        expect(created.type).toBe('hline');
        await page.keyboard.press('Escape');
        return created;
    };
    const styleOf = async (id: string) => (await drawings(page)).find((d) => d.id === id)!.style;
    const setStyle = async (id: string, style: Record<string, unknown>) => {
        // La misma llamada que usa el panel de ajustes del dibujo.
        await page.evaluate(
            ([drawingId, patch]) => window.__ws.chart.drawings.update(drawingId, { style: patch }),
            [id, style] as const,
        );
        await expect.poll(async () => (await styleOf(id)).lineColor).toBe(style.lineColor);
    };

    // En 1D: pintar, poner color/grosor A; la siguiente en 1D nace con A.
    await setTimeframeUi(page, 'D');
    const d1 = await drawHline(0.42);
    await setStyle(d1.id, { lineColor: '#ff0000', lineWidth: 3 });
    const d2 = await drawHline(0.52);
    expect((await styleOf(d2.id)).lineColor).toBe('#ff0000');
    expect((await styleOf(d2.id)).lineWidth).toBe(3);

    // En 1W no hereda A: nace con el defecto de siempre; al ponerle B, la
    // siguiente en 1W nace con B.
    await setTimeframeUi(page, 'W');
    const w1 = await drawHline(0.42);
    expect((await styleOf(w1.id)).lineColor).not.toBe('#ff0000');
    await setStyle(w1.id, { lineColor: '#00aa00', lineWidth: 2 });
    const w2 = await drawHline(0.52);
    expect((await styleOf(w2.id)).lineColor).toBe('#00aa00');
    expect((await styleOf(w2.id)).lineWidth).toBe(2);

    // De vuelta en 1D sigue A, y lo ya pintado en 1W no se reestila.
    await setTimeframeUi(page, 'D');
    const d3 = await drawHline(0.62);
    expect((await styleOf(d3.id)).lineColor).toBe('#ff0000');
    expect((await styleOf(d3.id)).lineWidth).toBe(3);
    expect((await styleOf(w2.id)).lineColor).toBe('#00aa00');

    // Persiste tras recargar en ambas temporalidades.
    await page.waitForTimeout(1500); // let the workspace autosave settle
    await page.reload();
    await waitReady(page);
    expect((await market(page)).timeframe).toBe('D');
    const d4 = await drawHline(0.34);
    expect((await styleOf(d4.id)).lineColor).toBe('#ff0000');
    expect((await styleOf(d4.id)).lineWidth).toBe(3);
    await setTimeframeUi(page, 'W');
    const w3 = await drawHline(0.62);
    expect((await styleOf(w3.id)).lineColor).toBe('#00aa00');
    expect((await styleOf(w3.id)).lineWidth).toBe(2);
});

// ── 4. Editor y Pine Script ─────────────────────────────────────────────────────────

test('12 · crear un indicador Pine desde cero en el editor', async ({ app }) => {
    const { page } = app;
    await openEditor(page);
    await page.click('[data-testid="ed-new"]');
    await pasteCode(page, S.FROM_SCRATCH);
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('// escrito a mano');
    await expect.poll(() => editorText(page)).toContain('// escrito a mano');
    await page.click('[data-testid="ed-run"]');
    await waitConsole(page, /«Mi primer indicador» agregado/);
    const ind = await indicatorByTitle(page, 'Mi primer indicador');
    expect(ind.overlay).toBe(true);
    const hma = (await scriptPlots(page, 'Mi primer indicador'))['HMA']!;
    expect(hma.filter((p) => p.value !== null).length).toBeGreaterThan(1000);
});

test('13 · pegar un indicador Pine v5 y ejecutarlo', async ({ app }) => {
    const { page } = app;
    await runFromEditor(page, S.PASTED_V5, 'Squeeze y momentum (v5)');
    const ind = await indicatorByTitle(page, 'Squeeze y momentum (v5)');
    expect(ind.overlay).toBe(false);
    const plots = await scriptPlots(page, 'Squeeze y momentum (v5)');
    expect(Object.keys(plots)).toEqual(expect.arrayContaining(['Momentum', 'Squeeze']));
    expect(plots['Momentum']!.filter((p) => p.value !== null).length).toBeGreaterThan(1000);
    expect(await consoleText(page)).not.toMatch(/✖/);
});

test('14 · pegar un indicador Pine v6 y ejecutarlo', async ({ app }) => {
    const { page } = app;
    await runFromEditor(page, S.PASTED_V6, 'Prueba v6 · bandas y señales');
    const ind = await indicatorByTitle(page, 'Prueba v6 · bandas y señales');
    expect(ind.fills).toBeGreaterThanOrEqual(1);
    const plots = await scriptPlots(page, 'Prueba v6 · bandas y señales');
    expect(Object.keys(plots)).toEqual(expect.arrayContaining(['Superior', 'Inferior', 'Base', 'Rupturas acumuladas']));
    const count = plots['Rupturas acumuladas']!.filter((p) => p.value !== null);
    expect(count.at(-1)!.value).toBeGreaterThan(0); // var + compound assignment accumulate
    expect(await consoleText(page)).not.toMatch(/✖/);
});

test('15 · overlay=true se dibuja sobre el precio', async ({ app }) => {
    const { page } = app;
    await runFromEditor(page, S.PASTED_V6, 'Prueba v6 · bandas y señales');
    const ind = await indicatorByTitle(page, 'Prueba v6 · bandas y señales');
    const vol = (await indicators(page)).find((i) => i.nativeType === 'volume');
    expect(ind.overlay).toBe(true);
    if (vol?.paneId) expect(ind.paneId).toBe(vol.paneId);
});

test('16 · overlay=false se dibuja en un panel propio', async ({ app }) => {
    const { page } = app;
    await runFromEditor(page, S.PANE_SCRIPT, 'Oscilador en panel');
    const ind = await indicatorByTitle(page, 'Oscilador en panel');
    const vol = (await indicators(page)).find((i) => i.nativeType === 'volume');
    expect(ind.overlay).toBe(false);
    expect(ind.paneId).toBeTruthy();
    if (vol?.paneId) expect(ind.paneId).not.toBe(vol.paneId);
});

test('17 · inputs: esquema, cambio de valores y recálculo exacto', async ({ app }) => {
    const { page } = app;
    await runFromEditor(page, S.INPUTS_SCRIPT, 'Prueba de inputs');
    await indicatorByTitle(page, 'Prueba de inputs');
    const schema = await page.evaluate(() => {
        const h = window.__ws.chart.indicators().find((i: any) => (i.source ?? '').includes('Prueba de inputs'));
        return h.inputs.map((i: any) => ({ key: i.key, title: i.title, type: i.type, defval: i.defval, options: i.options }));
    });
    const byTitle = Object.fromEntries(schema.map((s: any) => [s.title, s]));
    expect(Object.keys(byTitle)).toEqual(expect.arrayContaining(['Longitud', 'Fuente', 'Mostrar línea', 'Color', 'Tipo']));
    expect(byTitle['Longitud'].defval).toBe(10);
    expect(byTitle['Tipo'].options).toEqual(['SMA', 'EMA']);
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await indicatorByTitle(page, 'VERIF');
    const check = async (kind: 'SMA' | 'EMA', len: number): Promise<void> => {
        await page.evaluate(
            ([lenKey, kindKey, l, k]) => {
                const h = window.__ws.chart.indicators().find((i: any) => (i.source ?? '').includes('Prueba de inputs'));
                h.setInputs({ [lenKey as string]: l, [kindKey as string]: k });
            },
            [byTitle['Longitud'].key, byTitle['Tipo'].key, len, kind],
        );
        await expect
            .poll(
                async () => {
                    const media = (await scriptPlots(page, 'Prueba de inputs'))['Media']!;
                    const c = await closes(page);
                    const values = c.map((p) => p.value);
                    const ref = kind === 'SMA' ? sma(values, len) : ema(values, len);
                    const refByTime = new Map(c.map((p, i) => [p.time, ref[i]]));
                    let worst = 0;
                    let compared = 0;
                    for (const p of media.slice(len + 300, -2)) {
                        const r = refByTime.get(p.time);
                        if (p.value === null || r === null || r === undefined) continue;
                        worst = Math.max(worst, Math.abs(p.value - r) / Math.abs(r));
                        compared++;
                    }
                    return compared > 500 ? worst : Infinity;
                },
                { timeout: 30_000, message: `${kind}(${len})` },
            )
            .toBeLessThan(1e-9);
    };
    await check('SMA', 50);
    await check('EMA', 30);
});

test('18 · request.security a otra temporalidad (cierre diario previo)', async ({ app, request }) => {
    const { page } = app;
    await runFromEditor(page, S.MTF_SCRIPT, 'Cierre diario previo (MTF)');
    await indicatorByTitle(page, 'Cierre diario previo (MTF)');
    const resp = await request.get('https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=40');
    test.skip(!resp.ok(), `La API REST de Binance no respondió desde Node (${resp.status()})`);
    const daily = new Map(((await resp.json()) as Array<[number, string, string, string, string]>).map((k) => [k[0], Number(k[4])]));
    const prev = (await scriptPlots(page, 'Cierre diario previo (MTF)'))['Cierre D-1']!;
    const DAY = 86_400_000;
    const recent = prev.filter((p) => p.time >= Date.now() - 25 * DAY);
    let compared = 0;
    const mismatches: string[] = [];
    for (const p of recent) {
        const expected = daily.get(Math.floor(p.time / DAY) * DAY - DAY);
        if (expected === undefined) continue;
        compared++;
        if (p.value !== expected) mismatches.push(`${new Date(p.time).toISOString()}: ${p.value} ≠ ${expected}`);
    }
    expect(compared).toBeGreaterThan(100);
    expect(mismatches.slice(0, 5)).toEqual([]);
});

test('19 · error de sintaxis intencional: mensaje real con línea', async ({ app }) => {
    const { page } = app;
    app.allowErrors(ENGINE_FAILED);
    await pasteCode(page, S.SYNTAX_ERROR);
    await page.click('[data-testid="ed-run"]');
    const text = await waitConsole(page, /✖/);
    expect(text).toMatch(/línea \d+/);
    await expect(page.locator('[data-testid="editor-code"] .squiggly-error').first()).toBeAttached();
    expect((await indicators(page)).some((i) => i.title === 'Con error de sintaxis')).toBe(false);
});

test('20 · guardar el script en «Mis indicadores»', async ({ app }) => {
    const { page } = app;
    await pasteCode(page, S.FROM_SCRATCH);
    await page.click('[data-testid="ed-save"]');
    await page.fill('[data-testid="prompt-input"]', 'Mi HMA guardado');
    await page.click('[data-testid="prompt-ok"]');
    await waitConsole(page, /Guardado en «Mis indicadores» como «Mi HMA guardado»/);
    await openPanel(page, 'Mis indicadores');
    await expect(page.locator('[data-testid="lib-row"][data-name="Mi HMA guardado"]')).toBeVisible();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('oc.library') ?? '[]'));
    expect(stored.find((s: any) => s.name === 'Mi HMA guardado')?.source).toBe(S.FROM_SCRATCH);
});

test('21 · recargar la página conserva todo', async ({ app }) => {
    const { page } = app;
    await clickWatchRow(page, 'BINANCE:ETHUSDT');
    await waitLoaded(page, 'ETHUSDT');
    await setTimeframeUi(page, '60');
    await addNativeFromPicker(page, 'RSI', 'rsi');
    await closeDialogs(page);
    await runFromEditor(page, S.FROM_SCRATCH, 'Mi primer indicador');
    await drawTwoPoint(page, 'Líneas', 'trendline', [0.35, 0.45], [0.65, 0.3]);
    await expect.poll(async () => (await drawings(page)).length).toBe(1);
    await page.click('[data-action-id="oc.theme"]');
    await page.waitForTimeout(2500); // let the debounced autosaves run
    await page.reload();
    await waitReady(page);
    expect(await market(page)).toEqual({ symbol: 'BINANCE:ETHUSDT', timeframe: '60' });
    await indicatorByTitle(page, 'Índice de fuerza relativa');
    await indicatorByTitle(page, 'Mi primer indicador');
    expect(await drawings(page)).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.dataset.ocTheme)).toBe('light');
    await expect(page.locator('[data-testid="pine-editor"]')).toBeVisible();
    await expect.poll(() => editorText(page)).toBe(S.FROM_SCRATCH);
});

test('22 · al cambiar de activo los indicadores propios se recalculan', async ({ app }) => {
    const { page } = app;
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await indicatorByTitle(page, 'VERIF');
    const btc = (await closes(page)).at(-1)!.value;
    expect(btc).toBeGreaterThan(5000);
    await clickWatchRow(page, 'BINANCE:ETHUSDT');
    await waitLoaded(page, 'ETHUSDT');
    await expect.poll(async () => (await closes(page)).at(-1)!.value, { timeout: 45_000 }).toBeLessThan(btc / 5);
    const eth = await closes(page);
    expect(eth.length).toBeGreaterThan(1000);
});

test('23 · exportar e importar la configuración (copia de seguridad)', async ({ app }) => {
    const { page } = app;
    await addNativeFromPicker(page, 'RSI', 'rsi');
    await closeDialogs(page);
    await indicatorByTitle(page, 'Índice de fuerza relativa');
    await pasteCode(page, S.FROM_SCRATCH);
    await page.click('[data-testid="ed-save"]');
    await page.fill('[data-testid="prompt-input"]', 'Copia de prueba');
    await page.click('[data-testid="prompt-ok"]');
    await page.click('[data-testid="ed-run"]');
    await indicatorByTitle(page, 'Mi primer indicador');
    await page.waitForTimeout(2500);
    await page.click('[data-action-id="oc.backup"]');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid="backup-export"]')]);
    const file = 'tests/.output/backup-prueba.json';
    await download.saveAs(file);
    const backup = JSON.parse(readFileSync(file, 'utf8'));
    expect(backup.app).toBe('graficos');
    expect(backup.kind).toBe('backup');
    expect(backup.data.library.some((s: any) => s.name === 'Copia de prueba')).toBe(true);
    expect(backup.data.jsConsent).toBeUndefined();
    // Wipe everything with «Restablecer todo» (same dialog, still open), confirm it is gone…
    await page.getByRole('button', { name: 'Restablecer todo' }).click();
    await Promise.all([page.waitForEvent('load'), page.click('[data-testid="confirm-ok"]')]);
    await waitReady(page);
    expect((await indicators(page)).some((i) => i.title === 'Índice de fuerza relativa')).toBe(false);
    expect((await indicators(page)).some((i) => i.title === 'Mi primer indicador')).toBe(false);
    const wiped = await page.evaluate(() => JSON.parse(localStorage.getItem('oc.library') ?? '[]'));
    expect(wiped.some((s: any) => s.name === 'Copia de prueba')).toBe(false);
    // …and bring it back from the file.
    await page.click('[data-action-id="oc.backup"]');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-testid="backup-import"]')]);
    await chooser.setFiles(file);
    await Promise.all([page.waitForEvent('load'), page.click('[data-testid="confirm-ok"]')]);
    await waitReady(page);
    await indicatorByTitle(page, 'Índice de fuerza relativa');
    await indicatorByTitle(page, 'Mi primer indicador');
    const lib = await page.evaluate(() => JSON.parse(localStorage.getItem('oc.library') ?? '[]'));
    expect(lib.some((s: any) => s.name === 'Copia de prueba')).toBe(true);
});

test('24 · verificación numérica de SMA, EMA y RSI (nativos y PineTS) contra una implementación independiente', async ({ app }) => {
    const { page } = app;
    await page.evaluate(() => ['sma', 'ema', 'rsi'].forEach((t) => window.__ws.chart.addNativeIndicator(t)));
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await indicatorByTitle(page, 'VERIF');
    await freezeWithReplay(page, 150, await closes(page));
    let report: Record<string, number> = {};
    await expect
        .poll(
            async () => {
                const plots = await scriptPlots(page, 'VERIF');
                const c = plots.c!.map((p) => p.value!);
                const refSma = sma(c, 20);
                const refEma = ema(c, 20);
                const refRsi = rsi(c, 14);
                const rd = await readout(page);
                const worst = (key: 'sma' | 'ema' | 'rsi', ref: Array<number | null>): number => {
                    let w = 0;
                    plots[key]!.forEach((p, i) => {
                        if (i < 200 || p.value === null || ref[i] === null) return;
                        w = Math.max(w, Math.abs(p.value - ref[i]!));
                    });
                    return w;
                };
                report = {
                    nativeSma: Math.abs(parseEs(rd['Media móvil simple']!['SMA']!) - refSma.at(-1)!),
                    nativeEma: Math.abs(parseEs(rd['Media móvil exponencial']!['EMA']!) - refEma.at(-1)!),
                    nativeRsi: Math.abs(parseEs(rd['Índice de fuerza relativa']!['RSI']!) - refRsi.at(-1)!),
                    pinetsSma: worst('sma', refSma),
                    pinetsEma: worst('ema', refEma),
                    pinetsRsi: worst('rsi', refRsi),
                    bars: c.length,
                };
                return Math.max(report.nativeSma!, report.nativeEma!, report.nativeRsi!) < 0.006 && report.pinetsSma! < 1e-6 && report.pinetsEma! < 1e-6 && report.pinetsRsi! < 1e-6;
            },
            { timeout: 45_000 },
        )
        .toBe(true);
    test.info().annotations.push({ type: 'diferencias máximas', description: JSON.stringify(report) });
    console.log('Verificación numérica:', JSON.stringify(report));
});

// ── 5. Modo PineTS JavaScript, seguridad e IA ──────────────────────────────────────

test('25 · modo JavaScript: pide permiso, corre aislado y bloquea la red', async ({ app }) => {
    const { page } = app;
    app.allowErrors(ENGINE_FAILED);
    await openEditor(page);
    await page.selectOption('[data-testid="editor-mode"]', 'pinets-js');
    await pasteCode(page, S.JS_NETWORK);
    await page.click('[data-testid="ed-add"]');
    await expect(page.locator('.oc-consent')).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await waitConsole(page, /Ejecución cancelada/);
    expect((await indicators(page)).some((i) => i.title === 'JS con red')).toBe(false);
    await page.click('[data-testid="ed-add"]');
    await page.getByRole('button', { name: /Entiendo el riesgo/ }).click();
    await waitConsole(page, /deshabilitado en el entorno aislado/);
    // A correct script runs (new code → asks again) and matches the reference SMA.
    await pasteCode(page, S.JS_OK);
    await page.click('[data-testid="ed-add"]');
    await page.getByRole('button', { name: /Entiendo el riesgo/ }).click();
    await waitConsole(page, /«JS de prueba» agregado/);
    await indicatorByTitle(page, 'JS de prueba');
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await indicatorByTitle(page, 'VERIF');
    const js = (await scriptPlots(page, 'JS de prueba'))['SMA 30 JS']!;
    const c = await closes(page);
    const ref = new Map(sma(c.map((p) => p.value), 30).map((v, i) => [c[i]!.time, v]));
    let worst = 0;
    for (const p of js.slice(100, -2)) if (p.value !== null) worst = Math.max(worst, Math.abs(p.value - ref.get(p.time)!));
    expect(worst).toBeLessThan(1e-6);
});

test('26 · «Adaptar con IA» copia el prompt completo con versión, error y código', async ({ app }) => {
    const { page } = app;
    app.allowErrors(ENGINE_FAILED);
    const bad = '//@version=5\nindicator("Función inexistente")\nx = ta.foobarbaz(close, 3)\nplot(x)';
    await pasteCode(page, bad);
    await page.click('[data-testid="ed-run"]');
    await waitConsole(page, /foobarbaz is not a function/);
    await page.click('[data-testid="ed-ai"]');
    await waitConsole(page, /Prompt «Adaptar con IA» copiado/);
    const prompt = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
    expect(prompt.startsWith('Convierte el siguiente indicador de TradingView escrito en Pine Script a código compatible con PineTS de LuxAlgo.')).toBe(true);
    expect(prompt).toContain('Versión de PineTS:\n0.13.1');
    expect(prompt).toMatch(/Error de ejecución:\n.*foobarbaz is not a function/);
    expect(prompt).toContain(bad);
    expect(prompt).not.toContain('[INSERTAR AUTOMÁTICAMENTE]');
});

// ── 6. Herramientas extra ──────────────────────────────────────────────────────────

test('27 · alerta de precio: se crea, se dispara y queda en el historial', async ({ app }) => {
    const { page } = app;
    await openPanel(page, 'Alertas de precio');
    await page.selectOption('[data-testid="alert-condition"]', 'below');
    await page.fill('[data-testid="alert-level"]', '100000000');
    await page.click('[data-testid="alert-create"]');
    await expect(page.locator('[data-testid="alert-row"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="alert-row"]').first()).toContainText('disparada', { timeout: 30_000 });
    const log = await page.evaluate(() => JSON.parse(localStorage.getItem('oc.alertLog') ?? '[]'));
    expect(log.length).toBeGreaterThanOrEqual(1);
});

test('28 · probador de estrategias con la estrategia de ejemplo', async ({ app }) => {
    const { page } = app;
    await openPanel(page, 'Mis indicadores');
    await page.locator('[data-testid="lib-row"][data-name="Estrategia de ejemplo · Cruce EMA"] [data-testid="lib-add"]').click();
    await indicatorByTitle(page, 'Estrategia de ejemplo · Cruce EMA');
    await openPanel(page, 'Probador de estrategias');
    const metrics = page.locator('[data-testid="tester-metrics"]');
    await expect(metrics).toContainText('Beneficio neto', { timeout: 30_000 });
    const text = await metrics.innerText();
    const trades = Number(/Operaciones cerradas\s+(\d+)/.exec(text)?.[1]);
    expect(trades).toBeGreaterThan(0);
    expect(text).toMatch(/Factor de beneficio\s+[\d,∞—]+/);
    expect(text).toMatch(/Drawdown máximo/);
    expect(text).toMatch(/Comisiones pagadas/);
    await expect(page.locator('.oc-equity-line')).toBeAttached();
    expect(await page.locator('[data-testid="tester-trades"] tr').count()).toBeGreaterThan(trades * 0.5);
});

test('29 · Bar Replay: sin datos futuros, avanzar y salir', async ({ app }) => {
    const { page } = app;
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await indicatorByTitle(page, 'VERIF');
    const lastReal = (await closes(page)).at(-1)!.time;
    await page.click('[data-action-id="oc.replay"]');
    await page.click('[data-testid="replay-pick"]');
    await clickChart(page, 0.5, 0.5);
    await expect(page.locator('[data-testid="replay-status"]')).toContainText('faltan', { timeout: 30_000 });
    const cursor = await page.evaluate(() => window.__ws.replay.state.cursorTime);
    expect(cursor).toBeLessThan(lastReal);
    await expect.poll(async () => (await closes(page)).at(-1)!.time, { timeout: 30_000 }).toBe(cursor);
    await page.click('[data-testid="replay-step"]');
    await expect.poll(() => page.evaluate(() => window.__ws.replay.state.cursorTime)).toBe(cursor + 4 * 3600_000);
    await expect.poll(async () => (await closes(page)).at(-1)!.time, { timeout: 30_000 }).toBe(cursor + 4 * 3600_000);
    await page.click('[data-testid="replay-exit"]');
    await expect.poll(() => page.evaluate(() => window.__ws.replay.state.active)).toBe(false);
    await expect.poll(async () => (await closes(page)).at(-1)!.time, { timeout: 45_000 }).toBeGreaterThanOrEqual(lastReal);
});

test('29b · Bar Replay: estado al cambiar temporalidad/celda, fechas límite y Esc', async ({ app }) => {
    test.setTimeout(300_000);
    const { page } = app;
    const status = page.locator('[data-testid="replay-status"]');
    const replayState = () =>
        page.evaluate(() => ({
            ...window.__ws.replay.state,
            bounds: window.__ws.replay.bounds,
            market: { symbol: window.__ws.chart.market.symbol, timeframe: window.__ws.chart.market.timeframe },
            cells: window.__ws.cells().map((c: any) => ({ id: c.id, timeframe: c.timeframe, replay: { ...c.chart.replay.state }, bounds: c.chart.replay.bounds })),
        }));
    const fillDate = async (ms: number): Promise<void> => {
        await page.evaluate((t) => {
            const d = new Date(t);
            const pad = (n: number) => String(n).padStart(2, '0');
            const input = document.querySelector<HTMLInputElement>('.oc-replay input[type="datetime-local"]')!;
            input.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }, ms);
        await page.locator('[data-testid="replay-strip"] button', { hasText: 'Ir a fecha' }).click();
    };

    await page.click('[data-action-id="oc.replay"]');
    // Esc cancela «Elegir vela»: el clic posterior en el gráfico no inicia nada.
    await page.click('[data-testid="replay-pick"]');
    await expect(status).toContainText('Esc para cancelar');
    await page.keyboard.press('Escape');
    await clickChart(page, 0.5, 0.5);
    await page.waitForTimeout(800);
    expect((await replayState()).active).toBe(false);

    // Fecha futura: no activa el replay y explica por qué.
    await fillDate(Date.now() + 24 * 3600_000);
    await expect(status).toContainText('No hay velas posteriores a esa fecha');
    expect((await replayState()).active).toBe(false);

    // Llegar a la última vela con Paso conserva el aviso de fin.
    let st = await replayState();
    await fillDate(st.bounds!.last - 4 * 3600_000);
    await expect.poll(async () => (await replayState()).remaining).toBe(1);
    await page.click('[data-testid="replay-step"]');
    await expect(status).toContainText('Fin del historial: el replay terminó.');
    expect((await replayState()).active).toBe(false);

    // Cambiar de temporalidad mantiene el instante y la tira re-lee cursor/restantes.
    st = await replayState();
    const target = st.bounds!.last - 40 * 4 * 3600_000;
    await fillDate(target);
    await expect.poll(async () => (await replayState()).cursorTime).toBe(target);
    await setTimeframeUi(page, '60');
    await expect
        .poll(async () => {
            const x = await replayState();
            return x.market.timeframe === '60' && x.active && (await status.innerText()).includes(`faltan ${x.remaining} velas`);
        }, { timeout: 60_000 })
        .toBe(true);
    await setTimeframeUi(page, '240');
    await expect
        .poll(async () => {
            const x = await replayState();
            return x.market.timeframe === '240' && x.active && (await status.innerText()).includes(`faltan ${x.remaining} velas`);
        }, { timeout: 60_000 })
        .toBe(true);

    // Subir a diario trunca a la última vela diaria cerrada (sin ver futuro),
    // pero al volver a 4h se restaura el punto exacto, sin retroceder.
    await setTimeframeUi(page, 'D');
    await expect
        .poll(async () => {
            const x = await replayState();
            return x.market.timeframe === 'D' && x.active && x.cursorTime !== null && x.cursorTime < target;
        }, { timeout: 60_000 })
        .toBe(true);
    await setTimeframeUi(page, '240');
    await expect.poll(async () => (await replayState()).cursorTime, { timeout: 60_000 }).toBe(target);

    // En multigráfico, activar la otra celda actualiza la tira a esa celda.
    await page.evaluate(() => window.__ws.setLayout('2h'));
    await expect.poll(async () => (await replayState()).cells.length).toBe(2);
    await page.evaluate(() => {
        const cells = window.__ws.cells();
        cells[1].setTimeframe('60');
        window.__ws.setActiveCell(cells[0].id);
    });
    await expect
        .poll(async () => {
            const x = await replayState();
            return x.cells[1]!.timeframe === '60' && !!x.cells[1]!.bounds?.last;
        }, { timeout: 60_000 })
        .toBe(true);
    await fillDate(target);
    await expect.poll(async () => (await replayState()).cells.every((c: any) => c.replay.active)).toBe(true);
    await page.evaluate(() => window.__ws.setActiveCell(window.__ws.cells()[1].id));
    await expect
        .poll(async () => {
            const x = await replayState();
            return (await status.innerText()).includes(`faltan ${x.remaining} velas`);
        }, { timeout: 30_000 })
        .toBe(true);
    await page.click('[data-testid="replay-exit"]');
    await expect.poll(async () => (await replayState()).active).toBe(false);

    // Fecha anterior al historial: ajusta al inicio disponible, pero avisando.
    await page.evaluate(() => window.__ws.setLayout('1'));
    await setTimeframeUi(page, 'D');
    await page.click('[data-action-id="oc.replay"]');
    await fillDate(Date.UTC(2000, 0, 1));
    await expect(status).toContainText('anterior al historial disponible', { timeout: 90_000 });
    expect((await replayState()).active).toBe(true);
    await page.click('[data-testid="replay-exit"]');
    await setTimeframeUi(page, '240');
});

test('30 · lista de seguimiento: precios en vivo, agregar y quitar', async ({ app }) => {
    const { page } = app;
    await openPanel(page, 'Lista de seguimiento');
    const btcRow = page.locator('[data-testid="watch-row"][data-symbol="BINANCE:BTCUSDT"]');
    await expect(btcRow).toContainText(/\d{2}\.\d{3},\d{2}/, { timeout: 30_000 });
    const shown = parseEs(/(\d{1,3}(?:\.\d{3})+,\d{2})/.exec(await btcRow.innerText())![1]!);
    const chartClose = await page.evaluate(() => new Promise<number>((r) => window.__ws.chart.on('bar', (b: { close: number }) => r(b.close))));
    expect(Math.abs(shown - chartClose) / chartClose).toBeLessThan(0.01);
    await page.fill('[data-testid="watch-add"]', 'FILUSDT');
    await page.locator('.oc-suggest-item').filter({ hasText: 'FILUSDT' }).first().click();
    const fil = page.locator('[data-testid="watch-row"][data-symbol="BINANCE:FILUSDT"]');
    await expect(fil).toBeVisible();
    await fil.hover();
    await fil.locator('button[aria-label="Quitar de la lista"]').click();
    await expect(fil).toHaveCount(0);
});

test('30b · lista de seguimiento: busca en todas las fuentes (FX y Yahoo) y persiste', async ({ app }) => {
    const { page } = app;
    await openPanel(page, 'Lista de seguimiento');
    // A saved list from before must survive untouched.
    await expect(page.locator('[data-testid="watch-row"][data-symbol="BINANCE:BTCUSDT"]')).toBeVisible();
    await page.fill('[data-testid="watch-add"]', 'EURGBP');
    await page.locator('.oc-suggest-item[data-symbol="FX:EURGBP"]').first().click();
    const fx = page.locator('[data-testid="watch-row"][data-symbol="FX:EURGBP"]');
    await expect(fx).toBeVisible();
    await expect(fx).toContainText(/0,\d{4}/, { timeout: 30_000 });
    await page.fill('[data-testid="watch-add"]', 'SAN.MC');
    await page.locator('.oc-suggest-item[data-symbol="YAHOO:SAN.MC"]').first().click();
    const san = page.locator('[data-testid="watch-row"][data-symbol="YAHOO:SAN.MC"]');
    await expect(san).toBeVisible();
    await expect(san).toContainText(/\d+,\d{2}/, { timeout: 30_000 });
    await page.reload();
    await waitReady(page);
    // The panel restores closed; its toggle may still read active, so click it open.
    if (!(await page.locator('[data-testid="watch-add"]').isVisible())) {
        await page.locator('button[aria-label="Lista de seguimiento"]').click();
    }
    await expect(page.locator('[data-testid="watch-row"][data-symbol="FX:EURGBP"]')).toBeVisible();
    await expect(page.locator('[data-testid="watch-row"][data-symbol="YAHOO:SAN.MC"]')).toBeVisible();
    await expect(page.locator('[data-testid="watch-row"][data-symbol="BINANCE:BTCUSDT"]')).toBeVisible();
});

test('30c · lista de seguimiento: subgrupos desplegables sin perder símbolos', async ({ app }) => {
    const { page } = app;
    app.allowErrors(/ERR_TUNNEL_CONNECTION_FAILED|tunnel via proxy/);
    // Seed a pre-groups save: migration must keep every symbol, favorite and order.
    await page.evaluate(() => localStorage.setItem('oc.watchlists', JSON.stringify({
        lists: [{ id: 'l1', name: 'Mi lista', symbols: ['BINANCE:BTCUSDT', 'BINANCE:ETHUSDT', 'FX:EURGBP'] }],
        activeId: 'l1', favorites: ['BINANCE:ETHUSDT'], sort: 'manual',
    })));
    await page.reload();
    await waitReady(page);
    if (!(await page.locator('[data-testid="watch-add"]').isVisible())) await page.locator('button[aria-label="Lista de seguimiento"]').click();
    await expect(page.locator('[data-testid="watch-row"]')).toHaveCount(3);
    await page.locator('button[aria-label="Nuevo grupo"]').click();
    await page.fill('[data-testid="prompt-input"]', 'USA');
    await page.click('[data-testid="prompt-ok"]');
    await expect(page.locator('[data-testid="watch-group"][data-group="USA"]')).toBeVisible();
    const btc = page.locator('[data-testid="watch-row"][data-symbol="BINANCE:BTCUSDT"]');
    await btc.hover();
    await btc.locator('[data-testid="watch-group-select"]').selectOption({ label: 'USA' });
    await expect(page.locator('[data-testid="watch-group"][data-group=""]')).toContainText('Sin grupo');
    // Collapse hides its tickers; expanding brings them back.
    await page.locator('[data-testid="watch-group"][data-group="USA"] button[aria-label="Compactar grupo"]').click();
    await expect(btc).toHaveCount(0);
    await page.locator('[data-testid="watch-group"][data-group="USA"] button[aria-label="Ampliar grupo"]').click();
    await expect(btc).toBeVisible();
    // Rename + persistence across reload.
    await page.locator('[data-testid="watch-group"][data-group="USA"] button[aria-label="Renombrar grupo"]').click();
    await page.fill('[data-testid="prompt-input"]', 'CRYPTO');
    await page.click('[data-testid="prompt-ok"]');
    await page.reload();
    await waitReady(page);
    if (!(await page.locator('[data-testid="watch-add"]').isVisible())) await page.locator('button[aria-label="Lista de seguimiento"]').click();
    await expect(page.locator('[data-testid="watch-group"][data-group="CRYPTO"]')).toBeVisible();
    await expect(page.locator('[data-testid="watch-row"]')).toHaveCount(3);
    // Deleting the group keeps its tickers, ungrouped.
    await page.locator('[data-testid="watch-group"][data-group="CRYPTO"] button[aria-label="Eliminar grupo"]').click();
    await page.locator('button', { hasText: 'Eliminar' }).last().click();
    await expect(page.locator('[data-testid="watch-group"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="watch-row"]')).toHaveCount(3);
});

test('31 · multi-gráfico (2 paneles) con sincronización de símbolo', async ({ app }) => {
    const { page } = app;
    await page.evaluate(() => window.__ws.setLayout('2h'));
    await expect.poll(() => page.evaluate(() => window.__ws.cells().length)).toBe(2);
    await expect
        .poll(() => page.evaluate(() => window.__ws.cells().every((c: any) => c.chart.renderer.dataWindowReadout()?.ohlc != null)), { timeout: 45_000 })
        .toBe(true);
    await page.evaluate(() => window.__ws.sync.set('symbol', true));
    await clickWatchRow(page, 'BINANCE:SOLUSDT');
    await expect.poll(() => page.evaluate(() => window.__ws.cells().map((c: any) => c.symbol))).toEqual(['BINANCE:SOLUSDT', 'BINANCE:SOLUSDT']);
    await page.screenshot({ path: 'tests/.output/31-multigrafico.png' });
});

test('32 · otros proveedores: Coinbase, Hyperliquid y HIP-3', async ({ app }) => {
    const { page } = app;
    for (const sym of ['COINBASE:BTC-USD', 'HYPERLIQUID:HYPE', 'HYPERLIQUID:xyz:GOLD']) {
        await page.evaluate((s) => window.__ws.active.setSymbol(s), sym);
        await waitLoaded(page, sym.split(':').slice(1).join(':'));
    }
    expect(await page.evaluate(() => window.__ocTest.unavailable)).toEqual([]);
});

test('33 · tipos de gráfico (velas, Heikin Ashi, línea, barras, área)', async ({ app }) => {
    const { page } = app;
    for (const style of ['heikinashi', 'line', 'bars', 'area', 'baseline', 'candles']) {
        await page.evaluate((s) => window.__ws.active.setPriceStyle(s), style);
        await expect.poll(() => page.evaluate(() => window.__ws.active.priceStyle)).toBe(style);
    }
});

test('34 · tema claro / oscuro', async ({ app }) => {
    const { page } = app;
    // Brandbook: the logo is white on dark backgrounds and black on white ones.
    const logoColor = () => page.locator('[data-action-id="oc.brand"] svg').first().evaluate((el) => getComputedStyle(el).color);
    expect(await logoColor()).toBe('rgb(255, 255, 255)');
    await page.click('[data-action-id="oc.theme"]');
    expect(await page.evaluate(() => document.documentElement.dataset.ocTheme)).toBe('light');
    expect(await logoColor()).toBe('rgb(0, 0, 0)');
    await page.screenshot({ path: 'tests/.output/34-tema-claro.png' });
    await page.click('[data-action-id="oc.theme"]');
    expect(await page.evaluate(() => document.documentElement.dataset.ocTheme)).toBe('dark');
    expect(await logoColor()).toBe('rgb(255, 255, 255)');
});

test('35 · historial progresivo: al llegar a la vela más antigua se carga más', async ({ app }) => {
    const { page } = app;
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await indicatorByTitle(page, 'VERIF');
    const before = await closes(page);
    expect(before.length).toBe(3000);
    for (let i = 0; i < 40; i++) {
        await page.evaluate(() => window.__ws.chart.panBy(-1));
        await page.waitForTimeout(250);
    }
    await expect.poll(async () => (await closes(page)).length, { timeout: 60_000 }).toBeGreaterThan(5000);
    const after = await closes(page);
    expect(after[0]!.time).toBeLessThan(before[0]!.time);
    const byTime = new Map(after.map((p) => [p.time, p.value]));
    const changed = before.slice(0, -2).filter((p) => byTime.get(p.time) !== p.value).length;
    expect(changed, 'velas ya cargadas que cambiaron').toBe(0);
});

// ── 8. Más Pine: objetos de dibujo, arrays, funciones propias y switch ────────────────

test('36 · Pine: dibujos (label/line/box), arrays, funciones propias y switch v6', async ({ app }) => {
    const { page } = app;
    await addScriptApi(page, S.VERIF, 'oc-test-verif');
    await addScriptApi(page, S.PINE_DRAWINGS, 'oc-test-drawings');
    await addScriptApi(page, S.PINE_ARRAYS, 'oc-test-arrays');
    await addScriptApi(page, S.PINE_SWITCH, 'oc-test-switch');
    const objects = async () => {
        const d = (await indicators(page)).find((i) => i.title === 'Dibujos Pine');
        return d ? { labels: d.labels, lines: d.lines, boxes: d.boxes } : null;
    };
    // label.new on every pivot, capped by max_labels_count=50; line.new and box.new once, on the last bar.
    await expect.poll(objects, { timeout: 45_000 }).toEqual({ labels: 50, lines: 1, boxes: 1 });
    // Live ticks re-run the last bar: its line and box must be replaced, not piled up.
    const ticks = await page.evaluate(() => window.__ocTest.ticks);
    await expect.poll(() => page.evaluate(() => window.__ocTest.ticks), { timeout: 60_000 }).toBeGreaterThan(ticks + 2);
    await page.waitForTimeout(1500);
    expect(await objects()).toEqual({ labels: 50, lines: 1, boxes: 1 });

    const seriesCount = (i: IndicatorInfo) => Object.values(i.series).reduce((a, b) => a + b, 0);
    expect(seriesCount(await indicatorByTitle(page, 'Arrays y funciones'))).toBe(5);
    expect(seriesCount(await indicatorByTitle(page, 'Switch y tipos'))).toBe(2);

    // Values against the independent reference, matched by bar time; the forming bar is skipped.
    const c = await closes(page);
    const v = c.map((p) => p.value);
    const [refAvg, refSma10, refEma10, refRsi] = [sma(v, 20), sma(v, 10), ema(v, 10), rsi(v, 14)];
    const arrays = await scriptPlots(page, 'Arrays y funciones');
    const sw = await scriptPlots(page, 'Switch y tipos');
    for (const [k, p] of Object.entries(arrays)) expect(p.filter((x) => x.value !== null).length, `valores de «${k}»`).toBeGreaterThan(1000);
    const byTime = (arr: Array<{ time: number; value: number | null }>) => new Map(arr.map((p) => [p.time, p.value]));
    const [avg, dif, val, up] = [byTime(arrays['Media array']!), byTime(arrays['Dif']!), byTime(sw['Valor']!), byTime(sw['Sube']!)];
    const worst = { avg: 0, dif: 0, rsi: 0, subeErrors: 0, compared: 0 };
    for (let i = 200; i < c.length - 1; i++) {
        const t = c[i]!.time;
        const [a, d, r, u, rPrev] = [avg.get(t), dif.get(t), val.get(t), up.get(t), val.get(c[i - 1]!.time)];
        if (a == null || d == null || r == null || u == null || rPrev == null) continue;
        worst.compared += 1;
        worst.avg = Math.max(worst.avg, Math.abs(a - refAvg[i]!));
        worst.dif = Math.max(worst.dif, Math.abs(d - (refSma10[i]! - refEma10[i]!)));
        worst.rsi = Math.max(worst.rsi, Math.abs(r - refRsi[i]!));
        if (u !== (r > rPrev ? 1 : 0)) worst.subeErrors += 1;
    }
    console.log('Pine avanzado:', JSON.stringify(worst));
    expect(worst.compared, 'velas comparadas (ninguna vacía)').toBe(c.length - 201);
    expect(worst.avg).toBeLessThan(1e-6);
    expect(worst.dif).toBeLessThan(1e-6);
    expect(worst.rsi).toBeLessThan(1e-6);
    expect(worst.subeErrors).toBe(0);
});

// ── 9. Perpetuos de Binance ───────────────────────────────────────────────────────────

test('37 · perpetuos de Binance: velas en vivo por WebSocket y precios en la lista', async ({ app, request }) => {
    const { page } = app;
    await page.evaluate(() => {
        (window as any).__perp = [];
        window.__ws.chart.on('bar', (b: { close: number }) => (window as any).__perp.push(b.close));
    });
    await page.evaluate(() => window.__ws.active.setSymbol('BINANCE:BTCUSDT.P'));
    await waitLoaded(page, 'BTCUSDT.P');
    await page.evaluate(() => ((window as any).__perp = []));
    // Several live candles well before the 15 s after which a silent stream would fall back to polling.
    await expect.poll(() => page.evaluate(() => (window as any).__perp.length), { timeout: 10_000 }).toBeGreaterThan(2);
    const last = await page.evaluate(() => (window as any).__perp.at(-1) as number);
    const resp = await request.get('https://fapi.binance.com/fapi/v1/ticker/price?symbol=BTCUSDT');
    if (resp.ok()) {
        const ref = Number(((await resp.json()) as { price: string }).price);
        expect(Math.abs(last - ref) / ref, `cierre en vivo ${last} vs. API de futuros ${ref}`).toBeLessThan(0.005);
    }
    // Watchlist «Perpetuos»: the Binance perpetual shows a price and it moves.
    await openPanel(page, 'Lista de seguimiento');
    await page.selectOption('[data-testid="watch-list-select"]', 'perps');
    const row = page.locator('[data-testid="watch-row"][data-symbol="BINANCE:BTCUSDT.P"]');
    await expect(row).toContainText(/\d{2}\.\d{3},\d+/, { timeout: 20_000 });
    const first = await row.innerText();
    await expect.poll(() => row.innerText(), { timeout: 45_000 }).not.toBe(first);
});

// ── 10. Datos que la app no tiene y valores enormes ───────────────────────────────────

test('38 · datos que la app no tiene: aviso claro; valores enormes en escala compacta', async ({ app }) => {
    const { page } = app;
    await runFromEditor(page, S.PINE_MISSING_DATA, 'Datos ausentes');
    const text = await waitConsole(page, /pide datos que Gráficos no tiene/);
    for (const sym of ['ECONOMICS:USGDP', 'TVC:DXY']) expect(text).toContain(sym);
    expect(text, 'símbolo solo presente en un comentario').not.toContain('CNM2');
    expect(text, 'Binance sí tiene datos').not.toContain('BINANCE:ETHUSDT');
    expect(text).toContain('no es un problema de escala');
    // The missing series really are empty (nothing drawn off-screen), while the Binance one is full.
    const plots = await scriptPlots(page, 'Datos ausentes');
    for (const k of ['PBI EE. UU.', 'Índice dólar']) expect(plots[k]!.every((p) => p.value === null), `«${k}» vacía`).toBe(true);
    expect(plots['ETH']!.filter((p) => p.value !== null).length).toBeGreaterThan(1000);
    // Hundreds of trillions: compact on the fixed-width price axis, every digit in the legend.
    const big = plots['Valor enorme']!.filter((p) => p.value !== null).at(-1)!.value!;
    expect(big).toBeGreaterThan(1e12);
    const shown = await page.evaluate((v) => {
        const fmt = window.__ws.chart.i18n.format;
        return {
            axis: fmt.price(v, { decimals: 2, surface: 'priceAxis' }),
            legend: fmt.price(v, { decimals: 2, surface: 'legend' }),
            price: fmt.price(42720.12, { decimals: 2, surface: 'priceAxis' }),
        };
    }, big);
    expect(shown.axis).toMatch(/^\d{1,3}(,\d{1,2})?\s?B$/); // e.g. «123,5 B» (billones)
    expect(shown.legend).toMatch(/^\d{1,3}(\.\d{3}){4},\d{2}$/);
    expect(shown.price, 'los precios normales no cambian').toBe('42720,12');
});

// ── 11. Datos macro: M2 por economía y tipos de cambio ──────────────────────────────────

test('39 · datos macro: un M2 global con ECONOMICS:/FX_IDC: y fuentes oficiales', async ({ app, request }) => {
    const { page } = app;
    await runFromEditor(page, S.PINE_GLOBAL_M2, 'M2 global (prueba)');
    // Every symbol is served: no missing-data warning, and the approximate series are named.
    const text = await waitConsole(page, /Datos macro aproximados/);
    expect(text).not.toContain('pide datos que Gráficos no tiene');
    for (const code of ['FIM2', 'INM2', 'PHM2', 'MXM2']) expect(text).toContain(code);
    expect(text, 'solo en un comentario').not.toContain('KRM2');

    // The sum of 21 economies in dollars has a value on every bar, of the size TradingView shows.
    const plots = await scriptPlots(page, 'M2 global (prueba)');
    const total = plots['M2 global (USD)']!;
    expect(total.length).toBeGreaterThan(1000);
    expect(total.every((p) => p.value !== null), 'M2 global en todas las velas').toBe(true);
    const last = total.at(-1)!.value!;
    console.log('M2 global (USD):', last.toExponential(4));
    expect(last).toBeGreaterThan(9e13);
    expect(last).toBeLessThan(1.6e14);

    // Operations are computed from the same series the local server publishes, on the last bar.
    const api = await page.evaluate(async () => {
        const lastOf = async (path: string): Promise<number> => ((await (await fetch(path)).json()) as { points: number[][] }).points.at(-1)![1]!;
        return { eum2: await lastOf('/api/macro/m2/EUM2'), eur: await lastOf('/api/macro/fx/EUR'), usm2: await lastOf('/api/macro/m2/USM2') };
    });
    const eu = plots['Zona euro (USD)']!.at(-1)!.value!;
    expect(Math.abs(eu / (api.eum2 * api.eur) - 1)).toBeLessThan(1e-9);
    const parens = plots['EE. UU. + zona euro (billones)']!.at(-1)!.value!;
    expect(Math.abs(parens / ((api.usm2 + api.eum2 * api.eur) / 1e12) - 1)).toBeLessThan(1e-9);

    // The label on the last bar, as in TradingView's version of these scripts.
    expect((await indicatorByTitle(page, 'M2 global (prueba)')).labels).toBe(1);
    const label = await page.evaluate(async () => {
        const chart = window.__ws.chart;
        const id = chart.inspect().indicators.find((i: { title: string }) => i.title === 'M2 global (prueba)').id;
        const ctx = await chart.indicators().find((h: { id: string }) => h.id === id).context();
        return JSON.stringify(ctx.variables).match(/M2 global: [\d.]+ B/)?.[0] ?? null;
    });
    expect(label).toBe(`M2 global: ${Number((last / 1e12).toFixed(2))} B`);

    // An independent check of one series against its publisher: ECONOMICS:USM2 is the Federal
    // Reserve's M2 (FRED M2SL, in billions of dollars), last month published.
    const fred = await request.get('https://fred.stlouisfed.org/graph/fredgraph.csv?id=M2SL&cosd=2024-01-01');
    if (fred.ok()) {
        const rows = (await fred.text()).trim().split(/\r?\n/).slice(1);
        const ref = Number(rows.at(-1)!.split(',')[1]) * 1e9;
        expect(Math.abs(api.usm2 / ref - 1), `USM2 ${api.usm2} vs. FRED ${ref}`).toBeLessThan(1e-9);
    }
});
