# ETAPA 2.1 — Primer kernel Húngaro auténtico en WebAssembly

**Estado:** kernel nativo y ABI v1 compilados y verificados; integración con `WASMSolver` de producción pendiente.

## Entregables

- `native/hungarian/hungarian.c`: implementación exacta para matrices rectangulares, costos finitos negativos, ceros y empates. El cálculo se realiza íntegramente en WASM; el único import es `env.now_ms`.
- `native/hungarian/hungarian.wasm`: binario real producido por Clang 17, target `wasm32-unknown-unknown`, optimización `-O3` (3.427 bytes en esta compilación).
- `native/hungarian/build.sh`: compilación reproducible con Clang/wasm-ld sin libc.
- `native/hungarian/kernel-harness.mjs`: wrapper **solo de test** con punteros, copia, lectura, liberación en `finally`, reinstanciación de vistas y marcas temporales.
- `test/wasm-hungarian-kernel.test.js`: 11 pruebas automáticas.

## Verificación

- 400 matrices deterministas de hasta 5×5, contrastadas contra Húngaro JS y oráculo exhaustivo.
- 100 matrices deterministas adicionales de hasta 50×50, contrastadas contra Húngaro JS.
- Casos especiales: 1×1, rectangulares 3×5/5×3, negativos, ceros, múltiples óptimos, timeout cooperativo, valores extremos, índices de memoria, reutilización de reservas y matrices 512×1 y 512×512.
- Soluciones WASM verificadas mediante `verifyAssignment()` y objetivos contrastados numéricamente; las asignaciones concretas pueden diferir ante empates.
- Suite general: **256/256 aprobadas, 0 fallidas**, en Node.js v22.16.0 (245 anteriores + 11 nuevas).

## Alcance y limitaciones

1. La base utilizada es la Fase 4.2, sin modificar algoritmos JS, `JSSolver`, contrato, telemetría ni benchmarks históricos. La Fase 4.2.1 de modo sombra **no se implementó aquí**.
2. Esto es la **ETAPA 2.1 del kernel** y no equivale aún a un backend WASM de producción: `src/core/wasm-solver.js` permanece como módulo legado simulado. No se ha afirmado `stats.engine='wasm'` para rutas productivas.
3. El límite de 512 por dimensión se valida en C. La memoria inicial es 128 KiB y crece hasta un máximo de 64 MiB. El allocator recicla bloques; no libera páginas al sistema.
4. Los timeouts son cooperativos y se verifican por paso de búsqueda aumentante. Los códigos de fallo no deben publicarse como óptimos.
5. No se ha medido ni afirmado speedup de WASM: la comparación JS/WASM de latencia, transferencia e inicialización es trabajo de ETAPA 2.4.

## Próximo hito

Agregar un adaptador JS/WASM no simulado que valide `request`, gestione memoria y convierta estados bajo el contrato de `JSSolver`, marque `engine: 'wasm'`, `simulated: false` y verifique cada resultado óptimo con `verifyAssignment()`. Luego completar la Fase 4.2.1 en modo sombra si se mantiene esa prioridad de producto.
