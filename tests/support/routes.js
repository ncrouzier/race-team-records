// The server's requests (app/routes.js and the files it loads) on a test
// server, logged in as the user each test gives. The database calls a request
// makes are for the test to stub.
const express = require('express');
const mongoose = require('mongoose');
const service = require('../../app/service');

const id = () => new mongoose.Types.ObjectId();
const account = role => ({ _id: id(), username: role, role });

// Call once, from beforeAll
async function start() {
    let user = null;
    const app = express();
    require('../../app/asyncErrors')(app);
    app.use(express.json());
    app.use((req, res, next) => {
        req.user = user;
        req.isAuthenticated = () => !!user;
        next();
    });
    // Looked up once as the routes load
    jest.spyOn(require('../../app/models/systeminfo'), 'findOne').mockResolvedValue({});
    await require('../../app/routes')(app, null, {});
    const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    const base = 'http://127.0.0.1:' + server.address().port;
    return {
        // The user the next requests come from; null for a visitor
        as(someone) { user = someone; },
        async send(method, path, body) {
            const res = await fetch(base + path, {
                method, redirect: 'manual', headers: { 'content-type': 'application/json' },
                body: body && JSON.stringify(body), signal: AbortSignal.timeout(3000)
            });
            const text = await res.text();
            let json = null;
            try { json = JSON.parse(text); } catch (e) { /* plain text */ }
            return { status: res.status, text, json };
        },
        stop: () => new Promise(resolve => server.close(resolve))
    };
}

// What every request does on the side, and the errors tests cause. From beforeEach
function quiet() {
    jest.spyOn(service, 'getCachedSystemInfo').mockResolvedValue(null);
    jest.spyOn(service, 'logActivity').mockResolvedValue(null);
    jest.spyOn(require('../../app/models/user'), 'updateOne').mockReturnValue({ exec: () => {} });
    jest.spyOn(console, 'error').mockImplementation(() => {});
}

module.exports = { start, quiet, id, account };
