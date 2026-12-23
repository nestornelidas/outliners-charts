# Gráficos

Plataforma de gráficos personal y gratuita, hecha para uso propio y para un video de YouTube.
Corre 100 % en tu computadora (sin cuentas, sin servidores propios, sin claves de API) y usa datos
públicos de mercado en tiempo real y datos macro oficiales.

Está construida sobre proyectos de código abierto: **[Vela](https://velacharts.dev)** (motor de
gráficos de LuxAlgo), **[PineTS](https://github.com/LuxAlgo/PineTS)** (ejecución de Pine Script en
JavaScript) y **Monaco** (el editor de VS Code). No es un producto de TradingView ni está afiliada a
TradingView.

![Gráficos](docs/img/pantalla-principal.png)

## Inicio rápido (Windows)

1. Instala **Node.js** en su versión LTS desde <https://nodejs.org> (mínimo 20.19 o 22.12; probado
   con Node 24.13.0).
2. Haz doble clic en **`INICIAR.bat`**.
   - La primera vez instala las dependencias (`npm install`, tarda un par de minutos).
   - Luego abre el navegador en **<http://localhost:5173>**.
3. Deja abierta la ventana negra mientras uses la aplicación. Para cerrarla: `Ctrl+C` o cierra la ventana.

Desde una terminal, lo mismo es:

```bash
npm install
npm run dev
# abre http://localhost:5173
```

> Todo se guarda en el navegador, asociado a la dirección. Entra siempre por
> **http://localhost:5173** (no por `127.0.0.1:5173`, que el navegador trata como otro sitio)
> y usa **Copia de seguridad** (icono de la barra superior) para llevar tu configuración a otro equipo.

## Qué incluye

- **Gráfico**: velas, Heikin Ashi, barras, línea, área, línea base y más; escala lineal, logarítmica
  y porcentual; zoom, desplazamiento por el historial, cruz, autoescala, OHLC, volumen, cuenta
  regresiva de la vela, comparar símbolos, captura de pantalla, pantalla completa y multi-gráfico
  con sincronización.
- **Temporalidades**: 1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 6h, 8h, 12h, 1D, 3D, 1S, 1M (la de 3 días
  se arma con velas diarias y coincide con las velas de 3 días de Binance).
- **Datos en vivo sin claves**: Binance (spot y perpetuos), Coinbase y Hyperliquid (incluye los
  mercados HIP-3 de oro, plata, petróleo, índices, EUR/USD y acciones). Indicador de conexión
  (En vivo / Retrasado / Sin conexión) y reconexión automática. Al llegar a la vela más antigua se
  carga más historial solo (hasta 20 000 velas), y el botón de rango «Todo» muestra todo el
  historial disponible.
- **Acciones, índices, futuros y forex de Yahoo Finance** (`YAHOO:SAN.MC`, `FX:EURGBP`…): el
  buscador principal, el de comparar y el de listas encuentran valores reales al teclear
  (UUUU, CASH.MC, por nombre de empresa…), no solo un catálogo fijo. Sin claves ni cookies
  de seguimiento.
- **Datos macro oficiales sin claves**: el M2 de 21 economías (`ECONOMICS:USM2`, `ECONOMICS:CNM2`…)
  y tipos de cambio diarios (`FX:EURUSD`, `FX_IDC:CADUSD`…), con operaciones como
  `ECONOMICS:EUM2*FX:EURUSD`. Los scripts de **M2 global** de TradingView (por ejemplo, el de
  MigueFinance) corren sin cambios. Los datos vienen de bancos centrales, el FMI y la OCDE, los
  descarga el servidor local y quedan guardados; detalle y aproximaciones en
  [docs/DATOS-MACRO.md](docs/DATOS-MACRO.md).
- **Herramientas de dibujo** de Vela: líneas, Fibonacci, patrones, mediciones, formas, texto,
  íconos, posiciones largas/cortas; imán, bloqueo, duplicar, deshacer/rehacer, ocultar, borrar todo.
- **Indicadores**: los 108 nativos de Vela con buscador por nombre, siglas (RSI, MACD, VWAP…) y
  categorías, favoritos, parámetros, colores, ocultar/eliminar y varias instancias.
- **Editor Pine** (Monaco, en español) con resaltado, autocompletado, buscar/reemplazar, consola de
  errores con línea, importar/exportar `.pine`, y la biblioteca **Mis indicadores** con ejemplos
  propios. Si un script pide datos que la app no tiene (`TVC:DXY`, `ECONOMICS:USGDP`…), lo avisa al
  ejecutar; los valores enormes se ven compactos en el eje («123,5 B»).
- **Dos modos de ejecución**: *Pine Script* (v5/v6 que PineTS soporta) y *PineTS (JavaScript)*,
  este último aislado y solo con tu permiso.
- **Adaptar con IA**: si un script no corre, copia al portapapeles un prompt completo (versión de
  PineTS, error real y código) para pegarlo en ChatGPT o Claude. La app no llama a ninguna IA.
- **Extras**: lista de seguimiento con precios en vivo, alertas de precio locales, Bar Replay,
  probador de estrategias (métricas del motor PineTS), tema oscuro/claro y copia de seguridad.
- **Identidad neutra**: nombre «Gráficos», icono de velas genérico, tema oscuro/claro.

¿Prefieres construir tu propia versión desde cero? Usa el prompt para Claude Code de
**[PROMPT-CLAUDE-CODE.md](PROMPT-CLAUDE-CODE.md)**.

Detalle completo: [docs/INFORME-FUNCIONALIDADES.md](docs/INFORME-FUNCIONALIDADES.md) ·
Compatibilidad Pine: [docs/COMPATIBILIDAD-PINE.md](docs/COMPATIBILIDAD-PINE.md) ·
Datos macro: [docs/DATOS-MACRO.md](docs/DATOS-MACRO.md) ·
Licencias: [docs/LICENCIAS.md](docs/LICENCIAS.md)

## Flujo sugerido para el video

1. Abrir con `INICIAR.bat` → arranca en **BTC/USDT 4h** con datos en vivo.
2. Cambiar de temporalidad (4h → 1h → 1D) y de activo desde la **Lista de seguimiento**.
3. **Indicadores** → buscar y agregar varios (RSI, MACD, Bollinger, EMA, VWAP…).
4. Dibujar una **línea de tendencia** (grupo *Líneas*) y un **Fibonacci**.
5. **Editor Pine** → *Abrir* → «Demo · Tendencia y señales» → *Ejecutar*.
6. Pegar un indicador público de TradingView → *Ejecutar*. Si falla, *Adaptar con IA* → pegar el
   prompt en ChatGPT o Claude → pegar la respuesta → *Ejecutar*.
7. *Guardar* en **Mis indicadores**.
8. Cerrar el navegador, volver a abrir <http://localhost:5173>: todo sigue ahí.

## Pruebas automáticas

```bash
npm run typecheck   # TypeScript estricto
npm run test:e2e    # Playwright con tu Google Chrome instalado (datos reales de mercado)
```

Son 39 pruebas de punta a punta contra datos reales: carga y tiempo real (spot y perpetuos), las 15 temporalidades,
indicadores, dibujos, editor y ejecución de Pine v5/v6, inputs, `request.security`, errores,
datos que la app no tiene y valores enormes, M2 global con datos macro oficiales, biblioteca,
persistencia, copia de seguridad, modo JavaScript aislado, «Adaptar con IA», alertas, estrategias,
Bar Replay, lista de seguimiento, multi-gráfico, proveedores, temas e historial progresivo. SMA,
EMA y RSI se comparan con una implementación independiente, y el M2 de EE. UU. con FRED.

El informe queda en `tests/.report/index.html`. Sin Chrome instalado: `npx playwright install chromium`
y luego `set PW_CHANNEL=chromium` antes de `npm run test:e2e`.

## Cambios desde el fork original

Este repositorio es un fork de
[outlinersclub-cpu/outliners-charts](https://github.com/outlinersclub-cpu/outliners-charts),
creado el 20 de diciembre de 2026. Desde entonces se han fusionado estos cambios
(PR #1 a #25; el #10 no se fusionó y quedó superado por el #11):

> **Regla de mantenimiento:** cada actualización que se fusione debe añadir aquí
> su novedad, en esta misma sección, antes de darse por publicada.
>
> **Nombre de este fichero:** «README» puede no ser el más apropiado para el
> registro de novedades. Alternativas propuestas, pendientes de decisión de
> Alexandre: `NOVEDADES.md` (recomendado: claro y en español, como la app),
> `CHANGELOG.md` (el estándar habitual en GitHub) o `HISTORIAL.md`. Hasta que
> se decida, las novedades viven en esta sección del README.

### Indicadores Domènec
- **Túnel Domènec completo, Multiavisos y Control Total** en categoría propia, con
  despliegue en Vercel y función serverless para datos macro (PR #1).
- Control Total pinta las velas (`plotcandle` con `force_overlay`) en vez de teñir
  solo la columna o quedar tapado por las velas principales (PR #2 y #9).
- Control Total definitivo: **port fiel** de la implementación del proyecto anterior
  de Alexandre, sin cambiar lógica ni colores — Williams %R periodo 40 y ADX
  periodo 7 (PR #11), con reseteo de los inputs guardados al migrar de versión
  para que un ADX antiguo no pise el original (PR #12). Las versiones intermedias
  reconstruidas (PR #7 y #8) quedaron sustituidas por este port.
- Migración automática de los scripts Domènec guardados en el navegador a la
  versión incluida en la app (PR #8).

### Búsqueda y apariencia
- **Buscador insensible a tildes**: «tunel» encuentra «Túnel Domènec» (PR #2).
- **Sin marca de agua** ni logo central sobre el gráfico (PR #2).
- **Fondo oscuro negro puro** y tema claro blanco; el tema se aplica a cada
  gráfico y migra los fondos guardados anteriores (PR #3, #4 y #5).
- **Velas clásicas** verde/rojo cuando Control Total no las pinta (PR #5).

### Datos: Yahoo Finance y forex
- **Fuente Yahoo Finance** para acciones, índices y materias primas
  (`YAHOO:SAN.MC`, `YAHOO:^IBEX`, `YAHOO:GC=F`…) vía proxy `/api/yahoo` con
  caché (PR #3), con cookie/crumb, reintentos y errores visibles en pantalla en
  vez de gráfico vacío (PR #4 y #5), y corrección del empaquetado de las
  funciones serverless en Vercel (PR #6).
- **Pares forex arbitrarios vía Yahoo** (`FX:EURGBP`, `FX:EURMXN`…), sustituyendo
  la fuente oficial diaria que agotaba el tiempo en Vercel (PR #14).
- **Velas diarias forex con cuerpo real**, agregadas desde el intradía de 60
  minutos de Yahoo, porque su vela diaria es tipo fixing (apertura ≈ cierre)
  (PR #15).

### Dibujos y listas de seguimiento
- **Dibujos por símbolo**: líneas, Fibonacci y cotas son de cada valor y no se
  comparten entre valores; reaparecen al volver al símbolo y tras recargar
  (PR #13). Los indicadores sí pueden mantenerse para todos.
- **Barra de herramientas favoritas**: las herramientas de dibujo marcadas con
  la estrella (p. ej. la línea horizontal) aparecen en una pastilla flotante
  junto a la barra de dibujo — en móvil, horizontal sobre la barra inferior —,
  visible solo si hay alguna favorita. Un clic arma la herramienta en el
  gráfico activo y otro la desarma; se actualiza al momento al marcar o
  desmarcar la estrella y persiste tras recargar (PR #23).
- **Shift+clic mide también sobre un dibujo**: empezar la medición con
  Shift+clic justo sobre una línea horizontal (o cualquier dibujo) ya no lo
  selecciona ni lo mueve; la regla arranca en ese punto, igual que con el
  icono de medir. En zona libre y arrastrando sin Shift, todo sigue como
  antes (PR #24).
- **Estilo por defecto automático por temporalidad**: cada herramienta
  recuerda el último estilo usado en cada temporalidad — p. ej. la línea
  horizontal puede nacer con un color y grosor en 1M, otro en 1W, otro en 1D
  y otro en 4H — sin panel de configuración: basta estilar una en esa
  temporalidad y las siguientes salen así. Una temporalidad sin estilo propio
  usa el defecto global de siempre, estilar en una no contamina a las demás,
  no se reestila lo ya pintado y persiste tras recargar; en multigráfico
  manda la temporalidad de la celda activa (PR #25).
- **Buscador de listas en todas las fuentes** — Binance, Coinbase, Hyperliquid,
  Yahoo, FX y macro —, no solo en las de cripto, con cotización de las filas
  Yahoo/FX (PR #17).
- **Subgrupos desplegables dentro de cada lista**, con nombre libre (sectores,
  mercados, monedas…): crear, renombrar y borrar grupo, ampliar/compactar y
  mover tickers entre grupos; borrar un grupo no borra símbolos y las listas
  anteriores se migran sin perder nada (PR #20).

### Comparativa en «Acerca de»
- Tabla **Gráficos vs TradingView gratis** en el diálogo «Acerca de» (se abre
  desde el logo «Gráficos» de la esquina superior izquierda), con valores
  centrados, ganador en negrita y notas al pie con la fecha de la comparativa
  (PR #18), situada al final del diálogo (PR #19).

- **Buscador con valores reales de Yahoo al teclear**: el buscador principal,
  el de comparar y el de listas buscan en Yahoo Finance además del catálogo
  fijo, así aparecen valores como UUUU (EE. UU.) o CASH.MC (Madrid) y también
  por nombre de empresa; si Yahoo no responde, queda el catálogo. Un código
  mal escrito (p. ej. «EURMEX» por EUR/MXN) no devuelve nada: el buscador no
  corrige lo tecleado (PR #22).

### Registro de novedades
- Esta sección «Cambios desde el fork original» en el README, con la regla de
  actualizarla en cada actualización y las alternativas de nombre propuestas
  (`NOVEDADES.md`, `CHANGELOG.md`, `HISTORIAL.md`) (PR #21).

## Licencia y atribución

Proyecto original: [outlinersclub-cpu/outliners-charts](https://github.com/outlinersclub-cpu/outliners-charts).
Este fork se distribuye bajo la misma licencia **GNU AGPL-3.0** del proyecto
original; el texto completo está en [LICENSE](LICENSE) y el detalle de
atribuciones en [docs/LICENCIAS.md](docs/LICENCIAS.md). Si modificas la app y la
ofreces online a otros, la AGPL obliga a publicar el código fuente modificado.

## Aviso

Herramienta personal y educativa. Las señales de los indicadores de ejemplo son ejemplos de
programación, no recomendaciones de inversión. Los precios HIP-3 de Hyperliquid son precios de esos
mercados perpetuos, no cotizaciones oficiales del activo subyacente. Pine Script® es una marca de
TradingView, Inc.; este proyecto no está afiliado a TradingView.
