// The real sanitize-html, loaded by Node instead of Jest ("moduleNameMapper"
// in package.json): it requires an ES module, which Node can and Jest 29 cannot.
const { createRequire } = process.getBuiltinModule('module');
module.exports = createRequire(__filename)('sanitize-html');
