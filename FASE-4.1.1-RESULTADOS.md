# Adaptive Solver Engine — Fase 4.1.1

## Alcance y resultado

Se implementó **un Worker real de Node.js** (`worker_threads`) para ejecutar `routing/dijkstra` reutilizando `JSSolver`, sin introducir WASM, duplicar algoritmos ni sustituir las APIs legadas `submitTask()` y `processBatch()`.

- Base recibida: Fase 3.3, **186 pruebas aprobadas**.
- Resultado final: **201 pruebas aprobadas, 0 fallidas**, con **15 nuevas pruebas** en `test/node-solver-worker.test.js`.
- Plataforma: **Node.js v22.16.0**.
- Ejecución: `node --test`.

## Archivos de implementación

- `src/core/workers/solver-node-worker.js` — Worker ES Module que reutiliza `JSSolver`, refuerza la verificación de Dijkstra, informa `ready`, y responde con mensajes v1 correlacionados por `id`.
- `src/core/node-solver-worker-client.js` — cliente Node de un Worker real con cola prioritaria, correlación de mensajes, métricas y manejo de terminación, timeout y reinicio.
- `src/core/parallel-processing-manager.js` — incorpora `submitSolverTask(request, {priority, timeoutMs})`, preservando `submitTask()`/`processBatch()` y exponiendo estado del Worker real en `getQueueStatus().solverWorker`. El modo legado deja de etiquetarse incorrectamente como WASM.
- `test/node-solver-worker.test.js` — 15 pruebas de equivalencia, verificación, telemetría, concurrencia, fallo de serialización, terminación, recuperación y compatibilidad.

## Protocolo v1

### Solicitud

```js
{
  version: 1,
  id: 'solver-task-1',
  kind: 'solve',
  request: {
    type: 'routing',
    data: { algorithm: 'dijkstra', nodeCount: 2, directed: true,
      edges: [{ from: 0, to: 1, weight: 2 }], source: 0, target: 1 }
  }
}
```

### Respuesta

Un mensaje `kind: 'result'` y `ok: true` indica entrega satisfactoria **del mensaje**, pero `result.status` conserva el estado matemático real (`optimal`, `invalid`, `unreachable`, `timeout`, etc.). Un fallo de transporte causa rechazo con código propio (p.ej. `WORKER_TIMEOUT`, `WORKER_POST_ERROR`, `WORKER_EXIT`).

Campos medidos:

- `result.stats.elapsedMs`: medición de `JSSolver`.
- `workerMetrics.workerComputeMs`: tramo de resolución dentro del Worker.
- `transportMetrics.startupMs`: inicialización hasta `ready`.
- `transportMetrics.queueWaitMs`: tiempo desde el encolado hasta el despacho (incluye arranque inicial si corresponde).
- `transportMetrics.roundTripMs`: envío a recepción.
- `transportMetrics.endToEndMs`: encolado a recepción.

El resultado anuncia `stats.engine: 'worker'`, `stats.simulated: false`, `workerMetrics.computeEngine: 'js'` y `workerMetrics.executionBackend: 'node-worker-thread'`.

## Garantías verificadas

- Camino y costo coincidentes con `JSSolver` directo, y comprobación con `verifyShortestPath()`.
- Aristas originales (`edgeIds`) conservadas; sin números ni resultados inventados.
- `invalid`, `unreachable` y `timeout` no computados como éxitos en telemetría.
- `id` único y procesamiento secuencial de múltiples solicitudes de la nueva API.
- Timeout de transporte independiente de timeout algorítmico.
- Rechazo controlado de cargas no clonables y recuperación del Worker tras caída inesperada.
- `terminate()` cierra el Worker real y cancela las solicitudes pendientes sin dejar hilos activos.
- `submitTask()` y `processBatch()` continúan disponibles.

## Restricciones actuales

La Fase 4.1.1 soporta **un único Worker de Node.js para Dijkstra**. El pool con varios Workers, Web Workers de navegador, Húngaro/TSP en Workers y benchmarks de speedup quedan pendientes de las fases siguientes. La primera tarea puede incluir el tiempo de inicialización del Worker. No se afirma que el paralelismo sea más rápido hasta ejecutar benchmarks comparables.
