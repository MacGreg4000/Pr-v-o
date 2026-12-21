import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'scripts/**', 'volumes/**', '**/test-results/**'] },
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/triple-slash-reference': 'off', '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }] } },
);
