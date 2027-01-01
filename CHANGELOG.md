# Registro de cambios

Este repositorio es un fork de
[outlinersclub-cpu/outliners-charts](https://github.com/outlinersclub-cpu/outliners-charts),
creado el 20 de diciembre de 2026.

Desde entonces se han realizado estos cambios:

### 1 de enero de 2027
- Corrección de la **temporalidad mensual en Yahoo**: algunos símbolos
  pintaban velas semanales (o trimestrales) en vez de mensuales.

### 30 de diciembre de 2026
- Se agranda la **fecha y las etiquetas de los ejes** del gráfico para leerlas
  mejor al pasar por una vela.

### 26 de diciembre de 2026
- Se actualiza la información en **«Acerca de»**.
- Se añade el **changelog** visible desde «Acerca de».
- Se añade la posibilidad de **arrastrar la barra de favoritas** a otro sitio,
  recordando su posición; doble clic en el asa la devuelve a su sitio.
- Se añade la posibilidad de marcar como favoritas a **Medir** y **Borrador**,
  que antes no lo permitían.
- Se oculta la **sincronización de dibujos en todos los gráficos**.
- Se añade el indicador **Heatmap del libro de órdenes (Binance spot)** en
  vivo: bloques por vela y perfil de profundidad a la derecha. Sin histórico:
  se rellena desde que se activa.
- Se añade fuente de datos para **IBEX Medium Cap y Small Cap con histórico**
  (`INDC.MC`, `INDS.MC`): 5 años de diario oficial de BME, con semanal y
  mensual agregados; el intradía sigue viniendo de Yahoo.

### 25 de diciembre de 2026
- Corrección del funcionamiento del **Bar Replay**.

### 23 de diciembre de 2026
- Corrección del funcionamiento de la **barra de herramientas de dibujo
  favoritas**, junto a la barra de dibujo.
- Corrección del atajo de teclado para la herramienta **«Medir»**.
- Se añade funcionalidad: **estilo por defecto automático por temporalidad**;
  cada herramienta recuerda su último estilo en cada temporalidad.
- Se cambia el registro de novedades a `CHANGELOG.md`.

### 22 de diciembre de 2026
- **Buscador con valores reales de Yahoo** al teclear en el buscador principal,
  el de comparar y el de listas.
- **Subgrupos desplegables** en las listas de seguimiento y buscador de listas
  en todas las fuentes.
- Se añade tabla comparativa de **Gráficos vs TradingView gratis** al final de
  «Acerca de».

### 21 de diciembre de 2026
- Corrección: cada dibujo afecta únicamente a su gráfico y no se comparten
  entre valores.
- Se añade **forex vía Yahoo** y velas diarias con cuerpo real.
- Renombrado a **Gráficos**.

### 20 de diciembre de 2026
- Se añaden los indicadores **«Domènec»** (Túnel Domènec, Multiavisos y Control
  Total) y se corrige su funcionamiento.
- Se añade fuente **Yahoo Finance** para acciones, índices y materias primas.
- Corrección: buscador insensible a tildes.
- Se cambia el estilo visual.
