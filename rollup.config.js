import resolve from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';

// El cliente de worker_threads solo existe en Node. Se deja como import dinámico
// EXTERNO: en el navegador nunca se ejecuta (submitSolverTask lo protege con una
// comprobación de Node) y así el bundle no arrastra imports `node:*` estáticos
// ni se parte en varios chunks.
const isNodeOnly = id => id.startsWith('node:') || /node-solver-worker-client\.js$/.test(id);

export default {
    input: 'src/index.js',
    external: isNodeOnly,
    output: {
        file: 'dist/adaptive-solver-core.min.js',
        format: 'es',
        sourcemap: true
    },
    plugins: [resolve(), terser()]
};
