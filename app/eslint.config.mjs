import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { ignores: ['out/**', 'dist/**', 'node_modules/**', 'src/renderer/src/validate/validators.generated.mjs'] },
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  // Plain-JS dev scripts under tools/ run in Node (CDP probes use Node's
  // global fetch/WebSocket), not in the browser or through tsc.
  {
    files: ['tools/**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.node },
  },
  // electron-builder loads afterPack hooks with require(), so they stay CommonJS.
  {
    files: ['tools/**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
