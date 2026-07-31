import eslint from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: ['android/**', 'dist/**', 'ios/**', 'node_modules/**'],
  },
  {
    ...eslint.configs.recommended,
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      curly: ['error', 'all'],
      'no-async-promise-executor': 'error',
      'no-irregular-whitespace': 'error',
      'no-prototype-builtins': 'error',
      'no-unexpected-multiline': 'error',
    },
  },
  {
    files: ['src/**/*.test.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
];
