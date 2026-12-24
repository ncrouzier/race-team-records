const express = require('express');
const catchAsyncErrors = require('../app/asyncErrors');

// An app with the wrapper, listening on a free port, and fetch against it
async function serve(setup) {
    const app = express();
    catchAsyncErrors(app);
    app.set('answer', 42);
    setup(app);
    const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    const base = 'http://127.0.0.1:' + server.address().port;
    return { app, server, get: path => fetch(base + path) };
}

describe('catchAsyncErrors', () => {
    let env;
    afterEach(() => env && env.server.close());

    test('an async route that throws answers 500 instead of crashing', async () => {
        env = await serve(app => {
            app.get('/boom', async () => { JSON.parse('notjson'); });
            app.get('/ok', (req, res) => res.send('still here'));
        });
        expect((await env.get('/boom')).status).toBe(500);
        expect(await (await env.get('/ok')).text()).toBe('still here');
    });

    test('a rejection after an await is caught too', async () => {
        env = await serve(app => {
            app.post('/later', async () => { await Promise.resolve(); throw new Error('later'); });
        });
        const res = await fetch(env.server.address && ('http://127.0.0.1:' + env.server.address().port + '/later'), { method: 'POST' });
        expect(res.status).toBe(500);
    });

    test('middleware chains and ordinary handlers work as before', async () => {
        env = await serve(app => {
            const mark = (req, res, next) => { req.marked = true; next(); };
            app.get('/chain', mark, async (req, res) => { res.json({ marked: req.marked }); });
        });
        expect(await (await env.get('/chain')).json()).toEqual({ marked: true });
    });

    test('an error after the response has started is logged, not answered', async () => {
        const log = jest.spyOn(console, 'error').mockImplementation(() => {});
        try {
            env = await serve(app => {
                // Like the /api send override in app/routes.js: res.send
                // marks the response started, and sends after an await
                app.use((req, res, next) => {
                    const send = res.send;
                    res.send = function (data) {
                        res.locals.responseStarted = true;
                        setTimeout(() => send.call(this, data), 20);
                    };
                    next();
                });
                app.get('/sent-then-throws', async (req, res) => { res.send('answered'); undefinedVariable.x; }); // eslint-disable-line no-undef
                app.get('/ok', (req, res) => res.send('still here'));
            });
            const res = await env.get('/sent-then-throws');
            expect(res.status).toBe(200);
            expect(await res.text()).toBe('answered');
            await new Promise(resolve => setTimeout(resolve, 50));
            expect(await (await env.get('/ok')).text()).toBe('still here');
            expect(log).toHaveBeenCalledWith('Error in GET /sent-then-throws:', expect.any(ReferenceError));
        } finally {
            log.mockRestore();
        }
    });

    test('app.get(setting) still reads a setting', async () => {
        env = await serve(() => {});
        expect(env.app.get('answer')).toBe(42);
    });
});
