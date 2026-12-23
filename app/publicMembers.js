// What a visitor who is not logged in may ask of GET /api/members: anything
// but the team requirement stats, whole or in part.

const PRIVATE = 'teamRequirementStats';

function isPrivate(field) {
    const name = field.replace(/^[+-]/, '');
    return name === PRIVATE || name.indexOf(PRIVATE + '.') === 0;
}

// The fields to select ('firstname', '-bio', '+profileThumb'), without the
// private one. A list of fields to include cannot also exclude one (MongoDB
// rejects the mix), so there it is only left out; and when nothing else was
// asked for, only the id is sent: an empty selection would mean every field.
function publicSelect(parts) {
    const isInclusion = parts.some(part => part[0] !== '-' && part[0] !== '+');
    const allowed = parts.filter(part => !isPrivate(part));
    if (!isInclusion) return allowed.concat('-' + PRIVATE);
    return allowed.some(part => part[0] !== '-' && part[0] !== '+') ? allowed : ['_id'];
}

// The sort asked for, or none when it is by the private field: the order
// would tell who is ahead of whom
function publicSort(sort) {
    return sort && JSON.stringify(sort).indexOf(PRIVATE) !== -1 ? undefined : sort;
}

module.exports = { publicSelect, publicSort };
