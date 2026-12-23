// Where a "returnTo" may send someone after logging in or out: a path on this
// site only. The value comes from the address bar, so a link could carry any.
// Shared by the server and the pages (scripts/build-js.mjs).
//
// Refused, besides full addresses: "//host", and "/\host" or "/<tab>/host",
// which browsers read as "//host".

var returnPath = {
    isSafe: function (path) {
        // eslint-disable-next-line no-control-regex
        return typeof path === 'string' && /^\/(?!\/)[^\\\x00-\x1f\x7f]*$/.test(path);
    }
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = returnPath;
}
