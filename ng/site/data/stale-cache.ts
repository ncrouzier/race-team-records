// One list that this browser keeps (the races, the members...): it answers at
// once from what is here, even when out of date, and replaces it in the
// background. The next page to ask gets the new copy.
//
// It knows nothing about where things are kept or fetched from; there is never
// more than one download, or one stamp check, in flight: whoever asks at the
// same time shares it.
//
// After this browser saves an edit, invalidate(): nothing is downloaded then,
// however many edits follow; the next to ask waits for the data as it is now,
// which is only downloaded if its stamp changed. Until then nothing is offered
// as held (cached(), peek()), so a page that can ask the server for less does.

export interface Entry<T> { stamp: string | null; data: T }

export interface CacheOptions<T> {
    // The server's current version stamp for this data
    readStamp: () => Promise<string | null>;
    // The copy kept in the browser, if any
    readStore: () => Promise<Entry<T> | null>;
    writeStore: (entry: Entry<T>) => Promise<unknown>;
    fetchFresh: () => Promise<T>;
    // Starts that way: an edit was made before the site was loaded again
    outOfDate?: boolean;
    // It no longer is
    onFresh?: () => void;
    onError?: (error: unknown) => void;
}

const textOf = (stamp: string | null | undefined) => stamp === null || stamp === undefined ? null : String(stamp);

export class StaleCache<T> {
    private memory: Entry<T> | null = null;                     // what it answers with
    private loading: Promise<Entry<T>> | null = null;           // the first answer
    private checking: Promise<unknown> | null = null;           // a stamp check in the background
    private gate: Promise<unknown> | null = null;               // more edits may follow: callers wait for it
    private outOfDate: boolean;                                 // this browser edited the data
    private refreshing: Promise<Entry<T>> | null = null;        // the catching up after that
    private refreshingFor = 0;                                  // ...and the edit it is for
    private edits = 0;                                          // so far: a catch-up from before the latest does not clear it
    private fetching: Promise<Entry<T>> | null = null;          // a download
    private fetchingStamp: string | null = null;                // ...and the stamp it is for
    private generation = 0;                                     // only the latest download may replace the data

    constructor(private readonly options: CacheOptions<T>) { this.outOfDate = !!options.outOfDate; }

    async get(): Promise<T> { return (await this.entry()).data; }

    // Whatever is held, at once (or, after an edit in this browser, the data as it is now)
    entry(): Promise<Entry<T>> {
        if (this.gate) {
            const gate = this.gate;
            return gate.then(() => {
                if (this.gate === gate) this.gate = null;
                return this.entry();
            });
        }
        if (this.outOfDate) return this.catchUpNow();
        if (this.memory) {
            this.revalidate();
            return Promise.resolve(this.memory);
        }
        if (this.loading) return this.loading;
        const loading = this.loading = this.readStored().then(stored => this.adopt(stored) || this.download(this.currentStamp()));
        const done = () => { this.loading = null; };
        loading.then(done, done);
        return loading;
    }

    // What is held or kept in the browser, or null; never downloads. Null too
    // while out of date after an edit.
    cached(): Promise<Entry<T> | null> {
        if (this.gate || this.outOfDate) return Promise.resolve(null);
        if (this.memory) {
            this.revalidate();
            return Promise.resolve(this.memory);
        }
        return this.loading ?? this.readStored().then(stored => this.adopt(stored));
    }

    // What is held in memory, without going anywhere for it
    peek(): Entry<T> | null { return this.outOfDate ? null : this.memory; }

    // This browser saved an edit. after: a promise to wait for first (more
    // edits may be on their way); callers asking meanwhile wait too.
    invalidate(after?: Promise<unknown>): void {
        this.edits++;
        this.outOfDate = true;
        this.gate = Promise.resolve(after);
    }

    private report(error: unknown): void { this.options.onError?.(error); }

    private async currentStamp(): Promise<string | null> {
        try {
            return await this.options.readStamp();
        } catch (error) {
            this.report(error);
            return null;
        }
    }

    private async readStored(): Promise<Entry<T> | null> {
        try {
            return await this.options.readStore();
        } catch (error) {
            this.report(error);
            return null;
        }
    }

    private async save(entry: Entry<T>): Promise<void> {
        try {
            await this.options.writeStore(entry);
        } catch (error) {
            this.report(error);
        }
    }

    // force: start over even when a download is already running (its stamp is
    // out of date); the running one's result is then thrown away
    private download(stampPromise: string | null | Promise<string | null>, force = false): Promise<Entry<T>> {
        if (this.fetching && !force) return this.fetching;
        const mine = ++this.generation;
        const job: Promise<Entry<T>> = Promise.resolve(stampPromise).then(async stamp => {
            if (mine === this.generation) this.fetchingStamp = textOf(stamp);
            const entry = { stamp: textOf(stamp), data: await this.options.fetchFresh() };
            if (mine !== this.generation) return this.fetching || this.memory || entry;
            this.memory = entry;
            void this.save(entry);
            return entry;
        });
        this.fetching = job;
        const done = () => { if (this.fetching === job) this.fetching = null; };
        job.then(done, done);
        return job;
    }

    // Given the server's stamp: downloads when what is held (or being
    // downloaded) is for another one. Resolves once the data is current.
    private catchUp(stamp: string | null): Promise<Entry<T> | null> {
        if (stamp === null || !this.memory) return Promise.resolve(this.memory);
        const text = textOf(stamp);
        if (text === (this.fetching ? this.fetchingStamp : this.memory.stamp)) return this.fetching || Promise.resolve(this.memory);
        return this.download(text, !!this.fetching);
    }

    // In the background, after answering with what is held
    private revalidate(): void {
        if (this.checking || this.fetching || this.gate || this.outOfDate) return;
        this.checking = this.currentStamp().then(stamp => {
            this.checking = null;
            return this.catchUp(stamp).catch(error => this.report(error));
        });
    }

    // A copy kept in the browser becomes the one held
    private adopt(stored: Entry<T> | null): Entry<T> | null {
        if (this.memory) return this.memory; // (a download finished meanwhile)
        if (!stored || stored.data === undefined) return null;
        this.memory = { stamp: textOf(stored.stamp), data: stored.data };
        this.revalidate();
        return this.memory;
    }

    // Out of date after an edit: check the stamp now, and download when it moved
    // (or when nothing is held). Every caller meanwhile shares it.
    private catchUpNow(): Promise<Entry<T>> {
        if (this.refreshing) {
            // One started before the latest save is not enough: wait for it, then catch up again
            const again = () => this.catchUpNow();
            return this.refreshingFor === this.edits ? this.refreshing : this.refreshing.then(again, again);
        }
        const edit = this.refreshingFor = this.edits;
        this.refreshing = (this.memory ? Promise.resolve(this.memory) : this.readStored().then(stored => this.adopt(stored)))
            .then(() => this.currentStamp())
            .then(stamp => !this.memory || stamp === null ? this.download(stamp, !!this.fetching) : this.catchUp(stamp))
            .then(entry => {
                this.refreshing = null;
                if (edit === this.edits) {
                    this.outOfDate = false;
                    this.options.onFresh?.();
                }
                return (entry || this.memory)!;
            }, error => {
                // Still out of date: the next to ask tries again. This one gets
                // what is held, if anything, rather than nothing.
                this.refreshing = null;
                this.report(error);
                if (this.memory) return this.memory;
                throw error;
            });
        return this.refreshing;
    }
}
