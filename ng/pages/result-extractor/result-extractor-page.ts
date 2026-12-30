import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DatePicker } from '../../shared/date-picker';
import { Day, midnight, today } from '../../shared/days';
import { Digits } from '../../shared/digits';
import { Mapping, Places, Row, RowOptions, Runner, Suggestion, fieldsOf, guessDistance, guessMapping, mapped, mappedFor, onTeam } from '../../shared/extraction';
import { timeText } from '../../shared/format';
import { PlaceSelect } from '../../shared/place-select';
import { RaceTypeSelect } from '../../shared/race-type-select';
import { RaceType, isOdd } from '../../shared/race-types';
import { distanceFrom, isTimed, shortened } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Api, Failure } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SeriesChoice, SeriesPicker } from '../results/forms/series-picker';
import { clockOf, hundredthsIn } from '../results/forms/values';
import { Bookmark } from './bookmark';
import {
    Extracted, Found, LINK_NEEDED, ResultSet, addressFor, dayOn, dayText, isNumber, isParkrun, loadedText, metersFrom, milesFrom, missingFrom,
    optionsFor, raceNameIn, raceSent, teamIn, withoutHeadings, withoutRepeats
} from './extractor';
import { extractTable } from './extract-table';
import { OpenedParkrun, ParkrunCheck } from './parkrun-check';

interface Table { headers: readonly string[]; rows: readonly Row[]; options: RowOptions }

const PLACE_KEYS = ['overallrank', 'overalltotal', 'genderrank', 'gendertotal', 'agerank', 'agetotal'] as const;
const FIRST_ROWS = 5;

const text = () => new FormControl('', { nonNullable: true });
const tick = (value = false) => new FormControl(value, { nonNullable: true });
const number = (value?: number | null) => new FormControl<number | null>(value ?? null);

// A result found, with the fields to correct it before it is saved
class Line {
    readonly form;
    constructor(readonly found: Found<Runner>) {
        const { hours, minutes, seconds, centiseconds } = clockOf(found.time);
        this.form = new FormGroup({
            selected: tick(true),
            miles: new FormControl(found.miles ? String(shortened(found.miles)) : '', { nonNullable: true }),
            clock: new FormGroup({ hours: number(hours), minutes: number(minutes), seconds: number(seconds), centiseconds: number(centiseconds) }),
            ranking: new FormGroup(Object.fromEntries(PLACE_KEYS.map(key => [key, number(found.ranking[key])])) as Record<typeof PLACE_KEYS[number], FormControl<number | null>>)
        });
    }
    get time(): number { return hundredthsIn(this.form.getRawValue().clock); }
    // The distance run, at a timed race: as read, unless it was corrected
    get distance() { const { miles } = this.form.controls; return distanceFrom({ miles: miles.dirty ? miles.value : this.found.miles }); }
    get ranking(): Places { return Object.fromEntries(Object.entries(this.form.getRawValue().ranking).filter(([, place]) => place)); }
}

// Admins: reads the page a race's results are on, finds the team in it, and
// saves the results picked
@Component({
    selector: 'app-result-extractor-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Bookmark, DatePicker, DatePipe, Digits, ParkrunCheck, PlaceSelect, RaceTypeSelect, ReactiveFormsModule, SeriesPicker, Tooltip],
    templateUrl: './result-extractor-page.html',
    styleUrl: './result-extractor-page.scss'
})
export class ResultExtractorPage {
    // ---- Where the results come from ----

    protected readonly parkruns = signal(false);
    // (made when first opened, then kept)
    protected readonly parkrunsSeen = signal(false);
    protected readonly url = signal('');
    protected readonly source = signal('');
    protected readonly canLoad = computed(() => !!this.source() || URL.canParse(this.url()));
    protected readonly choice = signal<{ pageTitle?: string; sets: ResultSet[] } | null>(null);

    // ---- The table and the race ----

    protected readonly table = signal<Table | null>(null);
    protected readonly firstRows = computed(() => this.table()!.rows.slice(0, FIRST_ROWS));
    protected readonly mapping = signal<Mapping>({});
    protected readonly hidden = signal<ReadonlySet<string>>(new Set());
    protected readonly fields = computed(() => fieldsOf(this.timed()));

    protected readonly race = new FormGroup({
        racename: text(), racedate: new FormControl<Day | null>(null), racetype: new FormControl<RaceType | null>(null), distanceName: text(), meters: text(), miles: text(),
        country: new FormControl<string | null>('USA'), state: new FormControl<string | null>(null),
        resultlink: text(), noResultLink: tick(), isRecordEligible: tick(true), clubRace: tick()
    });
    private readonly changes = toSignal(this.race.valueChanges);
    protected readonly values = computed(() => { this.changes(); return this.race.getRawValue(); });
    protected readonly date = computed(() => { const day = this.values().racedate; return day && midnight(day); });
    protected readonly missing = computed(() => missingFrom(this.values(), this.mapping()));
    protected readonly timed = computed(() => isTimed(this.values().racetype));
    protected readonly odd = computed(() => isOdd(this.values().racetype));
    protected readonly QUICK_STATES = ['MD', 'DC', 'VA', 'PA', 'DE'];

    protected readonly types = signal<readonly RaceType[]>([]);
    protected readonly suggestions = signal<Suggestion[]>([]);

    // Every member, past and present: a race of 2014 has the runners of 2014
    private readonly everyone = signal<readonly Runner[]>([]);
    protected readonly members: Promise<readonly Runner[]>;
    protected readonly teamThen = computed(() => onTeam(this.everyone(), this.date()));

    protected readonly seriesRace = computed(() => raceSent(this.values()));
    protected seriesChoice: SeriesChoice | null = null;
    // The box follows the series picked until the admin ticks or unticks it
    protected readonly clubSeries = signal(false);
    protected readonly clubTouched = signal(false);

    // ---- The results found ----

    protected readonly lines = signal<readonly Line[]>([]);
    private processed: { mapping: Mapping; duration?: number | null } | null = null;
    protected readonly saving = signal(0);
    protected readonly timeText = timeText;
    protected readonly places = [['overallrank', 'overalltotal'], ['genderrank', 'gendertotal'], ['agerank', 'agetotal']] as const;
    protected readonly clockParts = [{ name: 'hours', max: Infinity, after: ':' }, { name: 'minutes', max: 59, after: ':' }, { name: 'seconds', max: 59, after: '.' }, { name: 'centiseconds', max: 99, after: '' }];

    private readonly parkrunCheck = viewChild(ParkrunCheck);
    private readonly api = inject(Api);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly injector = inject(Injector);
    private readonly site = inject(SITE);

    constructor() {
        onlyFor(['admin']);
        const { country, state, meters, miles, noResultLink, resultlink, racetype } = this.race.controls;
        country.valueChanges.subscribe(code => {
            if (code === 'USA') state.enable();
            else state.reset({ value: null, disabled: true });
        });
        // One gives the other
        meters.valueChanges.subscribe(typed => { if (isNumber(typed) && Number(typed)) miles.setValue(milesFrom(typed), { emitEvent: false }); });
        miles.valueChanges.subscribe(typed => { if (isNumber(typed) && Number(typed)) meters.setValue(metersFrom(typed), { emitEvent: false }); });
        noResultLink.valueChanges.subscribe(none => {
            if (none) resultlink.reset({ value: '', disabled: true });
            else resultlink.enable();
        });

        // A timed race has the distances in one of the columns
        racetype.valueChanges.subscribe(type => {
            const table = this.table();
            if (table) this.mapping.update(mapping => mappedFor(isTimed(type), mapping, table.headers, table.rows));
        });

        // The results appear once nothing is missing, and go when something is.
        // A change to the race keeps them, with what was corrected in them: only
        // the columns decide which there are (and how long a timed race lasts).
        effect(() => {
            const ready = !!this.table() && !this.missing().length, mapping = this.mapping();
            const duration = this.values().racetype?.duration;
            untracked(() => {
                if (!ready) this.lines.set([]);
                else if (!this.lines().length || mapping !== this.processed?.mapping || duration !== this.processed?.duration) this.process();
            });
        });

        void this.api.get<RaceType[]>('racetypes', { sort: 'meters' }).then(types => this.types.set(types), error => this.site.reportError(error));
        this.members = this.api.get<Runner[]>('members', { 'filters[memberStatus]': 'all', sort: 'firstname lastname' });
        this.members.then(members => this.everyone.set(members), error => this.site.reportError(error));
    }

    protected toggleParkruns(): void {
        this.parkruns.update(open => !open);
        this.parkrunsSeen.set(true);
    }

    protected setToday(): void { this.race.controls.racedate.setValue(today()); }

    // A copy made by the bookmark replaces what is there: pasted onto an earlier
    // copy, the two run together and neither reads
    protected paste(event: ClipboardEvent): void {
        const pasted = event.clipboardData?.getData('text') ?? '';
        if (!/^\s*\{\s*"mcrrc/.test(pasted)) return;
        event.preventDefault();
        this.source.set(pasted);
    }

    protected async load(): Promise<void> {
        if (!this.canLoad()) return;
        this.suggestions.set([]);
        this.choice.set(null);
        try {
            const answer = await extractTable(this.api, this.source() ? { htmlSource: this.source() } : { url: this.url() });
            if (answer.success) this.show(answer);
            else if (answer.needsChoice && answer.resultSets?.length) this.choice.set({ pageTitle: answer.pageTitle, sets: answer.resultSets });
            else this.site.notify(false, 'Failed to load table data: ' + answer.error);
        } catch (failure) {
            this.site.notify(false, (failure as Error).message);
            this.table.set(null);
        }
    }

    // A RunSignUp result set picked from the list: its address, loaded
    protected pickSet({ id }: ResultSet): void {
        this.url.update(url => url.replace(/#.*$/, '').replace(/[?&]resultSetId=\d+/i, '') + '#resultSetId-' + id);
        void this.load();
    }

    protected openParkrun({ results, day, location }: OpenedParkrun): void {
        this.source.set('');
        this.url.set(results.resultUrl!);
        this.lines.set([]);
        this.race.patchValue({ racedate: day, country: location.country ?? 'USA', state: location.state ?? null });
        this.show(results);
        afterNextRender(() => this.element.querySelector('#rx-map-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), { injector: this.injector });
    }

    private show(answer: Extracted): void {
        const { headers, data, pageTitle, location, wholeField, sourceUrl, distance } = answer, pasted = !!this.source();
        const parkrun = isParkrun(answer, this.url(), pasted), { controls } = this.race, before = controls.racedate.value, day = dayOn(answer);
        const warn = (words: string) => this.site.notify(false, words);
        this.site.notify(true, loadedText(answer));

        // The page's own date, only where the admin gave none
        if (day && before && day !== before) warn('The results page says ' + dayText(day) + ', but the race date is set to ' + dayText(before) + '.');
        if (!day && !before) warn('The page gives no race date: set it to match the results to the team as it was that day.');
        // Rather than save a part of the race as if it were all of it
        if (answer.truncated) warn('Only ' + data.length + ' of the ' + answer.total + ' runners could be fetched.');
        if (answer.notes) warn(answer.notes);

        const rows = withoutHeadings(data), { address, known } = addressFor(answer, this.url(), pasted);
        // (pasted source from a site not known has no address to go by: the
        // names of its columns, then)
        const { mapping, repeated } = withoutRepeats(guessMapping(address, headers, pasted && !known));
        repeated.forEach(field => this.unmapped(field));
        this.hidden.set(new Set());
        this.mapping.set(mapping);
        this.table.set({ headers, rows, options: optionsFor(parkrun, wholeField) });
        this.suggestions.set(guessDistance(this.types(), { pageTitle, url: sourceUrl || this.url(), distance, headers, rows, mapping }));

        const link = answer.resultUrl || this.url();
        if (link) controls.noResultLink.setValue(false);
        // A new race: "club race" follows its series again
        this.clubTouched.set(false);
        this.race.patchValue({
            racetype: parkrun ? this.types().find(({ name, surface }) => name === '5k' && surface === 'road') ?? null : null,
            racedate: before ?? day, racename: raceNameIn(pageTitle) || controls.racename.value, resultlink: link, clubRace: this.clubSeries(),
            // Where the race was, when the site says: never over the admin's choice
            ...location?.state && !controls.state.value ? { country: location.country ?? 'USA', state: location.state } : {}
        });
    }

    // ---- The columns ----

    protected map(header: string, field: string): void {
        const other = Object.entries(this.mapping()).some(([name, had]) => name !== header && !!field && had === field);
        this.mapping.update(mapping => mapped(mapping, header, field || null));
        if (other) this.unmapped(field);
    }
    private unmapped(field: string): void { this.site.notify(false, 'Field "' + field + '" was unmapped from previous column'); }
    protected hide(header: string): void { this.hidden.update(hidden => new Set([...hidden, header])); }
    protected showAll(): void { this.hidden.set(new Set()); }

    // ---- The race ----

    protected surfaceClass({ surface }: RaceType): string { return surface.replace(/ /g, '') + '-col'; }
    protected applied({ racetype }: Suggestion): boolean { return this.values().racetype?._id === racetype._id; }

    // For an "Odd ... distance", with the length measured
    protected apply({ racetype, miles }: Suggestion): void {
        this.race.controls.racetype.setValue(racetype);
        if (!miles) return;
        this.race.controls.miles.setValue(String(miles));
        if (!this.values().distanceName) this.race.controls.distanceName.setValue(miles + ' miles');
    }

    protected goTo(state: string): void { this.race.patchValue({ country: 'USA', state }); }

    protected club(club: boolean): void {
        this.clubSeries.set(club);
        if (!this.clubTouched()) this.race.controls.clubRace.setValue(club);
    }

    // ---- The results ----

    protected process(): void {
        const { rows, options } = this.table()!, { racedate: day, racetype } = this.race.getRawValue();
        this.processed = { mapping: this.mapping(), duration: racetype?.duration };
        this.lines.set(day ? teamIn(rows, this.mapping(), this.everyone(), day, { ...options, duration: racetype?.duration }).map(found => new Line(found)) : []);
    }

    protected select(selected: boolean): void { this.lines().forEach(({ form }) => form.controls.selected.setValue(selected)); }
    protected anySelected(): boolean { return this.lines().some(({ form }) => form.controls.selected.value); }

    protected async save(): Promise<void> {
        const { resultlink, noResultLink, isRecordEligible } = this.values(), race = raceSent(this.values());
        const selected = this.lines().filter(({ form }) => form.controls.selected.value), without = this.timed() && selected.find(({ distance }) => !distance);
        if (without) return this.site.notify(false, 'Enter how far ' + without.found.member.firstname + ' ' + without.found.member.lastname + ' ran');
        const results = selected
            .map(({ found, time, distance, ranking }) => ({ members: [found.member], time, ...this.timed() ? distance : {}, ranking, race, resultlink: resultlink.trim(), isRecordEligible }));
        if (!results.length) return this.site.notify(false, 'Please select at least one result to save');
        if (!noResultLink && !resultlink.trim()) return this.site.notify(false, LINK_NEEDED);
        this.saving.set(results.length);
        try {
            const answer = await this.api.post<{ success: boolean; createdCount: number; message?: string }>('results/bulk', { results, race, seriesChoice: this.seriesChoice });
            if (!answer.success) return this.site.notify(false, answer.message || 'Bulk save failed');
            // Those saved already are skipped: none saved at all is worth a
            // warning, not a green tick
            this.site.notify(answer.createdCount > 0, answer.message || answer.createdCount + ' results saved successfully!');
            this.site.track('results_import', { count: results.length });
            this.parkrunCheck()?.added(resultlink.trim());
            this.lines.set([]);
        } catch (failure) {
            const { error, details } = ((failure as Failure).data ?? {}) as { error?: string; details?: string };
            this.site.notify(false, error || details || 'Failed to save results');
        } finally {
            this.saving.set(0);
        }
    }

    protected debug({ found, time, ranking }: Line): void { console.log('Debug Result:', { ...found, time, ranking }); }
}
