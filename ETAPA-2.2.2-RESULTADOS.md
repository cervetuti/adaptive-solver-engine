# ETAPA 2.2.2 — Integración explícita de Húngaro WASM real

Fecha: 23/11/2026.

## Alcance entregado

- `AdaptiveSolverEngine.solve({type, data, options})` acepta `options.engine: 'wasm'` y ejecuta `native/hungarian/hungarian.wasm` mediante `WasmHungarianSolver` para `assignment`.
- `engine.solveProblem('assignment', data, {engine:'wasm'})` conserva la interfaz preexistente.
- El botón/llamada de la interfaz `engine.forceMode('wasm')` activa WASM real para asignación (sin modificar la política automática del manager).
- `getRealWasmHungarian()` instancia una sola vez por motor; las llamadas concurrentes comparten la misma promesa; si falla la carga, el motor puede reintentar.
- Node lee un binario local y el navegador lo obtiene mediante `fetch` de `/native/hungarian/hungarian.wasm`. El servidor de desarrollo solo publica ese archivo nativo, no `native/` entero.
- La validación de la solicitud se realiza antes de cargar el kernel, y los resultados exitosos se verifican por `verifyAssignment()` en el adaptador.
- Dijkstra y TSP siguen en JS. Una petición **explícita** `options.engine: 'wasm'` para routing responde `unsupported`, `stats.engine: 'none'`, sin simular. Si el modo WASM es solo heredado/forzado por la interfaz en un dominio sin kernel, se ejecuta JS con razón trazada.
- Si la carga de WASM falla, el resultado es `error` con `stats.engine: 'none'`. Solo con `options.fallbackToJS: true` se utiliza JS, con `stats.engine: 'js'` y `stats.executionFallback`.
- Las sugerencias del selector automático heredado no activan WASM automáticamente. El módulo `src/core/wasm-solver.js` permanece intacto, pero ya no se invoca como backend de resolución en `solveProblem`.
- La IA no redirige una petición con `options.engine` explícito al pool de workers JS ni cambia el motor solicitado.

## Calidad y regresión

| Control | Resultado |
|---|---|
| Node.js | v22.16.0 |
| `node --test --test-concurrency=1` | **294 aprobadas, 0 fallidas, 0 omitidas** |
| Pruebas de integración focalizadas | API explícita, modo global, carga compartida, recuperación, errores, fallback, Dijkstra, TSP, telemetría |
| Test HTTP del binario | `GET /native/hungarian/hungarian.wasm` 200, MIME `application/wasm`, binario válido |
| `node --check src/index.js` y `node --check server.js` | Sin errores sintácticos |
| Código nativo C y `hungarian.wasm` | Sin modificaciones frente al ZIP de ETAPA 2.2.1 |

**Nota de reproducibilidad:** en este entorno el runner paralelo `node --test` pasó en una ejecución previa (293/293, antes de agregar una prueba adicional), pero en otra ejecución posterior reportó un fallo transitorio interno de deserialización de mensajes IPC (`Unable to deserialize cloned data...`) sin fallo de aserción algorítmica. La suite final se repitió exitosamente con `--test-concurrency=1` (294/294). En el equipo del usuario se recomienda ejecutar ambas variantes.

**Limitación del build:** `npm run build` no pudo ejecutarse aquí porque Rollup no está instalado (`rollup: not found`) y `npm install` no pudo completarse en el entorno. No afirmamos que el bundle final esté verificado. El proyecto incluye `package.json` para instalar dependencias en la PC y probar `npm run build` localmente.

## Ejecución en PC

```sh
node --version
node --test --test-concurrency=1
npm install
npm run build
npm start
```

Después de `npm start`, acceder a `http://localhost:8000`; el binario se sirve en `http://localhost:8000/native/hungarian/hungarian.wasm`.

Ejemplo desde la consola del navegador, después de inicializar la aplicación:

```js
const result = await window.AdaptiveSolverEngine.solve({
  type: 'assignment',
  data: { costMatrix: [[4, -2, 7], [6, 1, 3]] },
  options: { engine: 'wasm' }
});
console.log(result.status, result.objectiveValue, result.stats.engine, result.stats.simulated);
// optimal, 1, wasm, false
```

La selección automática sustentada por evidencia, la optimización del Húngaro JS predeterminado, la recuperación del pool y los kernels WASM de Dijkstra/TSP siguen pendientes; no se presentan como terminados.
