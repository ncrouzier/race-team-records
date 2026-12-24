// Mistakes in what runs without a build: the server, the scripts and the tests.
// The pages (ng/) are TypeScript: their build checks them.
const known = names => Object.fromEntries(names.split(' ').map(name => [name, 'readonly']));
const node = 'process console Buffer global setTimeout clearTimeout setInterval clearInterval setImmediate URL URLSearchParams fetch AbortController AbortSignal TextDecoder TextEncoder Headers Response FormData Blob performance structuredClone';
const rules = { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error' };

export default [
    { ignores: ['node_modules/', 'public/', 'ng/', 'src/', 'uploads/', 'backups-local/', '.angular/', 'tests/browser/output*/', 'tests/browser/report*/'] },
    {
        files: ['**/*.js'],
        languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: known('require module exports __dirname __filename ' + node) },
        rules
    },
    { files: ['**/*.mjs'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: known(node) }, rules },
    // (the browser tests also run code in the page)
    { files: ['tests/**/*.js'], languageOptions: { globals: known('jest describe test expect beforeAll afterAll beforeEach afterEach window document location localStorage indexedDB navigator getComputedStyle Element Event KeyboardEvent MouseEvent PopStateEvent dispatchEvent transport requestAnimationFrame history') }, rules }
];
