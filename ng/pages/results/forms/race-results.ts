import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Day, midnight } from '../../../shared/days';
import { Digits } from '../../../shared/digits';
import { Mapping, Places, Row, RowOptions, Runner, fieldsFor, guessMapping, mapped, mappedFor, onTeam } from '../../../shared/extraction';
import { Ranking, timeText } from '../../../shared/format';
import { RaceType } from '../../../shared/race-types';
import { bestFirst, distanceFrom, isTimed, milesText, shortened } from '../../../shared/timed';
import { Tooltip } from '../../../shared/tooltip';
import { Api } from '../../../site/api';
import { SITE } from '../../../site/site';
import { Addition, Change, Proposal, proposalsFor } from './proposals';
import { Clock, NO_CLOCK, clockOf, hundredthsIn, unlessSame } from './values';

interface Stored {
    // None until it is saved
    _id?: string;
    members: { _id: string; firstname: string; lastname: string }[];
    time: number;
    // At a timed race
    miles?: number | null; meters?: number | null;
    ranking?: Places | null; resultlink?: string | null; isRecordEligible?: boolean;
    legs?: unknown; comments?: string; customOptions?: unknown; achievements?: unknown;
}
// What POST /api/extract-table answers (app/routes.js)
interface Extracted {
    success: boolean; error?: string; source?: string;
    headers?: string[]; data?: Row[]; tables?: { index: number; label: string; rows: number; columns: number }[];
}
interface Table { headers: readonly string[]; rows: readonly Row[]; mapping: Mapping; options: RowOptions }

const PLACE_KEYS = ['agerank', 'agetotal', 'genderrank', 'gendertotal', 'overallrank', 'overalltotal'] as const;
const number = (value: number | null | undefined) => new FormControl<number | null>(value ?? null);
const FAILED = 'Failed to load the results table';
const some = (count: number, what: string) => count + ' ' + what + (count === 1 ? '' : 's');

// One line of the table: the result as it was, and the fields to change it
class Line {
    readonly form: FormGroup<{ miles: FormControl<string | number | null>; clock: FormGroup<Record<keyof Clock, FormControl<number | null>>>; ranking: FormGroup<Record<typeof PLACE_KEYS[number], FormControl<number | null>>>; resultlink: FormControl<string> }>;

    // from: the race's distance, which its results start from when it becomes a timed one (app/raceRoutes.js)
    constructor(public result: Stored, from: number | null = null) {
        const { hours, minutes, seconds, centiseconds } = result.time ? clockOf(result.time) : NO_CLOCK, places = result.ranking ?? {};
        const miles = result.miles || from;
        this.form = new FormGroup({
            miles: new FormControl<string | number | null>(miles ? shortened(miles) : null),
            clock: new FormGroup({ hours: number(hours), minutes: number(minutes), seconds: number(seconds), centiseconds: number(centiseconds) }),
            ranking: new FormGroup({
                agerank: number(places.agerank), agetotal: number(places.agetotal), genderrank: number(places.genderrank), gendertotal: number(places.gendertotal),
                overallrank: number(places.overallrank), overalltotal: number(places.overalltotal)
            }),
            resultlink: new FormControl(result.resultlink ?? '', { nonNullable: true })
        });
    }

    get isNew(): boolean { return !this.result._id; }
    get time(): number { return this.form.controls.clock.dirty ? hundredthsIn(this.form.controls.clock.getRawValue()) : this.result.time; }
    get distance(): Pick<Stored, 'miles' | 'meters'> {
        const { miles } = this.form.controls;
        return miles.dirty && distanceFrom({ miles: miles.value }) || { miles: this.result.miles, meters: this.result.meters };
    }
    get now(): Stored {
        const { ranking, resultlink } = this.form.getRawValue();
        const places = Object.fromEntries(PLACE_KEYS.map(key => [key, unlessSame(ranking[key], this.result.ranking?.[key], null)]));
        return {
            ...this.result, time: this.time, ...this.distance, resultlink: unlessSame(resultlink.trim(), this.result.resultlink, ''),
            ranking: this.result.ranking || this.form.controls.ranking.dirty ? { ...this.result.ranking, ...places } as Places : this.result.ranking
        };
    }
}

// In the race form: the results of the race, to change side by side. They can
// be read from the page the race's results are on: what it says of the team's
// runners is compared with what the site has, and the differences offered as
// changes. Nothing is saved here: the race form asks for changes().
@Component({
    selector: 'app-race-results',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Digits, ReactiveFormsModule, Tooltip],
    templateUrl: './race-results.html',
    styleUrl: './race-results.scss'
})
export class RaceResults implements OnInit {
    readonly raceId = input.required<string>();
    readonly day = input.required<Day | null>();
    // The one chosen in the form, and the stored one
    readonly racetype = input<RaceType | null>(null);
    readonly was = input<RaceType | null>(null);
    protected readonly timed = computed(() => isTimed(this.racetype()));

    protected readonly shown = signal(false);
    protected readonly loading = signal(true);
    protected readonly lines = signal<readonly Line[]>([]);
    // Changed other than by typing
    private applied = false;

    private readonly everyone = signal<readonly Runner[]>([]);
    protected readonly date = computed(() => { const day = this.day(); return day && midnight(day); });
    // A race of 2014 has the runners of 2014
    protected readonly teamThen = computed(() => onTeam(this.everyone(), this.date()));

    protected readonly url = signal('');
    protected readonly source = signal('');
    protected readonly pasting = signal(false);
    protected readonly reading = signal(false);
    protected readonly error = signal('');
    protected readonly tables = signal<NonNullable<Extracted['tables']>>([]);
    protected readonly tableIndex = signal<number | null>(null);
    // Kept, to try another column without reading the page again
    protected readonly table = signal<Table | null>(null);
    protected readonly mapping = signal(false);
    protected readonly proposals = signal<Proposal<Line>[]>([]);
    protected readonly additions = signal<Addition<Runner>[]>([]);

    protected readonly timeText = timeText;
    protected readonly milesText = milesText;
    protected readonly some = some;
    protected readonly places: { rank: keyof Ranking; total: keyof Ranking }[] =
        [{ rank: 'agerank', total: 'agetotal' }, { rank: 'genderrank', total: 'gendertotal' }, { rank: 'overallrank', total: 'overalltotal' }];
    protected readonly clockParts: { name: keyof Clock; max: number; after: string }[] =
        [{ name: 'hours', max: Infinity, after: ':' }, { name: 'minutes', max: 59, after: ':' }, { name: 'seconds', max: 59, after: '.' }, { name: 'centiseconds', max: 99, after: '' }];

    private readonly api = inject(Api);
    private readonly site = inject(SITE);

    ngOnInit(): void {
        void this.api.get<Stored[]>('results', { filters: { raceid: this.raceId() } })
            .then(results => this.lines.set(this.byTime(results.map(result => new Line(result, Number(this.was()?.miles) || null)))), error => this.site.reportError(error))
            .finally(() => this.loading.set(false));
        void this.api.get<Runner[]>('members', { 'filters[memberStatus]': 'all', sort: 'firstname lastname' })
            .then(members => this.everyone.set(members), error => this.site.reportError(error));
    }

    // For the race form to save: results changed, and new ones
    changes(): { changed: object[]; added: object[] } {
        const modified = this.applied || this.lines().some(({ form }) => form.dirty);
        const stored = this.lines().filter(({ isNew }) => !isNew).map(({ now }) => now), added = this.lines().filter(({ isNew }) => isNew).map(({ now }) => now);
        return {
            changed: modified ? stored.map(({ _id, time, miles, meters, ranking, members, legs, comments, resultlink, isRecordEligible, customOptions, achievements }) =>
                ({ _id, time, miles, meters, ranking, members, legs, comments, resultlink, isRecordEligible, customOptions, achievements })) : [],
            added: added.map(({ time, miles, meters, ranking, members, resultlink }) => ({ time, miles, meters, ranking, members, legs: [], comments: '', resultlink: resultlink || '', isRecordEligible: true }))
        };
    }

    protected remove(line: Line): void { this.lines.update(lines => lines.filter(one => one !== line)); }
    private byTime(lines: Line[]): Line[] {
        const type = this.racetype(), best = bestFirst(type);
        return lines.sort((a, b) => isTimed(type) ? best(a.now, b.now) : (a.time || 0) - (b.time || 0));
    }

    // ---- Reading a results page ----

    // From the link, or from what was pasted, for the sites that refuse us
    protected async read(pasted: boolean, tableIndex?: number): Promise<void> {
        const url = this.url().trim(), htmlSource = this.source().trim();
        if (pasted ? !htmlSource : !url) return;
        this.reading.set(true);
        this.error.set('');
        this.proposals.set([]);
        this.additions.set([]);
        try {
            const answer = await this.api.post<Extracted>('extract-table', pasted ? { htmlSource, tableIndex } : { url, tableIndex });
            if (answer.success) this.receive(answer, url); else this.error.set(answer.error || FAILED);
        } catch (failure) {
            this.error.set((failure as { data?: { error?: string } } | null)?.data?.error || FAILED);
        }
        this.reading.set(false);
    }
    // Another of the tables on that page
    protected async useTable(index: number): Promise<void> {
        this.tableIndex.set(index);
        await this.read(!!this.source().trim(), index);
    }

    private receive({ headers = [], data = [], tables = [], source }: Extracted, url: string): void {
        const isParkrun = url.includes('parkrun.') || source === 'parkrun';
        this.tables.set(tables);
        this.table.set({
            headers, rows: data, mapping: mappedFor(this.timed(), guessMapping(isParkrun ? 'parkrun.' : url, headers, true), headers, data),
            options: { stripPersonalBest: isParkrun, stripDigitsFromGender: isParkrun }
        });
        this.compare();
        if (this.proposals().length || this.additions().length) return;
        // Most often a column was taken for another
        this.mapping.set(true);
        this.site.notify(true, 'Nothing matched — check the column mapping below');
    }

    protected fieldsFor(header: string) { return fieldsFor(this.table()!.mapping, header, this.timed()); }
    protected example(header: string): unknown { return this.table()!.rows.find(row => row[header])?.[header] ?? ''; }
    protected map(header: string, field: string): void {
        this.table.update(table => table && { ...table, mapping: mapped(table.mapping, header, field || null) });
        this.compare();
    }

    private compare(): void {
        const { rows, mapping, options } = this.table()!, known = this.lines().map(line => ({ ...line.now, line }));
        const { proposals, additions } = proposalsFor(rows, mapping, { ...options, duration: this.racetype()?.duration }, this.teamThen().length ? this.teamThen() : this.everyone(), known);
        this.proposals.set(proposals.map(({ result, ...proposal }) => ({ ...proposal, result: result.line })));
        this.additions.set(additions);
    }

    // ---- What it would change ----

    protected edits(): number { return this.proposals().reduce((count, { changes }) => count + changes.filter(({ apply }) => apply).length, 0); }
    protected news(): number { return this.additions().filter(({ add }) => add).length; }
    protected valueText({ key }: Change, value: number | null | undefined): string { return key === 'time' ? timeText(value ?? 0) : key === 'miles' ? milesText(value ?? 0) : String(value); }

    protected tickAll(tick: boolean): void {
        for (const { changes } of this.proposals()) for (const change of changes) change.apply = tick;
        for (const addition of this.additions()) addition.add = tick;
    }

    // Into the table, to look at once more before the race is saved
    protected apply(): void {
        const resultlink = this.url().trim(), edits = this.edits(), news = this.news();
        const changed = new Map(this.proposals().map(({ result: line, changes }): [Line, Line] => {
            const now = line.now, ticked = Object.fromEntries(changes.filter(({ apply }) => apply).map(({ key, scraped }) => [key, scraped]));
            const { time = now.time, miles, ...places } = ticked;
            // The page it came from, for the next admin to check
            return [line, new Line({ ...now, time, ...distanceFrom({ miles }), ranking: Object.keys(places).length ? { ...now.ranking, ...places } : now.ranking, resultlink: now.resultlink || resultlink || now.resultlink })];
        }));
        if (edits || news) this.applied = true;
        const added = this.additions().filter(({ add }) => add).map(({ member, time, miles, ranking }) => new Line({ members: [member], time, ...distanceFrom({ miles }), ranking: { ...ranking }, resultlink }));
        const lines = [...this.lines().map(line => changed.get(line) ?? line), ...added];
        this.lines.set(news ? this.byTime(lines) : lines);
        this.proposals.set([]);
        this.additions.set([]);
        const done = [...edits ? [some(edits, 'change')] : [], ...news ? [some(news, 'new result')] : []].join(' and ');
        this.site.notify(true, (done || 'Nothing') + ' applied — save the race to keep them');
    }

    protected discard(): void {
        this.proposals.set([]);
        this.additions.set([]);
        this.table.set(null);
        this.tables.set([]);
        this.mapping.set(false);
    }
}
