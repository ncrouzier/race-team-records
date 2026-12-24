// Loads a file of ng/ for Node: Jest does not read TypeScript. (npm run
// build:ng checks the types.) Meant for files without Angular in them;
// for another, pass what stands for Angular's packages:
//   loadNg('site/data/stamps.ts', { '@angular/core': {...} })
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const NG = path.join(__dirname, '../../ng');

module.exports = function loadNg(file, stubs = {}) {
    const source = fs.readFileSync(path.join(NG, file), 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, experimentalDecorators: true }
    });
    const loaded = { exports: {} };
    const need = name => {
        if (Object.hasOwn(stubs, name)) return stubs[name];
        if (!name.startsWith('.')) return require(name);
        const at = path.join(path.dirname(file), name);
        // (the rules shared with the server are plain JavaScript, in app/ and config/)
        return name.endsWith('.js') ? require(path.join(NG, at)) : loadNg(at + '.ts', stubs);
    };
    new Function('module', 'exports', 'require', outputText)(loaded, loaded.exports, need);
    return loaded.exports;
};
