# Registro de cambios

Este repositorio es un fork de
[outlinersclub-cpu/outliners-charts](https://github.com/outlinersclub-cpu/outliners-charts),
creado el 20 de diciembre de 2026. Desde entonces se han fusionado estos cambios
(PR #1 a #30; el #10 no se fusionó y quedó superado por el #11):

> **Regla de mantenimiento:** cada actualización que se fusione debe añadir su
> novedad a este fichero (`CHANGELOG.md`) antes de darse por publicada.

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
- **IBEX Medium Cap y Small Cap con histórico** (`YAHOO:INDC.MC`,
  `YAHOO:INDS.MC`): Yahoo solo servía una vela diaria/semanal/mensual de
  estos índices, así que el proxy trae ahora 5 años de diario oficial de BME
  (el servicio público de su web, sin clave), agrega semanal y mensual desde
  ese diario y mezcla la última sesión de Yahoo para que el día en curso se
  actualice; el intradía sigue viniendo de Yahoo (PR #29 y #30).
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

### Bar Replay
- **Tira de Bar Replay corregida**: el estado se actualiza al cambiar de
  temporalidad o de celda activa en multigráfico; llegar a la última vela con
  «Paso» conserva el aviso de fin; una fecha futura o en la última vela explica
  que no hay velas posteriores; una fecha anterior al historial avisa de que se
  ajusta al inicio disponible y desde cuándo hay datos; y Esc —o volver a pulsar
  «Elegir vela»— cancela la elección de vela (PR #27).
- **El replay conserva su punto al cambiar de temporalidad**: subir a una
  temporalidad mayor sigue mostrando solo la última vela gruesa ya cerrada
  —sin datos futuros—, pero al volver a la temporalidad de origen o a una
  menor se restaura el punto exacto alcanzado, en vez de retroceder un poco
  en cada ida y vuelta. Avanzar con Paso o Reproducir en la temporalidad
  mayor mueve el punto con normalidad, y en multigráfico manda el reloj
  compartido de siempre (PR #28).

### Registro de novedades
- Esta sección «Cambios desde el fork original» en el README, con la regla de
  actualizarla en cada actualización y las alternativas de nombre propuestas
  (`NOVEDADES.md`, `CHANGELOG.md`, `HISTORIAL.md`) (PR #21).
- Registro de novedades movido del README a `CHANGELOG.md` (nombre decidido
  por Alexandre); el README enlaza a este fichero y ya no duplica el
  contenido (PR #26).
