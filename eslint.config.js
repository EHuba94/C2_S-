import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'test-results/**'] },
  ...tseslint.configs.recommended,
  { files: ['apps/web/**/*.tsx'], ...reactHooks.configs.flat.recommended },
  {
    // The core package must stay free of browser, server and UI code.
    files: ['packages/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['react*', 'maplibre*', 'fastify*', 'node:*', '@c2/web*', '@c2/server*'] },
      ],
    },
  },
  prettier,
);
