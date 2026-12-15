# Fase 4.1.3 — Pool concurrente real de Workers Node.js

**Estado:** implementado, verificado y empaquetado el 23 de noviembre de 2026.

## Resumen ejecutivo

La Fase 4.1.3 transforma el cliente real de `worker_threads` de un solo Worker en un **pool persistente** con cola prioritaria compartida, capacidad independiente del procesamiento legado, control de timeout y recuperación acotada ante fallos. Se mantienen intactos los algoritmos Húngaro, Dijkstra y TSP, así como `JSSolver`, el contrato matemático, la telemetría y los benchmarks anteriores. No se implementa WebAssembly en esta fase.

## Cambios

| Archivo | Cambio |
|---|---|
| `src/core/node-solver-worker-client.js` | Pool de Workers persistentes con slots/generaciones, cola central, correlación por ID, tiempos, fallos aislados, backoff y cierre limpio |
| `src/core/parallel-processing-manager.js` | Opciones `solverMaxWorkers` (por defecto 1), `solverAllowOversubscription` (por defecto false), propagación de `maxQueueMs` y estado ampliado; API legado intacta |
| `test/node-worker-pool.test.js` | 17 pruebas nuevas de concurrencia, verificación matemática, prioridad, límites, aislamiento y ciclo de vida |
| `README.md` | Uso del nuevo pool y descripción del protocolo/tiempos |
| `FASE-4.1.3-RESULTADOS.md` | Informe de resultados |

## API y contrato

```js
const manager = new ParallelProcessingManager({
  maxWorkers: 4,           // Ruta heredada (sin cambios)
  solverMaxWorkers: 2,     // Pool de solvers (default 1)
  taskTimeout: 30000
});
try {
  const response = await manager.submitSolverTask(request, {
    priority: 'high', timeoutMs: 5000, maxQueueMs: 1000
  });
  // response.ok identifica transporte/protocolo, response.result.status el dominio.
} finally {
  await manager.terminate();
}
```

El límite efectivo de Workers se calcula como `min(solverMaxWorkers, os.availableParallelism())`, con mínimo de uno. Solo mediante configuración explícita `solverAllowOversubscription: true` se permite superar esa cota. `submitTask()` y `processBatch()` continúan utilizando el sistema heredado, sin mezclar sus contadores.

`maxQueueMs` mide la espera antes del despacho; `timeoutMs` empieza con `postMessage()`; `request.options.maxMs` / `maxIterations` siguen siendo presupuestos cooperativos internos de los algoritmos. El sobre v1 conserva `id`, `kind`, `ok`, `result`, `workerMetrics`, `transportMetrics`. Nuevos campos de transporte: `workerId`, `workerGeneration` y `workerSlot`. No se confunden `engine: 'worker'`, `computeEngine: 'js'` y backend `node-worker-thread` con WASM.

El estado `getQueueStatus().solverWorker` preserva `ready`, `busy`, `queued`, `startupMs`, `backend`, y amplía a `configuredWorkers`, `effectiveWorkers`, `readyWorkers`, `busyWorkers`, `startingWorkers`, `exhaustedWorkers`, `active`, `maxObservedConcurrency`, `workerIds`, `totalSpawned` y `closed`.

## Invariantes implementados

1. Cada slot admite una sola tarea activa; la cola de prioridad es única para todo el pool y conserva FIFO a igualdad de prioridad.
2. Toda tarea tiene un `id` único. Antes de resolver o rechazar se retira del mapa `pending` y se limpian temporizadores; no puede liquidarse dos veces.
3. Los eventos de una generación anterior son ignorados tras caída o reemplazo. Solo los Workers que notificaron `ready` reciben tareas.
4. Timeout de transporte, error o salida inesperada afectan únicamente a la tarea y el Worker comprometidos. Entradas `invalid` y errores de clonación no reinician hilos sanos.
5. Los reinicios tienen espera exponencial acotada y **tres reemplazos como máximo por ventana de 10 segundos por slot**. Al agotar toda la capacidad, las tareas pendientes se rechazan explícitamente con `WORKER_RESTART_LIMIT`.
6. `close()` es idempotente; cancela el conjunto de pendientes, limpia timers y espera la terminación de los Workers. `ParallelProcessingManager.terminate()` también cierra el pool nuevo.
7. Se conserva la comprobación dentro del Worker vía `verifyAssignment()`, `verifyShortestPath()` y `verifyTspTour()`. Los resultados `timeout`, `invalid`, `error` o `unreachable` no se convierten en éxito por transporte `ok: true`.

## Verificación

- **Node.js:** v22.16.0.
- **Suite completa:** **230/230 pruebas aprobadas**, **0 fallos**, frente a 213/213 en Fase 4.1.2 (**17 nuevas**).
- **Pruebas nuevas:** múltiples Workers y dominios, identificación de hilos, reutilización en lotes, prioridad FIFO, `maxQueueMs`, `timeoutMs` externo, caída de Worker en reposo y durante tarea, conservación de tareas sanas, rechazo `invalid` sin reinicio, payload no clonable, presupuesto interno separado, cierre idempotente, límite de reinicios sin reset en `ready`, APIs legadas, estado del gestor, validación de configuración y un lote de 100 solicitudes simultáneas con verificación individual.
- **Integridad:** la comparación byte a byte con el ZIP 4.1.2 identifica únicamente tres archivos existentes modificados: el cliente del Worker, el gestor y `README.md`. Los 14 archivos protegidos listados a continuación fueron comparados por SHA-256 y coinciden.

Protegidos: `hungarian.js`, `dijkstra.js`, `tsp-2opt.js`, `js-solver.js`, `solver-contract.js`, `execution-telemetry.js`, `ai-predictive-switcher.js`, `solver-node-worker.js`, `benchmark-hungarian.js`, `benchmark-dijkstra.js`, `benchmark-tsp.js`, `hungarian-results.json`, `dijkstra-results.json`, `tsp-results.json`.

## Alcance y límites

- **Incluido:** pool real en Node.js `worker_threads` y pruebas estructurales de concurrencia, sin falsos rótulos WASM.
- **No incluido:** benchmarks comparativos de throughput/speedup y tiempos en Fase 4.2, Web Workers ES del navegador (Fase 4.3), y WASM real en fases posteriores.
- **Precaución:** `maxObservedConcurrency` representa el número de tareas simultáneamente despachadas a Workers, no una medición de CPU ni demostración de mejora de rendimiento. Una métrica `roundTripMs` tampoco es solo costo de serialización.

**Siguiente fase recomendada:** 4.2 — benchmark en el mismo entorno, mismas entradas y verificación independiente, comparando JS secuencial contra pools de 1, 2, 4 y 8 Workers según capacidad real, para lotes de 1, 20 y 100 tareas; medir calentamiento, creación, cola, round-trip, p50/p95, throughput, speedup y memoria.
