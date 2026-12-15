# Adaptive Solver Engine — Fase 3.2.2

## Alcance

Implementación de TSP Nearest Neighbor + 2-opt con integración en `JSSolver`, partiendo de `adaptive-solver-engine-fase3-2-1.zip`.

## Decisiones técnicas

- Nearest Neighbor empieza en `startNode` y desempata por el menor índice de nodo.
- 2-opt aplica **primera mejora**, inspecciona pares `(i,j)` de índices crecientes, y reinicia la búsqueda tras cada mejora estricta.
- Tanto para TSP simétrico como para asimétrico, **recalcula el costo completo** de cada recorrido candidato, sin emplear la fórmula simétrica incorrectamente sobre matrices dirigidas.
- `iterations` cuenta evaluaciones efectivas de candidatos 2-opt.
- Un recorrido completo devuelto por la heurística se informa como `feasible`, nunca como `optimal`.
- El consumo de `maxIterations` o `maxMs` se informa como `timeout`. Si ya existe un tour completo, se conserva junto a su costo y se verifica en `JSSolver`; se excluye del éxito y aprendizaje de la telemetría.
- La interrupción por tiempo es cooperativa; no evita que un cálculo síncrono bloquee brevemente el hilo.
- Sin presupuesto temporal antes de construir tour se devuelve `timeout` sin solución. Los casos triviales de 1 o 2 nodos retornan `feasible` al no requerir búsqueda local.
- Protección contra desbordamiento numérico: `TspNumericalError` con código `NUMERICAL_INSTABILITY`, convertido por `JSSolver` a `error`.
- Límites internos predeterminados en la heurística: `maxIterations=100000`, `maxMs=5000`, `maxNodes=1000`, sobreescribibles mediante opciones válidas.

## Archivos incorporados o modificados

- **Nuevo:** `src/core/algorithms/tsp-2opt.js`.
- **Actualizado:** `src/core/js-solver.js` para integrar `tsp-2opt` y verificar cada solución con `verifyTspTour()`.
- **Nuevo:** `test/tsp-2opt-solver.test.js` (12 pruebas nuevas).
- **Actualizado:** `test/tsp-verifier.test.js` para sustituir la expectativa histórica `unsupported` por `feasible` en peticiones TSP válidas.

## Comprobación en Node.js v22.16.0

```text
node --test
# tests 164
# pass 164
# fail 0
# cancelled 0
```

- 152 pruebas de la fase anterior preservadas, 12 pruebas nuevas.
- 250 instancias pseudoaleatorias reproducibles, con matrices simétricas y asimétricas de 1 a 7 nodos.
- Cada recorrido se valida con `verifyTspTour`; su costo nunca supera al de su recorrido inicial Nearest Neighbor en los casos probados ni es inferior al óptimo del oráculo exhaustivo.
- Ejemplo de mejora 2-opt: costo NN **104** a costo mejorado **97**.
- Casos probados de empate, `n=1`, `n=2`, `maxIterations=0/1`, `maxMs=0`, desbordamiento, telemetría y llamadas legacy.

## Integridad

Los siguientes archivos conservaron su SHA-256 respecto a Fase 3.2.1:

- `src/core/algorithms/hungarian.js`
- `src/core/algorithms/dijkstra.js`
- `src/core/solver-contract.js`
- `src/core/algorithms/verify-tsp-tour.js`
- `src/core/execution-telemetry.js`
- `src/core/ai-predictive-switcher.js`
- `scripts/benchmark-hungarian.js`
- `benchmarks/hungarian-results.json`

## Limitaciones

TSP es una heurística de primera mejora sin garantía de optimalidad global; las comparaciones con el oráculo solo cuantifican la calidad en instancias pequeñas. La búsqueda 2-opt usa recálculo completo por candidato, adecuado para corrección y simplicidad, pendiente de optimización/benchmark específicos de TSP. Los límites de tiempo son cooperativos en el hilo principal.
