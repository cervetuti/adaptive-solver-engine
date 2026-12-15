# Adaptive Solver Engine — Fase 3.1.2 (Dijkstra)

## Resultado

**Implementado y probado.** Se ejecutó `node --test` en Node.js v22.16.0:

- Pruebas: **129**
- Correctas: **129**
- Fallidas: **0**
- Nuevas: **15**
- Pruebas existentes preservadas: **114** (una expectativa transitoria de Fase 3.1.1 pasó de `unsupported` a `optimal`).

## Archivos modificados o nuevos

- **Nuevo** `src/core/algorithms/dijkstra.js`: heap binario de mínimos; desempate determinista por distancia, nodo y orden de inserción; rutas verificables mediante `path` y `edgeIds`; límites `maxIterations`, `maxMs`, `maxNodes` y `maxEdges`; error numérico `NUMERICAL_INSTABILITY`.
- **Actualizado** `src/core/js-solver.js`: despacho de `routing` + `algorithm: 'dijkstra'`; usa el verificador independiente antes de devolver `optimal`; distingue `unreachable`, `timeout`, `invalid`, `error`; conserva la interfaz asíncrona y routing legado `unsupported`.
- **Nuevo** `test/dijkstra-solver.test.js`: 15 casos de exactitud, estructuras, límites, errores, integración y 250 grafos aleatorios reproducibles contrastados con Bellman-Ford.
- **Actualizado** `test/shortest-path-verifier.test.js`: se sustituyó una expectativa temporal de `unsupported` por la respuesta `optimal` con costo 7, ruta y metadatos verificados.

## Ejemplo verificado

Para el grafo de referencia de cinco nodos:

- Estado: `optimal`
- Costo mínimo: **7**
- `solution.path`: `[0, 2, 1, 3, 4]`
- `solution.edgeIds`: `[1, 2, 3, 5]`

El costo fue contrastado con `verifyShortestPath()` y `bellmanFordOracle()`.

## Garantías y limitaciones

- Dirigido/no dirigido, pesos cero, aristas paralelas, origen = destino, desconexión y ciclos de costo cero.
- La cola no actualiza predecesores en empates, lo que evita ciclos espurios y produce resultados deterministas.
- `iterations` cuenta los vértices extraídos y confirmados (no las extracciones obsoletas del heap).
- Los límites de tiempo son **cooperativos** y no cancelan de forma preventiva un cálculo síncrono en el hilo principal.
- La comparación con Bellman-Ford avala la corrección en las pruebas; no constituye una verificación formal de todas las entradas posibles.
- `JSSolver` solo marca `optimal` tras verificar la estructura y el costo del resultado. El procedimiento exacto de Dijkstra justifica la optimalidad bajo la restricción de pesos no negativos.
- El módulo de TSP / 2-opt sigue pendiente de la Fase 3.2.

## Archivos comprobados sin modificaciones

SHA-256 y comparación byte a byte contra el ZIP de Fase 3.1.1:

- `src/core/algorithms/hungarian.js`
- `src/core/execution-telemetry.js`
- `src/core/ai-predictive-switcher.js`
- `scripts/benchmark-hungarian.js`
- `benchmarks/hungarian-results.json`
- `src/core/solver-contract.js`
- `src/core/algorithms/verify-shortest-path.js`
- `test/helpers/bellman-ford-oracle.js`

## Reproducción

```bash
node --test
node --test test/dijkstra-solver.test.js
```
