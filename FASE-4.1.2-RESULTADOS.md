# Adaptive Solver Engine — Fase 4.1.2

## Resumen

Se amplió el Worker real de Node.js (`worker_threads`) para ejecutar **asignación/Húngaro, routing/Dijkstra y routing/TSP 2-opt** mediante el mismo `JSSolver` y el protocolo de mensajes v1. No se implementó todavía un pool concurrente ni Web Workers de navegador.

## Cambios de archivos

- **Modificado:** `src/core/workers/solver-node-worker.js`. Despacho de las tres variantes; verificación defensiva mediante `verifyAssignment`, `verifyShortestPath` o `verifyTspTour`. En TSP también se comprueba el recorrido completo retenido tras `timeout`, sin transformar ese estado en `feasible`. Se conservan `ready`, `version: 1`, correlación `id`, `ok` de transporte, `workerComputeMs`, `computeEngine: 'js'`, `executionBackend: 'node-worker-thread'`, y `stats.engine: 'worker'`.
- **Modificado:** `test/node-solver-worker.test.js`. Expectativa de Húngaro actualizado de `unsupported` a `optimal`, dado que ahora está implementado.
- **Añadido:** `test/node-worker-three-domains.test.js`. Doce pruebas nuevas de equivalencia e integridad para Húngaro, TSP y colas mixtas.

## Validación

- Línea base del ZIP de Fase 4.1.1: **201/201** pruebas.
- Nueva batería 4.1.2: **12/12** pruebas.
- Suite completa `node --test`: **213/213 aprobadas**, 0 fallidas.
- Entorno de ejecución: **Node.js v22.16.0**.

Las pruebas nuevas cubren: asignación cuadrada y rectangular con `null`, costos negativos, solicitud inválida, timeout; TSP simétrico y asimétrico, salida `feasible`, timeout con y sin tour y correcta exclusión de telemetría; cola de tareas mixtas de los tres algoritmos; dominio no implementado `unsupported`; y desbordamiento matemático `error` sin confundirlo con fallo de transporte.

## Integridad SHA-256

La comparación entre el ZIP de origen y el directorio actualizado confirma que los **únicos archivos existentes modificados** son `src/core/workers/solver-node-worker.js` y `test/node-solver-worker.test.js`; se añadió la prueba anterior y este informe. Permanecen idénticos byte a byte `hungarian.js`, `dijkstra.js`, `tsp-2opt.js`, `solver-contract.js`, `js-solver.js`, `execution-telemetry.js`, `ai-predictive-switcher.js`, `node-solver-worker-client.js`, `parallel-processing-manager.js` y los tres JSON históricos de benchmarks.

## Pendientes

- Un solo Worker persistente por cliente, sin pool concurrente de múltiples Workers (**Fase 4.1.3**).
- Todavía no se midió el beneficio del paralelismo ni la carga de transferencia de mensajes (**Fase 4.2**).
- La implementación de Web Workers de módulos en navegador queda pendiente (**Fase 4.3**).

La etiqueta `ok: true` solo certifica que el mensaje se procesó; el éxito matemático se determina con `result.status` y `result.validation`. Los timeouts siguen sin ser éxitos aunque conserven recorridos verificados.
