# Adaptive Solver Engine — Fase 2.3

## Cambios

- `src/core/execution-telemetry.js`: normalización conservadora de estados, validaciones, tiempos y elegibilidad.
- `src/core/metrics-system.js`: contadores volátiles por estado y media de latencia exclusivamente de ejecuciones elegibles.
- `src/index.js`: `solveProblem()` emite telemetría normalizada; `enhanceSolveWithAI()` únicamente registra aprendizaje de ejecuciones elegibles, y registra rutas paralelas como diagnóstico; los resúmenes de demo no consideran éxitos a las entradas incompletas.
- `test/execution-telemetry.test.js`: siete pruebas de normalización, inmutabilidad y métricas.
- `test/index-telemetry-regression.test.js`: cuatro pruebas de integración real con el orquestador y aislamiento de WASM legado.

## Verificación

- `node --test`: 74 pruebas aprobadas, 0 fallidas (63 previas + 11 nuevas).
- `node --check` de los tres archivos JavaScript modificados: correcto.
- SHA-256 de `src/core/algorithms/hungarian.js` idéntico al archivo de Fase 2.2.

## Restricciones conocidas

- Los contadores de métricas son volátiles: se reinician con el proceso/sesión.
- WASM y Workers aún tienen salidas legadas, clasificadas de forma conservadora como `error` diagnóstico (no se confunde con resultado verificado).
- `elapsedMs` es el tiempo interno del solver; `processingTime` registra el tiempo del orquestador cuando está disponible.
- No se han ejecutado benchmarks (Fase 2.4).
