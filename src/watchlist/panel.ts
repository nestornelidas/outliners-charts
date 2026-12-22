// Watchlist side panel: lists, favorites, sorting, live price and 24 h change, click to chart.
import { registerSidePanel, type WidgetContext } from '@luxalgo/vela/plugin';
import { btn, confirmDialog, h, icon, promptDialog } from '../app/ui';
import { demand, normalizeSymbol, parseSymbol, quoteChanged, quotes, sourceChanged, sourceStates, type Quote } from '../market/feed';
import { searchRemoteSymbols } from '../market/yahoo-search';
import { YAHOO_SEARCH_PROVIDER } from '../app/symbol-search';
import * as store from '../watchlist/store';

const STALE_MS = 90_000;

export function formatPrice(p: number): string {
    const abs = Math.abs(p);
    const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8;
    return p.toLocaleString('es', { minimumFractionDigits: abs >= 1000 ? 2 : Math.min(2, digits), maximumFractionDigits: digits });
}

export function symbolParts(symbol: string): { name: string; venue: string } {
    const prefix = symbol.slice(0, symbol.indexOf(':')).toUpperCase();
    const ticker = symbol.slice(symbol.indexOf(':') + 1);
    const label = store.labelOf(symbol);
    switch (prefix) {
        case 'BINANCE':
            return ticker.toUpperCase().endsWith('.P')
                ? { name: ticker.replace(/\.P$/i, ''), venue: 'Binance Perp' }
                : { name: ticker, venue: 'Binance' };
        case 'COINBASE':
            return { name: ticker, venue: 'Coinbase' };
        case 'HYPERLIQUID': {
            const p = parseSymbol(symbol);
            return p?.dex ? { name: label ?? ticker.split(':')[1] ?? ticker, venue: `Hyperliquid HIP-3 · ${ticker}` } : { name: ticker, venue: 'Hyperliquid Perp' };
        }
        case 'YAHOO':
            return { name: ticker, venue: 'Yahoo Finance' };
        case 'FX':
        case 'FX_IDC':
            return { name: ticker, venue: 'Divisas · Yahoo' };
        case 'ECONOMICS':
            return { name: ticker, venue: 'Macro · oficial' };
        default:
            return { name: ticker || symbol, venue: prefix };
    }
}

interface Suggestion {
    symbol: string;
    ticker: string;
    description: string;
    text: string;
}

/** Accent/case-insensitive haystack, like the main symbol search («tunel» finds «Túnel»). */
const fold = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

let index: Suggestion[] | null = null;
let indexKey = '';
/**
 * Every registered provider's catalog — the same sources as the main symbol
 * search (Binance, Coinbase, Hyperliquid, Yahoo stocks/indices/futures,
 * FX/FX_IDC forex, Economics macro), not just the original crypto ones.
 * Rebuilt when a provider's eager index lands, so a search typed before
 * registration finished still finds the late sources.
 */
function symbolIndex(ctx: WidgetContext): Suggestion[] {
    const providers = ctx.chart.data.providers();
    const key = providers.map((p) => `${p.name}:${ctx.chart.data.symbols(p.name).length}`).join('|');
    if (index && key === indexKey) return index;
    const out: Suggestion[] = [];
    const seen = new Set<string>();
    for (const provider of providers) {
        // The main picker's injected Yahoo results: merged here directly as
        // YAHOO:/FX: symbols, never as the internal provider's own prefix.
        if (provider.name === YAHOO_SEARCH_PROVIDER) continue;
        const prefix = provider.name.toUpperCase();
        for (const d of ctx.chart.data.symbols(provider.name)) {
            const symbol = `${prefix}:${d.ticker}`;
            if (seen.has(symbol)) continue;
            seen.add(symbol);
            const description = d.description ?? '';
            out.push({ symbol, ticker: d.ticker, description, text: fold(`${symbol} ${d.ticker} ${description} ${provider.displayName ?? prefix}`) });
        }
    }
    index = out;
    indexKey = key;
    return out;
}

export function registerWatchlistPanel(): void {
    // Keep the feed subscribed to every list from the start (alerts may also rely on it).
    const sync = (): void => demand('watchlist', store.allSymbols());
    store.watchChanged.on(sync);
    sync();

    registerSidePanel({
        id: 'oc.watchlist',
        title: 'Lista de seguimiento',
        icon: 'oc-watchlist',
        order: 10,
        width: 320,
        resizable: true,
        minWidth: 260,
        maxWidth: 560,
        mount(ctx, body, header) {
            body.classList.add('oc-panel', 'oc-watch');
            const listSel = h('select.oc-select.oc-panel-head-select', { 'aria-label': 'Lista', 'data-testid': 'watch-list-select' });
            listSel.addEventListener('change', () => store.setActive(listSel.value));
            header.slot.append(listSel);

            const addInput = h('input.oc-input', { type: 'search', placeholder: 'Agregar símbolo (BTC, SAN.MC, EURGBP, oro…)', 'aria-label': 'Agregar símbolo', 'data-testid': 'watch-add' });
            const suggest = h('div.oc-suggest', { role: 'listbox' });
            const sortSel = h('select.oc-select', { 'aria-label': 'Ordenar' });
            for (const [v, t] of [['manual', 'Orden manual'], ['name', 'Nombre'], ['change', '% cambio'], ['price', 'Precio']] as const) sortSel.append(h('option', { value: v, text: t }));
            sortSel.addEventListener('change', () => store.setSort(sortSel.value as store.SortMode));

            const tools = h(
                'div.oc-panel-tools',
                {},
                h('div.oc-row.oc-suggest-wrap', {}, addInput, suggest),
                h(
                    'div.oc-row',
                    {},
                    sortSel,
                    btn('Nueva lista', { icon: 'oc-plus', onClick: async () => {
                        const name = await promptDialog(ctx.host, 'Nueva lista', 'Nombre de la lista', 'Mi lista');
                        if (name) store.createList(name);
                    } }),
                    btn('Renombrar lista', { icon: 'oc-edit', onClick: async () => {
                        const name = await promptDialog(ctx.host, 'Renombrar lista', 'Nombre', store.activeList().name);
                        if (name) store.renameList(store.activeList().id, name);
                    } }),
                    btn('Eliminar lista', { icon: 'oc-trash', onClick: async () => {
                        if (store.lists().length <= 1) return ctx.toast('Debe quedar al menos una lista', 'info');
                        if (await confirmDialog(ctx.host, 'Eliminar lista', `¿Eliminar la lista «${store.activeList().name}»?`, 'Eliminar', true)) store.deleteList(store.activeList().id);
                    } }),
                    btn('Nuevo grupo', { icon: 'oc-plus', onClick: async () => {
                        const name = await promptDialog(ctx.host, 'Nuevo grupo', 'Nombre del grupo (sector, mercado, moneda…)', 'USA');
                        if (name) store.createGroup(name);
                    } }),
                ),
            );
            const head = h('div.oc-watch-head', {}, h('span', { text: 'Símbolo' }), h('span', { text: 'Último' }), h('span', { text: '24 h' }));
            const rows = h('div.oc-list.oc-watch-rows', { 'data-testid': 'watch-rows' });
            const foot = h('div.oc-watch-foot');
            body.append(tools, head, rows, foot);

            const rowEls = new Map<string, { price: HTMLElement; chg: HTMLElement; dot: HTMLElement }>();

            const pickSuggestion = (symbol: string): void => {
                if (store.addSymbol(symbol)) ctx.toast(`Agregado ${symbol}`, 'success');
                addInput.value = '';
                remote = [];
                remoteQuery = '';
                suggest.replaceChildren();
            };
            // Remote Yahoo results for the current query (UUUU, CASH.MC… beyond
            // the catalogs), merged under the same ranking. Catalog results
            // paint instantly; remote ones join when they land, and any failure
            // simply leaves the catalog standing.
            let remote: Suggestion[] = [];
            let remoteQuery = '';
            let remoteTimer = 0;
            let remoteSequence = 0;
            const paintSuggestions = (): void => {
                const q = fold(addInput.value.trim());
                suggest.replaceChildren();
                if (q.length < 2) return;
                const rank = (s: Suggestion): number => {
                    const ticker = fold(s.ticker);
                    if (ticker === q || fold(s.symbol) === q) return 0;
                    if (ticker.startsWith(q)) return 1;
                    if (fold(s.symbol).startsWith(q)) return 2;
                    return 3;
                };
                const catalog = symbolIndex(ctx).filter((s) => s.text.includes(q));
                const known = new Set(catalog.map((s) => s.symbol));
                const extra = remoteQuery === addInput.value.trim() ? remote.filter((s) => !known.has(s.symbol)) : [];
                const found = [...catalog, ...extra]
                    .sort((a, b) => rank(a) - rank(b) || a.ticker.length - b.ticker.length || a.symbol.localeCompare(b.symbol))
                    .slice(0, 30);
                for (const s of found) {
                    const parts = symbolParts(s.symbol);
                    const item = h(
                        'button.oc-suggest-item',
                        { type: 'button', role: 'option', 'data-symbol': s.symbol },
                        h('b', { text: parts.name }),
                        h('span.oc-muted', { text: s.description ? `${parts.venue} · ${s.description}` : parts.venue }),
                    );
                    item.onclick = () => pickSuggestion(s.symbol);
                    suggest.append(item);
                }
            };
            let readyHooked = false;
            addInput.addEventListener('input', () => {
                paintSuggestions();
                const typed = addInput.value.trim();
                const mine = ++remoteSequence;
                window.clearTimeout(remoteTimer);
                if (typed.length >= 2) {
                    remoteTimer = window.setTimeout(() => {
                        void searchRemoteSymbols(typed).then((results) => {
                            if (mine !== remoteSequence || addInput.value.trim() !== typed) return;
                            remote = results.map((r) => ({
                                symbol: r.symbol,
                                ticker: r.ticker,
                                description: r.description,
                                text: fold(`${r.symbol} ${r.ticker} ${r.description}`),
                            }));
                            remoteQuery = typed;
                            paintSuggestions();
                        });
                    }, 350);
                }
                // Provider catalogs load eagerly but asynchronously: refresh an
                // already-typed search once every source has landed. (Not in
                // mount: there is no active cell yet then.)
                if (!readyHooked) {
                    readyHooked = true;
                    void ctx.chart.data.ready().then(() => {
                        index = null;
                        paintSuggestions();
                    });
                }
            });
            addInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    const first = suggest.querySelector<HTMLButtonElement>('.oc-suggest-item');
                    if (first) first.click();
                    else if (/^[A-Za-z][A-Za-z0-9_]*:.+/.test(addInput.value.trim())) pickSuggestion(normalizeSymbol(addInput.value));
                } else if (e.key === 'Escape') suggest.replaceChildren();
            });

            const paintQuote = (sym: string, q: Quote | undefined): void => {
                const el = rowEls.get(sym);
                if (!el) return;
                if (!q) {
                    el.price.textContent = '—';
                    el.chg.textContent = '';
                    el.dot.className = 'oc-dot';
                    el.dot.title = 'Sin datos todavía';
                    return;
                }
                const prev = Number(el.price.dataset.v);
                el.price.textContent = formatPrice(q.price);
                el.price.dataset.v = String(q.price);
                if (Number.isFinite(prev) && prev !== q.price) {
                    el.price.classList.remove('tick-up', 'tick-down');
                    void el.price.offsetWidth;
                    el.price.classList.add(q.price > prev ? 'tick-up' : 'tick-down');
                }
                el.chg.textContent = q.changePct === null ? '' : `${q.changePct >= 0 ? '+' : ''}${q.changePct.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
                el.chg.className = 'oc-chg ' + (q.changePct === null ? '' : q.changePct >= 0 ? 'up' : 'down');
                const stale = Date.now() - q.time > STALE_MS;
                el.dot.className = 'oc-dot ' + (stale ? 'stale' : 'live');
                el.dot.title = stale ? 'Dato retrasado (sin actualización reciente)' : 'En vivo';
            };

            const paint = (): void => {
                listSel.replaceChildren(...store.lists().map((l) => h('option', { value: l.id, text: `${l.name} (${l.symbols.length})`, selected: l.id === store.activeList().id })));
                sortSel.value = store.sortMode();
                const favs = store.favorites();
                const list = store.activeList();
                const symbols = [...list.symbols];
                const mode = store.sortMode();
                if (mode !== 'manual') {
                    symbols.sort((a, b) => {
                        if (mode === 'name') return symbolParts(a).name.localeCompare(symbolParts(b).name);
                        const qa = quotes.get(a);
                        const qb = quotes.get(b);
                        if (mode === 'change') return (qb?.changePct ?? -Infinity) - (qa?.changePct ?? -Infinity);
                        return (qb?.price ?? -Infinity) - (qa?.price ?? -Infinity);
                    });
                }
                rowEls.clear();
                rows.replaceChildren();
                const current = normalizeSymbol(ctx.symbol);
                const groups = store.groupsOf(list);
                if (!symbols.length && !groups.length) rows.append(h('div.oc-empty', { text: 'Lista vacía. Agrega símbolos con el buscador.' }));
                const sorted = (syms: string[]): string[] => {
                    const out = syms.filter((sym) => symbols.includes(sym));
                    if (mode === 'manual') return out.sort((a, b) => list.symbols.indexOf(a) - list.symbols.indexOf(b));
                    return out; // already globally sorted above
                };
                const paintRow = (sym: string): void => {
                    const parts = symbolParts(sym);
                    const price = h('span.oc-price', { text: '—' });
                    const chg = h('span.oc-chg');
                    const dot = h('span.oc-dot');
                    const fav = favs.has(sym);
                    const star = btn(fav ? 'Quitar de favoritos' : 'Favorito', { icon: fav ? 'oc-star-fill' : 'oc-star', cls: 'oc-star' + (fav ? ' on' : '') });
                    star.onclick = (e) => {
                        e.stopPropagation();
                        store.toggleFavorite(sym);
                    };
                    const groupSel = h('select.oc-select.oc-group-sel', { 'aria-label': 'Grupo', title: 'Mover a grupo', 'data-testid': 'watch-group-select' },
                        h('option', { value: '', text: 'Sin grupo' }),
                        ...groups.map((g) => h('option', { value: g.id, text: g.name })));
                    groupSel.value = store.groupOfSymbol(list, sym)?.id ?? '';
                    groupSel.onclick = (e) => e.stopPropagation();
                    groupSel.onchange = (e) => {
                        e.stopPropagation();
                        store.moveSymbolToGroup(sym, groupSel.value || null);
                    };
                    const actions = h(
                        'span.oc-row-actions',
                        {},
                        groups.length ? groupSel : null,
                        mode === 'manual' ? btn('Subir', { text: '↑', onClick: (e) => (e.stopPropagation(), store.moveSymbol(sym, -1)) }) : null,
                        mode === 'manual' ? btn('Bajar', { text: '↓', onClick: (e) => (e.stopPropagation(), store.moveSymbol(sym, 1)) }) : null,
                        btn('Quitar de la lista', { icon: 'oc-trash', onClick: (e) => (e.stopPropagation(), store.removeSymbol(sym)) }),
                    );
                    const row = h(
                        'div.oc-watch-row',
                        { role: 'button', tabindex: 0, 'data-testid': 'watch-row', 'data-symbol': sym, title: `Abrir ${sym} en el gráfico` },
                        h('span.oc-watch-sym', {}, star, dot, h('span.oc-watch-name', {}, h('b', { text: parts.name }), h('small', { text: parts.venue }))),
                        price,
                        chg,
                        actions,
                    );
                    if (normalizeSymbol(sym) === current) row.classList.add('active');
                    row.onclick = () => ctx.setSymbol(sym);
                    row.onkeydown = (e) => {
                        if (e.key === 'Enter') ctx.setSymbol(sym);
                    };
                    rows.append(row);
                    rowEls.set(sym, { price, chg, dot });
                    paintQuote(sym, quotes.get(sym));
                };
                const paintSection = (title: string, syms: string[], group?: store.WatchGroup): void => {
                    if (group) {
                        const head = h('div.oc-watch-group', { 'data-testid': 'watch-group', 'data-group': group.name },
                            btn(group.collapsed ? 'Ampliar grupo' : 'Compactar grupo', { text: group.collapsed ? '▸' : '▾', cls: 'oc-group-toggle', onClick: () => store.toggleGroup(group.id) }),
                            h('span.oc-watch-group-name', { text: group.name }),
                            h('span.oc-muted', { text: String(syms.length) }),
                            h('span.oc-row-actions.show', {},
                                btn('Renombrar grupo', { icon: 'oc-edit', onClick: async () => {
                                    const name = await promptDialog(ctx.host, 'Renombrar grupo', 'Nombre', group.name);
                                    if (name) store.renameGroup(group.id, name);
                                } }),
                                btn('Eliminar grupo', { icon: 'oc-trash', onClick: async () => {
                                    if (await confirmDialog(ctx.host, 'Eliminar grupo', `¿Eliminar el grupo «${group.name}»? Sus símbolos quedan en la lista, sin grupo.`, 'Eliminar', true)) store.deleteGroup(group.id);
                                } }),
                            ),
                        );
                        head.querySelector('.oc-watch-group-name')?.addEventListener('click', () => store.toggleGroup(group.id));
                        rows.append(head);
                        if (group.collapsed) return;
                    } else if (groups.length && syms.length) {
                        rows.append(h('div.oc-watch-group', { 'data-testid': 'watch-group', 'data-group': '' }, h('span.oc-watch-group-name', { text: title }), h('span.oc-muted', { text: String(syms.length) })));
                    }
                    if (!syms.length && group) rows.append(h('div.oc-empty', { text: 'Grupo vacío. Mueve símbolos con el selector de grupo de cada fila.' }));
                    for (const sym of sorted(syms)) paintRow(sym);
                };
                for (const g of groups) paintSection(g.name, g.symbols, g);
                paintSection('Sin grupo', store.ungrouped(list));
                paintFoot();
            };

            const paintFoot = (): void => {
                const st = sourceStates();
                const label: Record<string, string> = { live: 'en vivo', connecting: 'conectando', error: 'reconectando', idle: 'inactivo' };
                foot.replaceChildren(
                    h(
                        'div.oc-sources',
                        {},
                        ...(['binance', 'binance-futures', 'coinbase', 'hyperliquid', 'yahoo'] as const).map((id) =>
                            h(`span.oc-src.${st[id]}`, { title: `${id}: ${label[st[id]]}` }, h('span.oc-dot'), h('span', { text: { binance: 'Binance', 'binance-futures': 'Binance Perp', coinbase: 'Coinbase', hyperliquid: 'Hyperliquid', yahoo: 'Yahoo/FX' }[id] })),
                        ),
                    ),
                );
                if (store.activeList().symbols.some((s) => s.startsWith('HYPERLIQUID:xyz:'))) {
                    foot.append(h('div.oc-note', {}, icon('oc-alert'), h('span', { text: 'HIP-3: contratos perpetuos de Hyperliquid que siguen al activo; no son la cotización oficial del índice, acción o materia prima.' })));
                }
            };

            const offQuote = quoteChanged.on((q) => paintQuote(q.symbol, q));
            const offWatch = store.watchChanged.on(paint);
            const offSrc = sourceChanged.on(paintFoot);
            const staleTimer = window.setInterval(() => {
                for (const sym of rowEls.keys()) paintQuote(sym, quotes.get(sym));
            }, 15_000);
            let offMarket: (() => void) | null = null;
            paint();
            return {
                onChart(chart) {
                    offMarket?.();
                    offMarket = chart.on('market:changed', () => paint());
                    paint();
                },
                onOpen: paint,
                destroy() {
                    offQuote();
                    offWatch();
                    offSrc();
                    offMarket?.();
                    window.clearInterval(staleTimer);
                    window.clearTimeout(remoteTimer);
                },
            };
        },
    });
}
