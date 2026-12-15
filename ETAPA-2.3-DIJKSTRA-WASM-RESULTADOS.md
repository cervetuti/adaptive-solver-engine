# ETAPA 2.3 — Dijkstra WASM real (reconstrucción reproducible)

**Aviso de procedencia:** el ZIP de ETAPA 2.3 generado en el turno anterior no tenía bytes descargables en esta sesión. Este proyecto fue **reconstruido** usando la copia completa ETAPA 2.2.2 disponible en el proyecto y reimplementando los cambios de 2.2.3, FASE 4.1.4 y Dijkstra WASM. No se garantiza identidad de archivos ni hash con el ZIP previo. No sustituye una validación de ese artefacto anterior.

## Capacidades reales

- Húngaro JS clásico / JS plano opt-in / WASM C original de la base 2.2.2.
- Dijkstra JS y Dijkstra compilado de C a WASM (kernel nuevo en `native/dijkstra/`).
- Dijkstra WASM admite grafos dirigidos y no dirigidos, aristas paralelas, pesos cero, caminos inalcanzables, límites cooperativos y errores numéricos. Conserva edge IDs, verifica costo y estructura de cada camino.
- TSP sigue siendo heurístico en JS, sin prometer optimalidad ni simular un kernel WASM.
- Pool con recuperación controlada tras agotamiento, sin cambios de selección adaptativa.

## Verificación en reconstrucción

`node --test --test-concurrency=1` ejecuta las pruebas. Regresión base de la versión 2.2.2: 294/294. Suite reconstruida: 336/336 aprobadas en Linux con Node.js 22.16.0, cero skips, cero fallos. Las nuevas pruebas incluyen contraste con Dijkstra JS en 500 grafos aleatorios de semilla fija y con oráculo independiente Bellman-Ford en 100 de ellos; verificación de 100.000 nodos y 99.999 aristas; serialización/clonación, memoria y budgets; 11 casos del pool; 8 casos de JS plano.

`npm run lint` termina con 0 errores y 9 advertencias en código heredado. `npm run build` pasa con Rollup. El benchmark (`node scripts/benchmark-js-vs-wasm-dijkstra.js`) usa 6 escenarios, 10 warmups y 30 muestras por motor, con mediciones end-to-end y series crudas en `benchmarks/js-vs-wasm-dijkstra-results.json`. Los números obtenidos en Linux no son una predicción de Windows.

## Windows PowerShell

Descomprimir el ZIP y entrar en la carpeta que contiene `package.json` (el ZIP tiene `package.json` directamente en la raíz):

```powershell
node --test --test-concurrency=1
npm.cmd run build
npm.cmd start
```

Benchmark del equipo: `node scripts/benchmark-js-vs-wasm-dijkstra.js`.

El error intermitente `Unable to deserialize cloned data due to invalid or unsupported version` del runner en Windows quedó sin diagnóstico causal definitivo. Una suite completa anterior de FASE 4.1.4 sí pasó 314/314 en Windows, pero **esta reconstrucción** requiere su propia validación local.
