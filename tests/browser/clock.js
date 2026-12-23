// The day the browser tests take place, on the server and in the browser: the
// site shows birthdays, "last 30 days", this year's requirements... and must
// show the same on every run. Time still passes, from this moment on.
//
// June 2027: the year existing members are still on the old team standard
// (config/teamRequirements.js), so both standards are on screen.
const NOW = process.env.BROWSER_TESTS_NOW || '2027-06-15T15:00:00.000Z';

// Replaces Date in the global it runs in. Self-contained: it is also sent to
// the browser as text (fixtures.js).
function shiftClock(now) {
    const RealDate = globalThis.Date;
    const realNow = RealDate.now;   // libraries may reassign Date.now
    const offset = RealDate.parse(now) - realNow();
    const shiftedNow = () => realNow() + offset;
    // A stand-in rather than a subclass: same name, same prototype, so dates
    // made before and after are the same kind (Mongoose checks both)
    globalThis.Date = new Proxy(RealDate, {
        construct: (target, args) => args.length === 0 ? new target(shiftedNow()) : new target(...args),
        // Date() without new gives text
        apply: target => new target(shiftedNow()).toString(),
        get: (target, name) => name === 'now' ? shiftedNow : target[name]
    });
}

module.exports = { NOW, shiftClock };
