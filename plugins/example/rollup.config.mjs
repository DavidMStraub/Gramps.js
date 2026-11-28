import resolve from '@rollup/plugin-node-resolve'

// One self-contained ES module, Lit included
export default {
  input: 'src/plugin.js',
  output: {
    file: 'dist/plugin.js',
    format: 'es',
    inlineDynamicImports: true,
  },
  plugins: [resolve({exportConditions: ['browser']})],
}
