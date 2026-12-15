# Fase 3.3 — Benchmarks de rutas: mediciones reales

## Entorno y metodología

- Ejecutados en **v22.16.0**, **linux/x64**, CPU: AMD EPYC 9V74 80-Core Processor. Fecha: 2026-11-23T02:54:36.765Z (Dijkstra) y 2026-11-23T02:54:37.662Z (TSP).
- Semilla fija **42 (Mulberry32)**, **10 warmups** descartados y **30 ejecuciones medidas por escenario**.
- Solo la llamada al algoritmo se cronometra; generación de datos, verificación y escritura quedan fuera del intervalo.
- El generador proporciona un camino base alcanzable en los escenarios normales de Dijkstra. Los escenarios secundarios registran por separado variantes estructurales y destino desconectado.
- La misma entrada se mantiene durante las 30 corridas de cada escenario. Esto asegura reproducibilidad de entrada, **no** tiempos idénticos por JIT, GC y sistema operativo.
- Memoria registrada como heapUsed, arrayBuffers y external del **proceso Node completo**, antes y después del lote. Los deltas no son asignaciones exactas del algoritmo.

## 1. Rendimiento Dijkstra

Cargas principales y sus percentiles:

| Escenario | Nodos | Aristas | Estado | Iter. | p50 (ms) | p95 (ms) |
|---|---:|---:|---|---:|---:|---:|
| sparse-100 | 100 | 400 | `optimal` | 15 | 0.053 | 0.215 |
| sparse-500 | 500 | 2,000 | `optimal` | 169 | 0.494 | 0.767 |
| sparse-1000 | 1,000 | 5,000 | `optimal` | 364 | 0.325 | 0.581 |
| sparse-5000 | 5,000 | 25,000 | `optimal` | 3,236 | 2.530 | 10.838 |
| dense-1000 | 1,000 | 100,000 | `optimal` | 560 | 5.654 | 7.084 |

Escenarios secundarios, medidos por separado:

| Escenario | Nodos | Aristas | Estado | Iter. | p50 (ms) | p95 (ms) |
|---|---:|---:|---|---:|---:|---:|
| undirected-100 | 100 | 400 | `optimal` | 19 | 0.061 | 0.087 |
| parallel-100 | 100 | 400 | `optimal` | 41 | 0.106 | 0.140 |
| zero-weight-100 | 100 | 400 | `optimal` | 30 | 0.093 | 0.125 |
| unreachable-100 | 100 | 400 | `unreachable` | 99 | 0.158 | 0.239 |
| oracle-small-12 | 12 | 30 | `optimal` | 5 | 0.014 | 0.019 |

La latencia no depende únicamente de número de nodos/aristas: Dijkstra puede detenerse al confirmar el destino. Por ejemplo, `sparse-500` confirmó 169 vértices mientras que `sparse-1000` confirmó 364, y ambas instancias tienen distinta estructura y diferente distribución generada.

## 2. Rendimiento, estabilidad y calidad TSP

| Escenario | Costo NN | Costo final | Mejora | Eval. 2-opt | p50 (ms) | p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|
| symmetric-8 | 2,163 | 2,093 | 3.24% | 34 | 0.068 | 0.106 |
| symmetric-20 | 3,564 | 2,340 | 34.34% | 735 | 0.509 | 0.875 |
| symmetric-40 | 4,806 | 3,021 | 37.14% | 3,693 | 1.522 | 1.902 |
| symmetric-80 | 6,120 | 3,266 | 46.63% | 27,363 | 16.001 | 18.472 |
| asymmetric-20 | 2,781 | 2,781 | 0.00% | 171 | 0.064 | 0.151 |
| asymmetric-40 | 4,065 | 4,065 | 0.00% | 741 | 0.283 | 0.381 |

- La matriz **simétrica de 80 nodos** mejoró el costo NN en **46.63%** y requirió **27,363** evaluaciones 2-opt. Es una ejecución heurística `feasible`, no prueba de optimalidad.
- Los casos asimétricos de esta semilla registraron **0% de mejora**; para esas entradas NN ya era un óptimo local respecto a la vecindad de inversiones considerada. No significa que se haya certificado el óptimo global.
- El caso simétrico de 8 nodos sí se contrastó contra el oráculo TSP exacto: óptimo 1748, costo heurístico 2093, brecha **19.74%**.
- Las brechas p95–p50 deben interpretarse con las 30 muestras originales, sin asumir que se deben exclusivamente a GC o JIT.

## 3. Grafos y matrices: comparabilidad

- Dijkstra incluye **5 escenarios principales** (150 muestras) y **5 secundarios** (150 muestras), incluido `unreachable` legítimo.
- TSP incluye **4 simétricos y 2 asimétricos**, 180 muestras. Los algoritmos resuelven problemas diferentes y sus latencias **no deben** compararse como rendimiento relativo del motor.
- Futuras comparaciones JS/Workers/WASM deberán usar los **mismos grafos y matrices**, mismo presupuesto y verificar los resultados.

## 4. Memoria

- Los JSON incluyen `heapBeforeBytes`, `heapAfterBytes`, `deltaBytes`, `arrayBuffersBeforeBytes`, `arrayBuffersAfterBytes`, `arrayBuffersDeltaBytes`, `externalBeforeBytes`, `externalAfterBytes`, `externalDeltaBytes` para cada escenario.
- Por ejemplo, `sparse-5000` tuvo `deltaBytes` = 8,959,640 bytes. Esto es variación del heap del proceso, no memoria atribuible con exactitud a Dijkstra.
- Deltas negativos son posibles por garbage collection, y los buffers tipados pueden reflejarse fuera del heap tradicional.

## 5. Corrección, regresión e integridad

- **Dijkstra:** 300/300 ejecuciones verificadas. Los nueve escenarios alcanzables devolvieron `optimal` con camino/costo validados; el desconectado devolvió `unreachable` y objetivo nulo. En el escenario pequeño el costo se cotejó con Bellman-Ford.
- **TSP:** 180/180 recorridos `feasible` verificados, con objetivo y visitas recalculadas independientemente. Se comprobó que el costo no supera a NN y se usó oráculo exacto solo en 8 nodos.
- **Suite completa:** 186/186 pruebas correctas, 0 fallos (164 previas + 22 nuevas).
- **Integridad:** todos los 8 archivos protegidos —algoritmos, `JSSolver`, telemetría, IA y benchmark histórico Húngaro— conservaron su SHA-256 respecto al ZIP de Fase 3.2.2. No se modificaron archivos existentes del proyecto.

## Archivos agregados

- `scripts/benchmark-dijkstra.js` y `scripts/benchmark-tsp.js`
- `test/benchmark-dijkstra.test.js` y `test/benchmark-tsp.test.js`
- `benchmarks/dijkstra-results.json` y `benchmarks/tsp-results.json`
- Este informe `FASE-3.3-RESULTADOS.md`

### Reproducir

```bash
node scripts/benchmark-dijkstra.js
node scripts/benchmark-tsp.js
node --test
```

Los resultados de latencia y los deltas de memoria pueden variar si se repite la medición. Los JSON proporcionan las muestras individuales para recalcular estadísticos sin repetir la corrida.
