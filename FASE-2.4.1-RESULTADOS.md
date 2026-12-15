# Fase 2.4.1 — Integridad del aprendizaje adaptativo

## Resultado

- Comando: `node --test` (Node.js v22.16.0)
- Suite: **92 pruebas correctas, 0 fallidas**.
- Prueba previamente fallida `IA no aprende muestras fallidas o tiempos ausentes`: **correcta**.
- Nuevas pruebas: **3** en `test/ai-learning-integrity.test.js`.

## Cambio de producción

`src/core/ai-predictive-switcher.js`: `recordDecision()` deja de convertir `solveTime` con `Number()`. Solo se aprende de tiempos numéricos, finitos y no negativos. Se excluyen resultados explícitamente fallidos, simulados, no elegibles, inválidos o con verificaciones negativas. La historia diagnóstica conserva los intentos rechazados, marcados como `success: false` y `duration: null` si falta un tiempo válido.

Las llamadas legadas que aportan únicamente un tiempo numérico válido continúan admitidas por compatibilidad. La elegibilidad estricta de los motores modernos se garantiza en el flujo de orquestación existente mediante `normalizeExecutionTelemetry()`, que filtra antes de llamar a `recordDecision()`.

## Invariantes

Archivos comparados byte a byte con el ZIP de Fase 2.4 (SHA-256 idénticos):

- `src/core/algorithms/hungarian.js`
- `src/core/execution-telemetry.js`
- `scripts/benchmark-hungarian.js`
- `benchmarks/hungarian-results.json`

No se volvieron a generar ni modificar los resultados históricos del benchmark.
