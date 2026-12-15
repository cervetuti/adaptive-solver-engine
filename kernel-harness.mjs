/** Node-only kernel verification harness, not the production solver adapter. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const wasmPath = fileURLToPath(new URL('./hungarian.wasm', import.meta.url));
const STATUS = Object.freeze({ 0: 'optimal', 1: 'timeout', 2: 'numerical', 3: 'invalid', 4: 'out-of-memory' });

/** Instantiate the real WASM binary and expose a small test-only calling wrapper. */
export async function loadHungarianKernel() {
  const bytes = await readFile(wasmPath);
  const module = await WebAssembly.compile(bytes);
  const { exports } = await WebAssembly.instantiate(module, {
    env: { now_ms: () => performance.now() }
  });
  const { memory, wasm_alloc, wasm_free, hungarian_solve } = exports;

  function solve(matrix, { maxIterations = 0xffffffff, maxMs = Infinity } = {}) {
    const rows = matrix.length;
    const cols = matrix[0].length;
    if (rows < 1 || cols < 1 || rows > 512 || cols > 512 ||
        !matrix.every(row => Array.isArray(row) && row.length === cols)) {
      throw new RangeError('Dimensiones inválidas para el arnés');
    }
    const sizes = [rows * cols * 8, rows * 4, 8, 4];
    const ptrs = [];
    const started = performance.now();
    let code;
    let assignment = null;
    let objective = null;
    let iterations = null;
    let computeMs;
    try {
      for (const size of sizes) {
        const ptr = wasm_alloc(size);
        if (!ptr) throw new Error(`wasm_alloc falló al reservar ${size} bytes`);
        ptrs.push(ptr);
      }
      // wasm_alloc may have grown linear memory. Always use its current buffer.
      const flat = new Float64Array(memory.buffer, ptrs[0], rows * cols);
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) flat[i * cols + j] = matrix[i][j];
      const deadline = Number.isFinite(maxMs) ? performance.now() + maxMs : Infinity;
      const computeStarted = performance.now();
      code = hungarian_solve(ptrs[0], rows, cols, ptrs[1], ptrs[2], ptrs[3], maxIterations, deadline);
      computeMs = performance.now() - computeStarted;
      if (code === 0) {
        // Construct fresh views in case the module grows memory in a future ABI.
        assignment = Array.from(new Int32Array(memory.buffer, ptrs[1], rows), x => x === -1 ? null : x);
        objective = new Float64Array(memory.buffer, ptrs[2], 1)[0];
      }
      iterations = new Uint32Array(memory.buffer, ptrs[3], 1)[0];
    } finally {
      for (let i = ptrs.length - 1; i >= 0; i--) wasm_free(ptrs[i]);
    }
    return { status: STATUS[code] ?? 'unknown', statusCode: code, assignment, objective, iterations,
      kernelMs: computeMs, fullCallMs: performance.now() - started,
      memoryBytes: memory.buffer.byteLength };
  }

  return { exports, solve };
}
