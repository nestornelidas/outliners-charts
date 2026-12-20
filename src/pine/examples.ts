// Original example scripts shipped with the app (written for Outliners Charts; not copied
// from any third-party script). Signals are illustrative technical examples only.
import type { ScriptLanguage } from './scripts';

export interface ExampleScript {
    key: string;
    name: string;
    description: string;
    category: string;
    language: ScriptLanguage;
    source: string;
    /** Shipped-example version; Domenec examples are force-synced into saved libraries/charts. */
    version?: number;
}

export const EXAMPLES: ExampleScript[] = [
    {
        key: 'demo',
        name: 'Outliners Demo · Tendencia y señales',
        description: 'Cinta de EMAs coloreada por tendencia, bandas ATR, señales de compra/venta de ejemplo y panel resumen.',
        category: 'Señales',
        language: 'pine',
        source: `//@version=5
indicator("Outliners Demo · Tendencia y señales", shorttitle="OC Demo", overlay=true)
// Ejemplo original de Outliners Charts. Las señales son ejemplos técnicos, no recomendaciones.
fastLen = input.int(21, "EMA rápida", minval=1, group="Medias")
slowLen = input.int(55, "EMA lenta", minval=1, group="Medias")
trendLen = input.int(200, "EMA de tendencia", minval=1, group="Medias")
atrLen = input.int(14, "Periodo ATR", minval=1, group="Bandas")
atrMult = input.float(2.0, "Multiplicador ATR", minval=0.1, step=0.1, group="Bandas")
showSignals = input.bool(true, "Mostrar señales de ejemplo", group="Señales")

fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)
trend = ta.ema(close, trendLen)
atr = ta.atr(atrLen)
upper = slow + atr * atrMult
lower = slow - atr * atrMult

bull = fast > slow and close > trend
bear = fast < slow and close < trend
ribbonColor = bull ? color.new(#22c55e, 70) : bear ? color.new(#ef4444, 70) : color.new(#a78bfa, 80)

pFast = plot(fast, "EMA rápida", color=#22d3ee, linewidth=2)
pSlow = plot(slow, "EMA lenta", color=#a78bfa, linewidth=2)
plot(trend, "EMA de tendencia", color=#f59e0b, linewidth=3)
fill(pFast, pSlow, color=ribbonColor, title="Cinta de tendencia")
pUp = plot(upper, "Banda superior", color=color.new(#22d3ee, 60))
pLo = plot(lower, "Banda inferior", color=color.new(#22d3ee, 60))
fill(pUp, pLo, color=color.new(#22d3ee, 94), title="Banda ATR")

crossUp = ta.crossover(fast, slow)
crossDn = ta.crossunder(fast, slow)
buy = showSignals and crossUp and close > trend
sell = showSignals and crossDn and close < trend
plotshape(buy, "Compra (ejemplo)", shape.labelup, location.belowbar, color=#22c55e, text="COMPRA", textcolor=color.white, size=size.small)
plotshape(sell, "Venta (ejemplo)", shape.labeldown, location.abovebar, color=#ef4444, text="VENTA", textcolor=color.white, size=size.small)
alertcondition(buy, "Compra (ejemplo)", "Señal técnica de ejemplo: cruce alcista a favor de la tendencia")
alertcondition(sell, "Venta (ejemplo)", "Señal técnica de ejemplo: cruce bajista a favor de la tendencia")

var table panel = table.new(position.top_right, 2, 3, bgcolor=color.new(#041111, 10), border_width=1, border_color=color.new(#25a091, 40))
if barstate.islast
    table.cell(panel, 0, 0, "Outliners Demo", text_color=#51dfc5)
    table.cell(panel, 1, 0, "ejemplo técnico", text_color=color.gray)
    table.cell(panel, 0, 1, "Tendencia", text_color=color.white)
    table.cell(panel, 1, 1, bull ? "Alcista" : bear ? "Bajista" : "Neutral", text_color=bull ? #22c55e : bear ? #ef4444 : #a78bfa)
    table.cell(panel, 0, 2, "ATR", text_color=color.white)
    table.cell(panel, 1, 2, str.tostring(atr, "#.##"), text_color=color.white)
`,
    },
    {
        key: 'ema-ribbon',
        name: 'EMA 20/50/200',
        description: 'Tres medias móviles exponenciales configurables sobre el precio.',
        category: 'Tendencia',
        language: 'pine',
        source: `//@version=5
indicator("EMA 20/50/200", overlay=true)
src = input.source(close, "Fuente")
len1 = input.int(20, "EMA rápida", minval=1)
len2 = input.int(50, "EMA media", minval=1)
len3 = input.int(200, "EMA lenta", minval=1)
plot(ta.ema(src, len1), "EMA 20", color=#22d3ee, linewidth=1)
plot(ta.ema(src, len2), "EMA 50", color=#a78bfa, linewidth=2)
plot(ta.ema(src, len3), "EMA 200", color=#f59e0b, linewidth=3)
`,
    },
    {
        key: 'ma-cross',
        name: 'Cruce de medias',
        description: 'Cruce de una media rápida y una lenta (EMA o SMA) con marcas y alertas.',
        category: 'Señales',
        language: 'pine',
        source: `//@version=5
indicator("Cruce de medias", overlay=true)
fastLen = input.int(9, "Media rápida", minval=1)
slowLen = input.int(21, "Media lenta", minval=1)
useEma = input.bool(true, "Usar EMA (si no, SMA)")
fast = useEma ? ta.ema(close, fastLen) : ta.sma(close, fastLen)
slow = useEma ? ta.ema(close, slowLen) : ta.sma(close, slowLen)
up = ta.crossover(fast, slow)
down = ta.crossunder(fast, slow)
plot(fast, "Rápida", color=#22c55e, linewidth=2)
plot(slow, "Lenta", color=#ef4444, linewidth=2)
plotshape(up, "Cruce alcista", shape.triangleup, location.belowbar, color=#22c55e, size=size.small)
plotshape(down, "Cruce bajista", shape.triangledown, location.abovebar, color=#ef4444, size=size.small)
alertcondition(up, "Cruce alcista", "La media rápida cruzó por encima de la lenta")
alertcondition(down, "Cruce bajista", "La media rápida cruzó por debajo de la lenta")
`,
    },
    {
        key: 'rsi',
        name: 'RSI personalizado',
        description: 'RSI con zonas de sobrecompra/sobreventa coloreadas.',
        category: 'Momentum',
        language: 'pine',
        source: `//@version=5
indicator("RSI personalizado", overlay=false)
len = input.int(14, "Longitud", minval=1)
src = input.source(close, "Fuente")
ob = input.int(70, "Sobrecompra")
os = input.int(30, "Sobreventa")
r = ta.rsi(src, len)
col = r > ob ? #ef4444 : r < os ? #22c55e : #a78bfa
plot(r, "RSI", color=col, linewidth=2)
hline(ob, "Sobrecompra", color=#ef4444, linestyle=hline.style_dashed)
hline(os, "Sobreventa", color=#22c55e, linestyle=hline.style_dashed)
hline(50, "Nivel medio", color=color.gray, linestyle=hline.style_dotted)
bgcolor(r > ob ? color.new(#ef4444, 88) : r < os ? color.new(#22c55e, 88) : na)
`,
    },
    {
        key: 'macd',
        name: 'MACD personalizado (v6)',
        description: 'MACD con histograma de cuatro colores. Escrito en Pine Script v6.',
        category: 'Momentum',
        language: 'pine',
        source: `//@version=6
indicator("MACD personalizado", overlay=false)
fastLen = input.int(12, "Rápida", minval=1)
slowLen = input.int(26, "Lenta", minval=1)
sigLen = input.int(9, "Señal", minval=1)
[macdLine, signalLine, hist] = ta.macd(close, fastLen, slowLen, sigLen)
histColor = hist >= 0 ? (hist > hist[1] ? #22c55e : #86efac) : (hist < hist[1] ? #ef4444 : #fca5a5)
plot(hist, "Histograma", color=histColor, style=plot.style_columns)
plot(macdLine, "MACD", color=#22d3ee, linewidth=2)
plot(signalLine, "Señal", color=#f59e0b, linewidth=2)
hline(0, "Cero", color=color.gray)
`,
    },
    {
        key: 'bb',
        name: 'Bandas de Bollinger',
        description: 'Bandas de Bollinger con relleno.',
        category: 'Volatilidad',
        language: 'pine',
        source: `//@version=5
indicator("Bandas de Bollinger", shorttitle="BB", overlay=true)
len = input.int(20, "Longitud", minval=1)
mult = input.float(2.0, "Desviaciones", minval=0.1, step=0.1)
src = input.source(close, "Fuente")
[mid, upper, lower] = ta.bb(src, len, mult)
p1 = plot(upper, "Superior", color=#22d3ee)
p2 = plot(lower, "Inferior", color=#22d3ee)
plot(mid, "Media", color=#f59e0b)
fill(p1, p2, color=color.new(#22d3ee, 90), title="Fondo")
`,
    },
    {
        key: 'breakout',
        name: 'Señales de ruptura',
        description: 'Ruptura del máximo/mínimo de las últimas N velas, con marcas y alertas.',
        category: 'Señales',
        language: 'pine',
        source: `//@version=5
indicator("Señales de ruptura", overlay=true)
len = input.int(20, "Velas del rango", minval=2)
hiNow = ta.highest(high, len)
loNow = ta.lowest(low, len)
hi = hiNow[1]
lo = loNow[1]
breakUp = ta.crossover(close, hi)
breakDn = ta.crossunder(close, lo)
plot(hi, "Máximo del rango", color=color.new(#22c55e, 30), style=plot.style_stepline)
plot(lo, "Mínimo del rango", color=color.new(#ef4444, 30), style=plot.style_stepline)
plotshape(breakUp, "Ruptura alcista", shape.labelup, location.belowbar, color=#22c55e, text="Ruptura", textcolor=color.white, size=size.small)
plotshape(breakDn, "Ruptura bajista", shape.labeldown, location.abovebar, color=#ef4444, text="Ruptura", textcolor=color.white, size=size.small)
alertcondition(breakUp, "Ruptura alcista", "El cierre superó el máximo del rango")
alertcondition(breakDn, "Ruptura bajista", "El cierre perforó el mínimo del rango")
`,
    },
    {
        key: 'trend',
        name: 'Indicador de tendencia',
        description: 'Tendencia por SuperTrend con color de velas y marcas de cambio.',
        category: 'Tendencia',
        language: 'pine',
        source: `//@version=5
indicator("Indicador de tendencia", overlay=true)
atrLen = input.int(10, "Periodo ATR", minval=1)
factor = input.float(3.0, "Multiplicador", minval=0.1, step=0.1)
[st, dir] = ta.supertrend(factor, atrLen)
upTrend = dir < 0
plot(upTrend ? st : na, "Soporte", color=#22c55e, linewidth=2, style=plot.style_linebr)
plot(upTrend ? na : st, "Resistencia", color=#ef4444, linewidth=2, style=plot.style_linebr)
barcolor(upTrend ? #22c55e : #ef4444)
plotshape(upTrend and not upTrend[1], "Cambio a alcista", shape.circle, location.belowbar, color=#22c55e, size=size.tiny)
plotshape(not upTrend and upTrend[1], "Cambio a bajista", shape.circle, location.abovebar, color=#ef4444, size=size.tiny)
`,
    },
    {
        key: 'mtf',
        name: 'Multi-timeframe (request.security)',
        description: 'EMA y tendencia de una temporalidad superior sobre el gráfico actual.',
        category: 'Multi-timeframe',
        language: 'pine',
        source: `//@version=5
indicator("Multi-timeframe", overlay=true)
tf = input.timeframe("D", "Temporalidad superior")
len = input.int(20, "EMA", minval=1)
htfEma = request.security(syminfo.tickerid, tf, ta.ema(close, len))
htfClose = request.security(syminfo.tickerid, tf, close)
plot(htfEma, "EMA temporalidad superior", color=#f59e0b, linewidth=2, style=plot.style_stepline)
bgcolor(htfClose > htfEma ? color.new(#22c55e, 92) : color.new(#ef4444, 92))
`,
    },
    {
        key: 'strategy',
        name: 'Estrategia de ejemplo · Cruce EMA',
        description: 'Estrategia simple para el Probador de estrategias (comisión 0,1 %).',
        category: 'Estrategias',
        language: 'pine',
        source: `//@version=5
strategy("Estrategia de ejemplo · Cruce EMA", overlay=true, initial_capital=10000, default_qty_type=strategy.percent_of_equity, default_qty_value=10, commission_type=strategy.commission.percent, commission_value=0.1)
fastLen = input.int(12, "EMA rápida", minval=1)
slowLen = input.int(26, "EMA lenta", minval=1)
fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)
plot(fast, "EMA rápida", color=#22d3ee)
plot(slow, "EMA lenta", color=#f59e0b)
goLong = ta.crossover(fast, slow)
goFlat = ta.crossunder(fast, slow)
if goLong
    strategy.entry("Largo", strategy.long)
if goFlat
    strategy.close("Largo")
`,
    },
    {
        key: 'tunel-domenec',
        version: 2,
        name: 'Túnel Domènec',
        description: 'Genial Line, zona de corrección EMA8/Wilder8 y tres cintas EMA 123/188, 416/618 y 882/1223. Rescatado del proyecto anterior.',
        category: 'Domènec',
        language: 'pine',
        source: `//@version=6
indicator('TUNEL DOMENEC', shorttitle = 'TUNEL DOMENEC', overlay = true, max_bars_back = 3000)

//  Genial Line

// Parámetros
VelasBanda = 20
Desviacio = 3.14159265358979

var SmoothPrice = close
var SmoothRange = 0.0

// Cálculo de valores suavizados
if bar_index > 1
    SmoothPrice := (SmoothPrice[1] * (VelasBanda - 1) + close) / VelasBanda
    SmoothRange := (SmoothRange[1] * (VelasBanda - 1) + (high - low)) / VelasBanda

Alt1 = (SmoothPrice + SmoothRange * Desviacio)
Baix1 = (SmoothPrice - SmoothRange * Desviacio)
Mitjana = (Alt1 + Baix1) / 2

// Función para calcular DEMA
dema(src, length) =>
    ema1 = ta.ema(src, length)
    ema2 = ta.ema(ema1, length)
    2 * ema1 - ema2

Alt = dema(Alt1, VelasBanda)
Baix = dema(Baix1, VelasBanda)

// Cálculo de c9
c9 = (Mitjana + ta.sma(close, 34)) / 2
color_genial = c9 > c9[1] ? color.blue : color.red
genialplot = plot(c9 , color = color_genial, style = plot.style_cross, join = false, linewidth = 2, title = 'GENIAL LINE')

//  End Genial Line

//   Correction Zone
src = input.source(close, 'Fuente')

ema8 = ta.ema(src, input.int(8, title = 'EMA-8'))

// Wilder 8
f_wwma(l, p) =>
    wwma = 0.
    wwma := (nz(wwma[1]) * (l - 1) + p) / l
    wwma


wilder8 = f_wwma(8, close)
//  End Wilder 8


fill_color = ema8 > wilder8 ? color.new(color.green, 75) : color.new(color.red, 75)
plotema8 = plot(ema8, color = fill_color, linewidth = 2, title = 'EMA 8 ZONA CORRECCION')
plotwilder8 = plot(wilder8, color = color.rgb(133, 56, 5), linewidth = 2, style = plot.style_circles, title = 'Wilder 8 ZONA CORRECCION')


// Colorear fondo entre las emas
fill(plotema8, plotwilder8, color=fill_color, title='TUNEL DE CORRECCION', editable = true)

///////FIN ZONA DE CORRECCION

/////TUNEL DOMENEC

ema123 = input.int(123, title='EMA-123')
ema188 = input.int(188, title='EMA-188')

ema416 = input.int(416, title='EMA-416')
ema618 = input.int(618, title='EMA-618')

ema882 = input.int(882, title='EMA-882')
ema1223 = input.int(1223, title='EMA-1223')

pema123 = ta.ema(src, ema123)
pema188 = ta.ema(src, ema188)
pema416 = ta.ema(src, ema416)
pema618 = ta.ema(src, ema618)
pema882 = ta.ema(src, ema882)
pema1223 = ta.ema(src, ema1223)

cinta1 = plot(pema123, title='EMA-123 TUNEL 1', color=color.blue, linewidth=1, editable = true)
cinta1_1 = plot(pema188, title='EMA 188 TUNEL 1', color=color.blue, linewidth=1, editable = true)

cinta2 = plot(pema416, title='EMA-416 TUNEL 2', color=color.yellow, linewidth=1, editable = true)
cinta2_1 = plot(pema618, title='EMA 618 TUNEL 2', color=color.yellow, linewidth=1, editable = true)

cinta3 = plot(pema882, title='EMA-882 TUNEL 3', color=#FF1493, linewidth=1, editable = true)
cinta3_1 = plot(pema1223, title='EMA 1223 TUNEL 3', color=#FF1493, linewidth=1, editable = true)

fill(cinta1, cinta1_1, color=color.new(color.blue, transp=75), title='COLOR TUNEL 1', editable=true)
fill(cinta2, cinta2_1, color=color.new(color.yellow, transp=75), title='COLOR TUNEL 2', editable=true)
fill(cinta3, cinta3_1, color=color.new(#FF1493, transp=75), title='COLOR TUNEL 3', editable=true)

//////FIN TUNEL DOMENEC
`,
    },
    {
        key: 'multiavisos',
        version: 2,
        name: 'Multiavisos',
        description: 'Divergencias, máximos/mínimos, corrección, agotamiento y oscilador ALMA. Rescatado del proyecto anterior; dibujos adaptados a marcas.',
        category: 'Domènec',
        language: 'pine',
        source: `//@version=6
indicator(title="MULTIAVISOS", shorttitle="MULTIAVISOS+", overlay=true)

// Inputs
N = input.int(25, title="Periodos Divergencias", minval=1)
r = input.int(5, title="DEMA Period r", minval=1)
q = input.int(3, title="DEMA Period q", minval=1)
p = input.int(8, title="Highest/Lowest Period", minval=1)
Indicarmaxmin = input.bool(false, title="Indicar Max/Min")
IndicarCorreccion = input.bool(false, title="Indicar Correccion")
periode = input.int(30, title="Periodo Cond1", minval=1)
permitjdesv = input.int(120, title="Periodo Desviacion", minval=1)
ClaridaddeGrafico = input.int(2, title="Claridad del grafico")
Usecajastoploss = input.bool(false, title="Usar Cajas Stop Loss")
Sig = input.int(4, title="Sig ALMA", minval=1)
Offs = input.float(0.85, title="Offs ALMA")
fa = input.int(15, title="fa ALMA", minval=1)
Sl = input.int(25, title="Sl ALMA", minval=1)
Transparencia = input.int(70, title="Transparencia Cajas", minval=0, maxval=100)
AjusteSLatr = input.float(1.5, title="Ajuste SL ATR")
NumVelasEst = input.int(3, title="Num Velas Est", minval=1)
customclose = close //Defino el cierre personalizado como el cierre normal, esto lo puedes cambiar

// Calculations
maximo = ta.highest(high, p)
minimo = ta.lowest(low, p)

// El oscilador
oscilador = (close - minimo) / (maximo - minimo) * 100

// Implementación Manual de DEMA
dema(source, length) =>
    ema1 = ta.ema(source, length)
    ema2 = ta.ema(ema1, length)
    2 * ema1 - ema2

// Per trobar el %K y %D del demastic
Oscilador1 = dema(oscilador, q)
varoscil = dema(Oscilador1, r)

//Divergencias
if bar_index > 10 + 1 + N
    //Divergencias Baxistas
    if Oscilador1[1] > Oscilador1 and Oscilador1[1] > Oscilador1[2]
        extremum2 = Oscilador1[1]
        extremum1 = ta.highest(Oscilador1, N)
        preciomax2 = close[1]
        preciomax = ta.highest(close, N)
        if extremum2 < extremum1 and preciomax2 > preciomax[1]
            var float zz = na
            for i = 1 to N
                if close[i] == preciomax[1]
                    zz := i * 1.0  // Convert to float for line.new
                    break
            if not na(zz)
                plotshape(true, "Divergencia bajista", shape.triangledown, location.abovebar, color=color.rgb(180, 0, 0), size=size.small)

    //Divergencias Alcistas
    if Oscilador1[1] < Oscilador1 and Oscilador1[1] < Oscilador1[2]
        extremum22 = Oscilador1[1]
        extremum11 = ta.lowest(Oscilador1, N)
        preciomin2 = close[1]
        preciomin = ta.lowest(close, N)
        if extremum22 > extremum11 and preciomin2 < preciomin[1]
            var float zz2 = na
            for i2 = 1 to N
                if close[i2] == preciomin[1]
                    zz2 := i2 * 1.0  // Convert to float for line.new
                    break
            if not na(zz2)
                plotshape(true, "Divergencia alcista", shape.triangleup, location.belowbar, color=color.rgb(0, 150, 0), size=size.small)

//Marcador de maxims o minims de un cecle de al menys 80 veles
var int shifttext = ClaridaddeGrafico //Declarar shifttext fuera del if para que siempre esté definido
var int cond1 = 0  // Declarar cond1 aquí

if Indicarmaxmin
    if high >= ta.highest(high, 80)
        cond1 := 1
    else
        cond1 := 0
    if cond1 == 1
        plotshape(true, "Maximo 80", shape.labeldown, location.abovebar, color=color.rgb(0, 0, 200), text="Ma", textcolor=color.white, size=size.tiny)
    if low <= ta.lowest(low, 80)
        plotshape(true, "Minimo 80", shape.labelup, location.belowbar, color=color.rgb(250, 0, 0), text="Mi", textcolor=color.white, size=size.tiny)

ZC = ta.ema(close, 15)

if IndicarCorreccion
    if close > ZC
        if close[1] > close[2] and close[2] > close[3] and close < close[1]
            plotshape(true, "Correccion bajista", shape.triangledown, location.abovebar, color=color.rgb(250, 0, 0), size=size.small)

    if close < ZC
        if close[1] < close[2] and close[2] < close[3] and close > close[1]
            plotshape(true, "Correccion alcista", shape.triangleup, location.belowbar, color=color.rgb(0, 0, 150), size=size.small)

//Primera Condicio
Cond1 = (ta.highest(close, periode) - close) / ta.highest(close, periode)
av1 = ta.sma(Cond1, permitjdesv)
stdv1 = ta.stdev(Cond1, permitjdesv)
Cond1zon = av1 + stdv1

//Segona condicio
Cond2 = ta.sma(close, periode)
av2 = ta.sma(Cond2, permitjdesv)
stdv = ta.stdev(Cond2, permitjdesv)
Cond2zon = av2 - stdv

//Si entrem a zona de ultima baixada del cicle amb Esgotament Baixos extrem
//dibuixar sombras negres
if Cond1 > Cond1zon and Cond2 < Cond2zon
    plotshape(true, "Agotamiento bajista", shape.circle, location.belowbar, color=color.rgb(150, 0, 0), size=size.small)

//ALMA
//Paramatres
Price1 = close //Defino el precio de cierre a usar, esto lo puedes cambiar

//---Mitjana Movil Rapida
m = Offs * (fa - 1)
s = fa / Sig
float WtdSum = 0.0
float CumWt = 0.0
for k = 0 to fa - 1
    float Wtd = math.exp(-((k - m) * (k - m)) / (2 * s * s)) //Declare Wtd inside the loop
    WtdSum := WtdSum + Wtd * Price1[fa - 1 - k]
    CumWt := CumWt + Wtd
faMA = WtdSum / CumWt

//---Mitjana Movil Lenta
n = Offs * (Sl - 1)
t = Sl / Sig
float SWtdSum = 0.0
float SCumWt = 0.0
for k = 0 to Sl - 1
    float SWtd = math.exp(-((k - n) * (k - n)) / (2 * t * t)) //Declare SWtd inside the loop
    SWtdSum := SWtdSum + SWtd * Price1[Sl - 1 - k]
    SCumWt := SCumWt + SWtd //Corrected to use SWtd instead of Wtd
SlMA = SWtdSum / SCumWt

//Alma oscilador
ALMA = faMA - SlMA

if Usecajastoploss
    tra = Transparencia //Transparencia
    AtrValue = ta.atr(14) //Calcula el ATR aquí
    bgcolor(ALMA > 0 ? color.new(color.rgb(0, 0, 150), tra) : ALMA < 0 ? color.new(color.rgb(250, 0, 0), tra) : na, title="Zona stop loss")

plot(ALMA, title="ALMA Oscillator")
`,
    },
    {
        key: 'control-total',
        version: 5,
        name: 'Control Total',
        description: 'Colorea las velas con los 13 estados originales de Control Total (Williams %R 40 + ADX 7), tal como estaba implementado en el proyecto anterior.',
        category: 'Domènec',
        language: 'pine',
        source: `//@version=6
// Control Total — port fiel de calculateControlTotal del proyecto anterior
// (nestornelidas/tradingview-gratis, src/lib/indicators/index.ts):
// Williams %R periodo 40, ADX periodo 7, 13 estados con sus colores exactos.
// rmaRaw original: media corrida de las primeras period muestras y despues
// suavizado de Wilder (prev*(period-1)+v)/period; emite desde la muestra period.
// adxRaw original: TR/+DM/-DM con 0 en la primera vela, DI desde rma, DX y
// ADX = rma(DX con na->0) enmascarado hasta la vela 2*period-1.
indicator("Control Total", shorttitle="Control Total", overlay=true)
lenW = input.int(40, "Periodo Williams %R", minval=1, group="Control Total")
lenAdx = input.int(7, "Periodo ADX", minval=1, group="Control Total")
// Williams %R (wprRaw)
hh = ta.highest(high, lenW)
ll = ta.lowest(low, lenW)
w = na(hh) or na(ll) ? na : hh == ll ? -50.0 : (hh - close) / (hh - ll) * -100.0
// TR / +DM / -DM (adxRaw; primera vela = 0)
tr = bar_index == 0 ? 0.0 : math.max(high - low, math.max(math.abs(high - close[1]), math.abs(low - close[1])))
upMove = bar_index == 0 ? 0.0 : high - high[1]
downMove = bar_index == 0 ? 0.0 : low[1] - low
plusDM = upMove > downMove and upMove > 0 ? upMove : 0.0
minusDM = downMove > upMove and downMove > 0 ? downMove : 0.0
// rmaRaw x3 (TR, +DM, -DM)
var float prevTR = na
var int cntTR = 0
if not na(tr)
    if cntTR == 0
        prevTR := tr
        cntTR := 1
    else if cntTR < lenAdx
        prevTR := (prevTR * cntTR + tr) / (cntTR + 1)
        cntTR += 1
    else
        prevTR := (prevTR * (lenAdx - 1) + tr) / lenAdx
smoothTR = cntTR == lenAdx ? prevTR : na
var float prevP = na
var int cntP = 0
if not na(plusDM)
    if cntP == 0
        prevP := plusDM
        cntP := 1
    else if cntP < lenAdx
        prevP := (prevP * cntP + plusDM) / (cntP + 1)
        cntP += 1
    else
        prevP := (prevP * (lenAdx - 1) + plusDM) / lenAdx
smoothP = cntP == lenAdx ? prevP : na
var float prevM = na
var int cntM = 0
if not na(minusDM)
    if cntM == 0
        prevM := minusDM
        cntM := 1
    else if cntM < lenAdx
        prevM := (prevM * cntM + minusDM) / (cntM + 1)
        cntM += 1
    else
        prevM := (prevM * (lenAdx - 1) + minusDM) / lenAdx
smoothM = cntM == lenAdx ? prevM : na
plusDI = not na(smoothTR) and smoothTR != 0 ? smoothP / smoothTR * 100.0 : na
minusDI = not na(smoothTR) and smoothTR != 0 ? smoothM / smoothTR * 100.0 : na
dx = na(plusDI) or na(minusDI) ? na : plusDI + minusDI != 0 ? math.abs(plusDI - minusDI) / (plusDI + minusDI) * 100.0 : 0.0
// ADX = rmaRaw(DX con na->0), enmascarado i < 2*period-1
dxIn = na(dx) ? 0.0 : dx
var float prevAdx = na
var int cntAdx = 0
if cntAdx == 0
    prevAdx := dxIn
    cntAdx := 1
else if cntAdx < lenAdx
    prevAdx := (prevAdx * cntAdx + dxIn) / (cntAdx + 1)
    cntAdx += 1
else
    prevAdx := (prevAdx * (lenAdx - 1) + dxIn) / lenAdx
adx = cntAdx == lenAdx and bar_index >= lenAdx * 2 - 1 ? prevAdx : na
// 13 estados exactos de calculateControlTotal
forceUp = adx >= adx[1]
priceUp = w > w[1]
priceDown = w < w[1]
col = w < -50 and forceUp and priceUp ? #00ff00 : w > -50 and w < -27 and forceUp and priceUp ? #78b946 : w > -27 and forceUp and priceUp ? #466446 : w > -50 and not forceUp and priceDown ? #fafa00 : w < -50 and not forceUp and priceDown ? #fa8c00 : w > -50 and forceUp and priceDown ? #fa0000 : w < -50 and w > -72 and forceUp and priceDown ? #d23c82 : w < -72 and forceUp and priceDown ? #642832 : w < -50 and not forceUp and priceUp ? #00ffff : w > -50 and not forceUp and priceUp ? #1eb4e6 : w < -50 ? #ff00ff : w > -50 ? #000096 : #787878
valid = not na(w) and not na(adx) and not na(w[1]) and not na(adx[1])
// force_overlay=true imprescindible: sin el, Vela dibuja el indicador bajo
// las velas principales y estas tapan el plotcandle.
plotcandle(open, high, low, close, title="Control Total", color=valid ? col : na, wickcolor=valid ? col : na, bordercolor=valid ? col : na, force_overlay=true)
`,
    },
    {
        key: 'js-ema',
        name: 'EMA doble (PineTS JavaScript)',
        description: 'El mismo tipo de indicador escrito con la sintaxis JavaScript de PineTS. Requiere permiso explícito.',
        category: 'Tendencia',
        language: 'pinets-js',
        source: `// PineTS (JavaScript) · ejemplo original de Outliners Charts.
// Se ejecuta en el modo «PineTS (JavaScript)», dentro del entorno aislado.
($) => {
    const { close } = $.data;
    const { ta, plot, indicator } = $.pine;
    indicator('EMA doble (PineTS JS)', { overlay: true });
    const fast = ta.ema(close, 20);
    const slow = ta.ema(close, 50);
    plot(fast, 'EMA 20', { color: '#22d3ee', linewidth: 2 });
    plot(slow, 'EMA 50', { color: '#f59e0b', linewidth: 2 });
}
`,
    },
];

export const BLANK_PINE = `//@version=6
indicator("Mi indicador", overlay=true)
len = input.int(20, "Longitud", minval=1)
plot(ta.sma(close, len), "SMA", color=#7b61ff, linewidth=2)
`;

export const BLANK_JS = `// PineTS (JavaScript)
($) => {
    const { close } = $.data;
    const { ta, plot, indicator } = $.pine;
    indicator('Mi indicador JS', { overlay: true });
    plot(ta.sma(close, 20), 'SMA', { color: '#7b61ff', linewidth: 2 });
}
`;
