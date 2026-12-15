# Fase 2.4 — Benchmark del algoritmo Húngaro

Se agregaron `scripts/benchmark-hungarian.js`, `test/benchmark-hungarian.test.js` y `benchmarks/hungarian-results.json`.

## Protocolo

- Semilla: 42, Mulberry32.
- Por tamaño: 10 calentamientos descartados y 30 ejecuciones medidas.
- Matrices: 10×10, 25×25, 50×50, 100×100 y 100×50.
- La validación `verifyAssignment` se efectúa fuera del intervalo medido **en cada corrida**.
- El archivo JSON guarda todas las muestras, percentiles, metadatos de la máquina y memoria V8.
- Las cifras son una única sesión en el entorno en que se generó el archivo; no son promesas de rendimiento universal.

## Resultados

| Matriz | p50 ms | p95 ms | Verificadas |
|---|---:|---:|---:|
| 10×10 | 0.077 | 0.293 | 30/30 |
| 25×25 | 0.646 | 0.975 | 30/30 |
| 50×50 | 0.651 | 1.000 | 30/30 |
| 100×100 | 2.541 | 3.007 | 30/30 |
| 100×50 | 0.556 | 1.205 | 30/30 |

## Pruebas

- `node --test test/benchmark-hungarian.test.js`: **10/10**.
- `node --test`: **88/89**, un fallo preexistente en `test/solver-telemetry.test.js` (`IA no aprende muestras fallidas o tiempos ausentes`).
- Causa identificada: `AIPredictiveSwitcher.recordDecision` aplica `Number(outcome.solveTime)`, por lo que `null` se transforma en `0` y entra en las estadísticas. Se comprobó que `src/core/ai-predictive-switcher.js` coincide byte a byte con el ZIP de Fase 2.3. Este componente se dejó intacto para cumplir el alcance de la Fase 2.4.
- `src/core/algorithms/hungarian.js` y `src/core/execution-telemetry.js` quedaron sin cambios.

## Cómo repetir

```bash
node scripts/benchmark-hungarian.js
node --test test/benchmark-hungarian.test.js
node --test
```

Las variaciones de GC, máquina y versión de Node afectan tiempos y memoria. `verifyAssignment` comprueba factibilidad y costo consistente, pero no certifica optimalidad independiente en matrices grandes.
