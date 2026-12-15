# ETAPA 2.1.1 — Adaptador del Húngaro WASM real

## Alcance

Se añadió `src/core/wasm-hungarian-solver.js` sin modificar el antiguo
`src/core/wasm-solver.js` simulado ni el contrato compartido.

- `WasmHungarianSolver.instantiate(bytesOrModule)` compila/instancia el binario
  WASM auténtico e importa exclusivamente `env.now_ms`.
- `solve(request)` y `solve(type, data, options)` normalizan y validan la
  solicitud, incluidas dimensiones 1..512 y límites de presupuesto.
- Cada llamada reserva cuatro buffers de memoria lineal WASM32, copia la matriz
  `Float64` en orden fila-mayor, ejecuta `hungarian_solve`, lee `Int32`/`Float64`
  /`Uint32` y libera todos los punteros en `finally`.
- `-1` en el buffer de asignación se transforma a `null`.
- Solo el código 0 del kernel, unido a `verifyAssignment()` correcto,
  devuelve `status: 'optimal'` con `stats.engine: 'wasm'` y `simulated: false`.
- Código 1 produce `timeout`, 2 `error` numérico, 3 `invalid`, 4 error de
  memoria. Los estados no elegibles no se convierten en éxitos.
- La instancia no ejecuta código del Húngaro JS. El JS de referencia se utiliza
  únicamente en los tests para contrastar exactitud.

## Pruebas verificadas

- 12 pruebas nuevas en `test/wasm-hungarian-adapter.test.js`.
- 150 matrices pseudoaleatorias pequeñas comparadas con el Húngaro JS y el
  oráculo exhaustivo, además de cuadradas, rectangulares, empates y negativos.
- Validaciones de contratos y límites, 512×512, 100 llamadas sucesivas,
  recuperación tras timeout/error y múltiples instancias independientes.
- `node --test` en el árbol de trabajo: **268/268 aprobadas, 0 fallidas**
  en Node.js v22.16.0.

## Integridad

El árbol de origen de ETAPA 2.1 contiene 98 archivos: **97 archivos
preexistentes se preservaron byte a byte por SHA-256**. El único archivo
preexistente modificado fue `README.md`, exclusivamente para documentar el
uso del nuevo adaptador. Se añadieron el adaptador, sus pruebas y este informe.

## Lo que NO se ha hecho

- No se ha sustituido ni activado el WASMSolver legado en `src/index.js`.
- No se han hecho benchmarks comparativos ni se ha medido aceleración WASM.
- No se ha implementado aún la Fase 4.2.1 de modo sombra.

El siguiente paso práctico es un benchmark limpio de JS vs. WASM con el mismo
conjunto de matrices, distinguiendo arranque, copia, tiempo de kernel y coste
end-to-end, antes de WASM en Workers.
