# Fase 4.2 — Benchmarks paralelos frente a JS secuencial

## Estado y alcance real

Se implementó `scripts/benchmark-worker-pool.js` junto a 15 pruebas nuevas en
`test/benchmark-worker-pool.test.js`. Se reutilizan las entradas/generadores de
Fase 3.3, `JSSolver.solve()` y el pool real de Fase 4.1.3, **sin modificar
ningún solver ni código de Workers**. La suite completa aprobó **245/245 pruebas**
con cero fallos en Node.js v22.16.0.

**IMPORTANTE — cobertura metodológica:** la matriz extensa de ocho escenarios,
lotes 1/20/100 y JS/1/2/4 Workers se ejecutó con **1 calentamiento y 3 muestras**
por configuración. Se ejecutaron **cuatro controles separados con 10 calentamientos
y 30 muestras** cada uno, además de un piloto y una muestra complementaria con
entradas variadas. Por lo tanto, **NO** afirmamos haber ejecutado toda la matriz
8×3×4 con 10/30; el script permite hacerlo por defecto cuando se disponga del
presupuesto de tiempo necesario.

- Plataforma: `linux/x64`; `v22.16.0`;
  CPU reportada `AMD EPYC 9V74 80-Core Processor`.
- `os.availableParallelism()`: **4**. Se utilizaron 1, 2 y 4 Workers; 8 no se ejecutó por capacidad.
- Semilla fija: **42**. El perfil principal repite la misma entrada dentro de un lote;
  también se midieron entradas variadas para 3 escenarios.
- Entrada y fingerprint SHA-256 idénticos en JS y Workers para cada configuración.
- Matriz principal: **96 configuraciones**,
  **288 lotes medidos**,
  **11,616 tareas medidas verificadas**, y
  **24 arranques en frío** medidos por separado.
- Controles 10/30: **26,520 tareas medidas verificadas**
  sobre **480 lotes**.
- Total de todas las series archivadas (matriz, controles, piloto y variadas):
  **43,212 tareas medidas verificadas**, más **33 tareas en frío**;
  los totales de estudios separados no deben confundirse con muestras independientes
  de una misma configuración.

## Controles de 30 muestras: latencia de lote p50, en ms

| Escenario | Tareas/lote | JS secuencial | 1 Worker | 2 Workers | 4 Workers | Speedup 4W/JS |
|---|---:|---:|---:|---:|---:|---:|
| `sparse-100` | 100 | 2,489 | 25,692 | 14,503 | 12,423 | **0,200×** |
| `symmetric-80` | 20 | 346,301 | 418,690 | 231,529 | 141,183 | **2,453×** |
| `assignment-100` | 100 | 276,081 | 313,463 | 167,953 | 92,553 | **2,983×** |
| `dense-1000` | 1 | 7,801 | 56,960 | 54,770 | 55,367 | **0,141×** |

Cada número procede de las 30 muestras crudas del JSON respectivo. El speedup
es el cociente `p50(JS) / p50(4 Workers)` y no una medida directa de paralelismo
perfecto; las distribuciones y p95 también figuran en los JSON.

**Lecturas:**

- Con 100 tareas `sparse-100`, JS secuencial es sustancialmente mejor: el
  paso de mensajes domina un cómputo de duración ínfima.
- Con 20 tareas `symmetric-80`, 4 Workers son más rápidos que JS (speedup ≈2,45×).
  Es cálculo relativamente intensivo con una matriz de tamaño contenido.
- Con 100 tareas `assignment-100`, se observó speedup ≈2,98× para 4 Workers.
- Para una única tarea `dense-1000`, 4 Workers son más lentos: mover un grafo de
  100.000 aristas tiene un costo relevante. No se midió la serialización aisladamente.

## Matriz exploratoria completa: 100 tareas, p50 por lote

| Escenario | JS (ms) | 4 Workers (ms) | Speedup |
|---|---:|---:|---:|
| `sparse-100` | 3,441 | 20,514 | 0,168× |
| `sparse-5000` | 271,472 | 594,366 | 0,457× |
| `dense-1000` | 569,365 | 2050,360 | 0,278× |
| `symmetric-20` | 20,318 | 11,964 | 1,698× |
| `symmetric-80` | 1649,496 | 605,015 | 2,726× |
| `asymmetric-40` | 26,744 | 19,843 | 1,348× |
| `assignment-25` | 9,783 | 12,202 | 0,802× |
| `assignment-100` | 284,192 | 119,659 | 2,375× |

*Esta tabla está basada solo en 3 muestras medidas por configuración; utilizar
los controles 10/30 para conclusiones más firmes.* Todas las 96 configuraciones,
incluidos lotes de 1 y 20 y pools de 1/2 Workers, están en
`benchmarks/worker-pool-results.json`.

## Metodología y significado de métricas

1. **Trabajo idéntico:** generación determinista fuera de cronómetro; huellas
   SHA-256 por solicitud y por lote; comparación exacta de `status`, objetivo y
   solución con referencia `JSSolver` determinista.
2. **Cronómetro:** `batchWallMs` engloba el tiempo completo de resolver un lote
   mediante `JSSolver.solve()` secuencial o `ParallelProcessingManager.submitSolverTask()`.
   Generación y verificación independiente adicional quedan fuera.
3. **Verificadores:** `verifyAssignment`, `verifyShortestPath` y `verifyTspTour`
   para todas las salidas; TSP solo `feasible` y nunca `optimal`. Los verificadores
   confirman consistencia y factibilidad; por sí solos no certifican óptimo global.
4. **Métricas crudas:** cada muestra incluye `batchWallMs`, `throughputTasksPerSec`,
   deltas de memoria y, para Workers, `workerId`, `workerGeneration`, `workerSlot`,
   `queueWaitMs`, `workerComputeMs`, `roundTripMs`, `endToEndMs` por tarea. Se guardan
   `min`, `mean`, `p50`, `p95`, `max`; `speedup` y eficiencia se derivan del lote.
5. **Arranque:** `startupWallMs` se mide desde creación del cliente hasta `ready`
   de todos los Workers. Se mide aparte el primer lote y el `coldTotalMs`.
   Un pool en caliente ya inició y reutiliza los Workers antes del cronómetro.
6. **Limitaciones:** `roundTripMs` agrupa comunicación, clonación/transferencia
   estructurada, planificación y coordinación; no es tiempo de serialización pura.
   `workerComputeMs` incluye la validación interna de `JSSolver`, no solo el núcleo
   matemático. `maxObservedConcurrency` cuenta despachos activos, no CPU real.
7. **Memoria:** `rss` es de todo el proceso; `heapUsed`, `external` y
   `arrayBuffers` provienen del hilo principal. Los deltas dependen del GC y
   **no equivalen a memoria exclusiva del algoritmo ni del Worker**.
8. **Variación:** los resultados son una ejecución local en un entorno compartido;
   no se compararon directamente los p50 históricos de Fase 3.3 con estas corridas.

## Archivos agregados

- `scripts/benchmark-worker-pool.js`: API importable sin efectos secundarios,
  configuración por CLI, generación de cargas, verificación, mediciones, JSON.
- `test/benchmark-worker-pool.test.js`: 15 pruebas para determinismo, integridad,
  métricas, equivalencia, timeouts estructurales, importación segura, concurrencia
  y cierre de recursos.
- `benchmarks/worker-pool-pilot-results.json`: piloto (1 warmup / 3 muestras).
- `benchmarks/worker-pool-results.json`: matriz completa exploratoria (1 / 3).
- `benchmarks/control-*.json`: cuatro controles metodológicos (10 / 30).
- `benchmarks/worker-pool-varied-results.json`: tres cargas variadas (1 / 3).
- `README.md`: instrucciones de ejecución y advertencias metodológicas.

## Reproducir

```bash
node --test
node scripts/benchmark-worker-pool.js --pilot
node scripts/benchmark-worker-pool.js --warmup=1 --runs=3 --workers=1,2,4
# Protocolo exhaustivo: ocho escenarios, 1/20/100 tareas, 10 warmups, 30 runs;
# omite 8 Workers si availableParallelism < 8.
node scripts/benchmark-worker-pool.js
```

## Integridad y estado de entrega

La integridad SHA-256 de los **16 archivos críticos** (algoritmos, `JSSolver`,
contrato, telemetría, IA, gestor/client/Worker, scripts de benchmarks históricos y
sus JSON) coincide con el ZIP de Fase 4.1.3. La entrega preserva API y resultados
históricos. La ejecución completa de 10/30 sobre las 96 configuraciones queda
**pendiente** y no debe presentarse como realizada. Antes de automatizar decisiones
adaptativas conviene completar esa matriz y repetirla en entornos diferentes.
