import angular from 'angular-eslint';
import tseslint from 'typescript-eslint';

// Mistakes in what runs without a build: the server, the scripts and the tests.
const known = names => Object.fromEntries(names.split(' ').map(name => [name, 'readonly']));
const node = 'process console Buffer global setTimeout clearTimeout setInterval clearInterval setImmediate URL URLSearchParams fetch AbortController AbortSignal TextDecoder TextEncoder Headers Response FormData Blob performance structuredClone';
const rules = { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error', 'no-var': 'error' };

// The pages (ng/): the build checks their types; here, what Angular recommends,
// what a keyboard or a screen reader needs, and promises nobody waits for.
// What was there before these checks is counted per file in
// eslint-suppressions.json: only more of it is an error (docs/ANGULAR_MIGRATION.md).
const only = (files, configs) => configs.map(config => ({ ...config, files }));
const pages = [
    ...only(['ng/**/*.ts'], [...tseslint.configs.recommended, ...angular.configs.tsRecommended]),
    {
        files: ['ng/**/*.ts'],
        processor: angular.processInlineTemplates,
        languageOptions: { parserOptions: { project: ['./ng/tsconfig.json', './ng/forms/tsconfig.json'], tsconfigRootDir: import.meta.dirname } },
        rules: {
            '@typescript-eslint/no-floating-promises': 'error',
            '@typescript-eslint/no-misused-promises': 'error',
            '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
            '@angular-eslint/no-async-lifecycle-method': 'error',
            '@angular-eslint/no-uncalled-signals': 'error',
            '@angular-eslint/prefer-host-metadata-property': 'error',
            '@angular-eslint/prefer-signals': 'error'
        }
    },
    // (plain JavaScript that the pages use: each says what type it is)
    { files: ['ng/shared-code.d.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
    // (the templates in .ts files too)
    ...only(['ng/**/*.html'], [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility]),
    // (its links get their address from menuLink, which these two do not know)
    { files: ['ng/frame/phone-menu.html'], rules: { '@angular-eslint/template/click-events-have-key-events': 'off', '@angular-eslint/template/interactive-supports-focus': 'off' } },
    // (!= null: neither null nor undefined)
    { files: ['ng/**/*.html'], rules: { '@angular-eslint/template/eqeqeq': ['error', { allowNullOrUndefined: true }] } }
];

export default [
    { ignores: ['node_modules/', 'public/', 'uploads/', 'backups-local/', '.angular/', 'tests/browser/output*/', 'tests/browser/report*/'] },
    {
        files: ['**/*.js'],
        languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: known('require module exports __dirname __filename ' + node) },
        rules
    },
    // The server: nothing declared and then never used
    { files: ['server.js', 'app/**/*.js', 'config/**/*.js'], rules: { 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }], 'no-empty': 'error' } },
    { files: ['**/*.mjs'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: known(node) }, rules },
    // (the browser tests also run code in the page)
    { files: ['tests/**/*.js'], languageOptions: { globals: known('jest describe test expect beforeAll afterAll beforeEach afterEach window document location localStorage indexedDB navigator getComputedStyle Element Event KeyboardEvent MouseEvent PopStateEvent dispatchEvent transport requestAnimationFrame history') }, rules },
    ...pages
];
