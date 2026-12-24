// @ts-check
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

/** Size budgets of the clean-code gate: a unit over them mixes responsibilities. */
const budgets = {
  'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
  'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
  complexity: ['error', 10],
  'max-depth': ['error', 3],
  'max-params': ['error', 4],
};

module.exports = tseslint.config(
  { ignores: ['dist/**', '**/_generated/**', 'compat/apps/**', 'compat/test-results/**', 'e2e/report/**', 'test-results/**', '**/node_modules/**', '.angular/**'] },
  {
    files: ['projects/**/*.ts'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended, ...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: __dirname } },
    rules: {
      ...budgets,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' }],
      'no-restricted-syntax': [
        'error',
        { selector: 'TSAsExpression > TSNeverKeyword', message: '`as never` hides the call from the compiler: type the reference instead.' },
      ],
    },
  },
  {
    // The secondary entry points have no tsconfig of their own: one covers the whole library.
    files: ['projects/ngx-convex/**/*.ts'],
    languageOptions: { parserOptions: { projectService: false, project: ['projects/ngx-convex/tsconfig.eslint.json'], tsconfigRootDir: __dirname } },
  },
  {
    // Tests read as scenarios: long bodies are the arrange/act/assert of one case.
    files: ['**/*.spec.ts', '**/test/**/*.ts'],
    rules: { 'max-lines-per-function': 'off', 'max-lines': 'off', '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    // Node programs and browser tests, outside the Angular projects.
    files: ['e2e/**/*.ts', 'compat/**/*.ts', 'playwright.config.ts'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { parserOptions: { projectService: false, project: ['e2e/tsconfig.json'], tsconfigRootDir: __dirname } },
    rules: { ...budgets, '@typescript-eslint/no-floating-promises': 'error', '@typescript-eslint/no-explicit-any': 'error' },
  },
  {
    // The template of the compat apps has no tsconfig here: each generated app compiles it.
    files: ['compat/template/**/*.ts', 'compat/ssr/template/**/*.ts'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { parserOptions: { project: false } },
    rules: { '@typescript-eslint/no-floating-promises': 'off' },
  },
  {
    files: ['scripts/**/*.mjs', 'projects/**/*.mts', '*.js'],
    extends: [eslint.configs.recommended],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly', fetch: 'readonly', Buffer: 'readonly' } },
    rules: budgets,
  },
  {
    files: ['*.js'],
    languageOptions: { sourceType: 'commonjs', globals: { require: 'readonly', module: 'writable', __dirname: 'readonly' } },
  },
  {
    // Scenarios: one long body per journey.
    files: ['e2e/**/*.spec.ts', 'compat/**/*.spec.ts', '**/*.test.mjs', '**/*.test.ts'],
    rules: { 'max-lines-per-function': 'off', 'max-lines': 'off' },
  },
  {
    files: ['projects/**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
  },
);
