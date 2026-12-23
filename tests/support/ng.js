// Loads a file of ng/ that has no Angular in it, for Node: Jest does not read
// TypeScript. (npm run build:ng checks the types.)
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

module.exports = function loadNg(file) {
    const source = fs.readFileSync(path.join(__dirname, '../../ng', file), 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
    const loaded = { exports: {} };
    const need = name => name.startsWith('.') ? loadNg(path.join(path.dirname(file), name + '.ts')) : require(name);
    new Function('module', 'exports', 'require', outputText)(loaded, loaded.exports, need);
    return loaded.exports;
};
