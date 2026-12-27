// Escapes a text typed by someone, to look for it as it is in a RegExp
module.exports = function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};
