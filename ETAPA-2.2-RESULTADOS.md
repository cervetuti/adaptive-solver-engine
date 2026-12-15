# ETAPA 2.2 — Benchmark JS vs. WASM real (Húngaro)

> **Actualización 2.2.1:** la comparación original usa un JS de referencia con asignaciones en el bucle interno. Ver la sección «Corrección 2.2.1» al final: frente a un JS de memoria plana, la ventaja de WASM es de ~1.0–1.4×, no de 4–7×.

**Estado: ejecutado, verificado y reproducible mediante código.** Fecha: 2026-11-23T05:56:00.128Z.

## Alcance

- Base de partida: ETAPA 2.1.1 (adaptador Húngaro real `WasmHungarianSolver` y kernel C WebAssembly32).
- Solo se agregaron **4 archivos**: script de benchmark, prueba, JSON y este informe. Los **101 archivos de la base** están sin cambios de SHA-256.
- **276/276 pruebas** de la suite completa (`node --test`), incluidas **8 nuevas**.
- **8 escenarios** × **10 calentamientos** × **30 muestras medidas** para cada motor. Semilla fija **42**. La matriz se genera una sola vez por escenario y se comparte entre ambos motores.
- Cada resultado JS y WASM, de calentamiento y medido, se comprueba con `verifyAssignment()`. Se exige la misma función objetivo, sin exigir identidad de asignación ante empates.
- Se intercalan JS/WASM alternando el orden. El JS ejecutado es `JSSolver.solve()`; el WASM ejecutado es `WasmHungarianSolver.solve()`; el kernel WASM real permanece inalterado.

## Entorno medido

Node `v22.16.0`, `linux` `x64`, CPU `AMD EPYC 9V74 80-Core Processor`, `availableParallelism=4`, binario WASM `3427` bytes. Medición en una sola ejecución y en este entorno; los tiempos no son deterministas ni portables.

## Inicialización WASM (separada del hot path)

- Compilación `WebAssembly.compile`: **1.3710 ms**.
- Primera instanciación `WebAssembly.instantiate`: **0.1377 ms**.
- Compilación + primera instanciación: **1.5086 ms**.
- Las 30 muestras por escenario reutilizan una instancia WASM y **no incluyen** compilación/instanciación. Esta prueba no mide cold-start completo de un proceso nuevo ni carga de bytes desde disco; esta última queda fuera de la medición de inicialización.

## Resultados (milisegundos salvo aceleración)

| Escenario | JS E2E p50 | JS E2E p95 | WASM E2E p50 | WASM E2E p95 | JS/WASM E2E p50 | JS cómputo p50 | WASM kernel p50 | WASM transferencia p50 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `square-10` | 0.0856 | 0.2922 | 0.0163 | 0.0417 | **5.26×** | 0.0731 | 0.0061 | 0.0024 |
| `square-25` | 0.1614 | 0.7075 | 0.0295 | 0.0509 | **5.47×** | 0.1514 | 0.0155 | 0.0056 |
| `square-50` | 0.7083 | 1.0139 | 0.1438 | 0.2596 | **4.93×** | 0.6342 | 0.1130 | 0.0104 |
| `square-100` | 2.4767 | 2.6906 | 0.5590 | 0.6647 | **4.43×** | 2.3849 | 0.4914 | 0.0195 |
| `square-256` | 30.8599 | 38.4406 | 5.1135 | 5.8266 | **6.03×** | 30.6080 | 4.5984 | 0.1066 |
| `square-512` | 138.1528 | 152.0868 | 20.7066 | 22.7523 | **6.67×** | 136.0234 | 18.6196 | 0.4325 |
| `rectangular-100x50` | 0.6119 | 2.4043 | 0.1047 | 0.1357 | **5.84×** | 0.5809 | 0.0545 | 0.0136 |
| `rectangular-50x100` | 0.2982 | 0.4979 | 0.0764 | 0.0964 | **3.91×** | 0.2601 | 0.0360 | 0.0090 |

**Conclusión limitada a este ensayo:** WASM tuvo menor p50 end-to-end en los 8 escenarios, y alcanzó **6.67×** en la matriz 512×512. Esto no implica que WASM siempre gane ni demuestra un punto de cruce general; varían hardware, forma de la matriz, distribución de costos, JIT, GC y carga del sistema.

## Cómo se cronometra, sin engaños

1. **End-to-end:** cronometramos por fuera de la promesa `await solver.solve(request)` para JS y WASM. Ambas rutas incluyen validación y verificación propias del solver. Se verifica *otra vez* por fuera del cronómetro para validar la corrida.
2. **Cómputo JS puro:** ejecutamos `solveHungarian(matrix)` por separado, cronómetro excluye `verifyAssignment`. Sirve como comparación diagnóstica, no equivale a la medición end-to-end.
3. **Cómputo y transferencia WASM:** se realiza una **segunda invocación diagnóstica** de la misma ABI y con la misma matriz, en una instancia independiente, para medir `allocationMs`, `inputCopyMs`, `kernelMs`, `outputReadMs`, `freeMs`, `transferMs` y `diagnosticTotalMs`. La lectura de resultado y `verifyAssignment` quedan separadas del kernel. La prueba diagnóstica verifica independientemente el resultado.
4. **Restricción metodológica fundamental:** **las fases diagnósticas NO son segmentos del `solver.solve()` medido end-to-end.** No deben sumarse ni restarse para inferir el costo exacto de la validación o la sobrecarga del adaptador. Aun dentro del diagnóstico, las medianas de fases no se pueden sumar para derivar la mediana del total; todas las estadísticas se obtienen de sus **muestras crudas individuales**.
5. **Los timers tienen sobrecarga**, especialmente en matrices 10×10; no inferir costos de microsegundos como verdades universales.

## Archivos nuevos y reproducción

- `scripts/benchmark-js-vs-wasm-hungarian.js`: entrypoint explícito, importación inerte, generador y funciones para ejecutar/perfilar.
- `test/benchmark-js-vs-wasm-hungarian.test.js`: esquema, exactitud, percentiles, ejecución pequeña, ABI, errores e importación sin efectos secundarios.
- `benchmarks/js-vs-wasm-hungarian-results.json`: 8×30 muestras crudas por serie, p50/p95, matriz, resultado óptimo, entorno y metodología.
- `ETAPA-2.2-RESULTADOS.md`: este informe.

```bash
node scripts/benchmark-js-vs-wasm-hungarian.js
node --test test/benchmark-js-vs-wasm-hungarian.test.js
node --test
```

El script regenera el JSON y sobrescribe los tiempos: **esperar variaciones por carga del equipo**. Semilla y entradas permanecen deterministas.

## Siguiente etapa

**ETAPA 2.3:** desarrollar el kernel Dijkstra en WASM real y verificar contra Bellman-Ford/JS; luego Nearest Neighbor + 2-opt para TSP (simétrico y asimétrico, estado `feasible`). Después, comparar JS directo, JS Workers, WASM directo y WASM Workers. La **Fase 4.2.1 shadow-only** sigue pendiente y no se presenta como implementada.

---

## Corrección 2.2.1 — línea base JS plana (leer antes que la conclusión de arriba)

**Qué se detectó.** El JS medido arriba (`solveHungarian()`) crea arrays `[índice, valor]` nuevos en cada iteración del bucle interno y lee una matriz anidada; el kernel C valida y escribe en el lugar sobre memoria contigua. Por eso la columna «JS/WASM» de la tabla original mezcla dos efectos: el de WebAssembly y el de la forma en que está escrito el JS de referencia. La conclusión «WASM tuvo 4–7× menos latencia» **es correcta para esos dos solvers concretos, pero no mide cuánto aporta WebAssembly por sí mismo**.

**Qué se agregó.** `src/core/algorithms/hungarian-flat.js` (`solveHungarianFlat`): mismo algoritmo y mismas comprobaciones de finitud/límites, matriz copiada una vez a un `Float64Array` y sin arrays temporales. Está verificado contra `solveHungarian()` y contra el oráculo de fuerza bruta (`test/hungarian-flat.test.js`). El benchmark mide ahora una tercera serie, `js.flatCompute`, con las mismas matrices, el mismo calentamiento y verificación independiente de cada resultado. Su copia a `Float64Array` **está incluida** en el tiempo; por eso se compara con `wasm.diagnostic.diagnosticTotalMs` (asignación + copia + kernel + lectura + liberación) y, como cota inferior de WASM, con `kernelMs`. El esquema pasa a `2.2.1`; el JSON anterior se conserva en `benchmarks/js-vs-wasm-hungarian-results.v2.2.0.json`.

**Resultados 2.2.1** (ms, p50; 8 escenarios × 10 calentamientos × 30 muestras, semilla 42). Entorno de esta corrida: Node `v22.23.5`, `linux` `x64`, `availableParallelism=1`. Los tiempos absolutos difieren de los de la tabla original (otro equipo).

| Escenario | JS ref. E2E | JS plano | WASM E2E | WASM total diag. | WASM kernel | JS ref./WASM E2E | JS plano / WASM total | JS plano / WASM kernel |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `square-10` | 0.1264 | 0.0431 | 0.0257 | 0.0148 | 0.0080 | **4.92×** | **2.91×** | 5.42× |
| `square-25` | 0.1495 | 0.0251 | 0.0283 | 0.0201 | 0.0139 | **5.28×** | **1.25×** | 1.81× |
| `square-50` | 0.9085 | 0.1973 | 0.2195 | 0.1935 | 0.1730 | **4.14×** | **1.02×** | 1.14× |
| `square-100` | 2.3111 | 0.6318 | 0.5573 | 0.4944 | 0.4731 | **4.15×** | **1.28×** | 1.34× |
| `square-256` | 25.9996 | 5.8878 | 4.7050 | 4.3569 | 4.2340 | **5.53×** | **1.35×** | 1.39× |
| `square-512` | 119.9115 | 26.5672 | 19.9518 | 19.1625 | 18.6648 | **6.01×** | **1.39×** | 1.42× |
| `rectangular-100x50` | 0.7041 | 0.1070 | 0.1183 | 0.0833 | 0.0605 | **5.95×** | **1.28×** | 1.77× |
| `rectangular-50x100` | 0.2854 | 0.0674 | 0.0831 | 0.0529 | 0.0381 | **3.43×** | **1.27×** | 1.77× |

**Lectura correcta.**

- Frente a un JS equivalente en memoria plana, WASM queda **entre ~1.0× y ~1.4×** más rápido en tiempo total de cómputo (matrices ≥ 25), no 4–7×. En 10×10 la razón (≈2.9×) está dominada por el costo de los timers y el JIT sobre tiempos de ~0.03 ms; no debe interpretarse.
- Las comparaciones no son idénticas: el JS plano **no** incluye la validación ni la verificación que sí hay dentro de `WasmHungarianSolver.solve()` y `JSSolver.solve()`; por eso la razón E2E real a favor de WASM sería algo menor que la mostrada.
- La ventaja grande de la tabla original se recupera **en JS** reescribiendo el solver con memoria contigua. Si el objetivo es acelerar el Húngaro, `solveHungarianFlat` es una mejora barata de aplicar en `JSSolver`.
- Sigue valiendo todo lo dicho sobre límites: un solo equipo, una sola ejecución, hardware, JIT y GC; no hay punto de cruce general demostrado.

```bash
node --test test/hungarian-flat.test.js
node scripts/benchmark-js-vs-wasm-hungarian.js   # regenera el JSON 2.2.1
```
