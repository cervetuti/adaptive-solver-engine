# Fase 2.3 — Telemetría de resolución real

## Alcance
- `src/core/solver-telemetry.js`: normaliza eventos sin inferir resultados correctos desde salidas legacy. Exige `status` optimal/feasible, verificaciones `solutionValid` y `objectiveVerified`, tiempo `stats.elapsedMs` numérico finito y `simulated:false` para `success:true`.
- `src/index.js`: envía `solver_execution` con estado, tiempo numérico o `null`, tipo de motor y éxito verificado. Propaga las opciones a `solver.solve()`. El envoltorio de IA utiliza la misma clasificación, y la demo deja de contar resultados no soportados como éxitos.
- `src/core/ai-predictive-switcher.js`: solamente aprende de muestras declaradas exitosas con duración válida, nunca de fallos o tiempos faltantes.
- `test/solver-telemetry.test.js`: cinco pruebas de telemetría, simulaciones legacy, opciones de timeout y aprendizaje.
- `test/ai-and-parallel.test.js`: las muestras artificiales de aprendizaje marcan explícitamente `success: true`.

## Verificación
Ejecutado `node --check src/index.js` y `node --test`: 68 pruebas, 68 correctas, 0 fallidas (63 previas + 5 nuevas).

## Restricciones conocidas
- El motor WASM y el Worker del proyecto siguen simulados. No se alteraron; sus respuestas legacy nunca se contabilizan como soluciones verificadas.
- Las pruebas de esta fase cubren el normalizador y el aprendizaje. La integración con el dashboard en un navegador real requiere una prueba end-to-end adicional.
- `executionTime: null` indica duración no confiable o inexistente, no cero milisegundos.
