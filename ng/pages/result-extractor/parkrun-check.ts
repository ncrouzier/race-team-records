import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DatePicker } from '../../shared/date-picker';
import { Day, dayOf } from '../../shared/days';
import { Runner, guessMapping } from '../../shared/extraction';
import { timeText } from '../../shared/format';
import { Tooltip } from '../../shared/tooltip';
import { Api, Failure, reason } from '../../site/api';
import { SITE } from '../../site/site';
import { Extracted, optionsFor, teamIn } from './extractor';

// A parkrun's results: its latest, or those of a day
interface Event extends Extracted { noEvent?: boolean; requests?: number; eventNumber?: number; alreadyAdded?: boolean }
export interface OpenedParkrun { results: Extracted; day: Day | null; location: { country?: string | null; state?: string | null } }

interface Parkrun {
    name: string; runs: number; latestUrl?: string | null; location?: OpenedParkrun['location'] | null;
    lastEvent?: { eventNumber: number } | null; lastDate?: string;
}
interface Checked { status: 'idle' | 'nolink' | 'checking' | 'noevent' | 'error' | 'added' | 'none' | 'found'; error?: string; requests?: number; via?: string; results?: Event; found?: { name: string; time: number }[] }
type Line = Parkrun & Checked;

const DAYS_A_MONTH = 30;

// The parkruns the team runs most, or ran lately (app/parkrunCheck.js): for
// each, its results of the latest event or of a day picked, fetched when asked,
// and the team members in them. (opened) gives one to the extractor, as if its
// address had been entered.
@Component({
    selector: 'app-parkrun-check',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePicker, DatePipe, ReactiveFormsModule, Tooltip],
    templateUrl: './parkrun-check.html',
    styleUrl: './parkrun-check.scss'
})
export class ParkrunCheck {
    // Everyone, past members too; empty until they are here
    readonly members = input.required<Promise<readonly Runner[]>>();
    readonly opened = output<OpenedParkrun>();

    protected readonly loading = signal(true);
    protected readonly error = signal('');
    protected readonly rule = signal<{ minRuns: number; recentDays: number } | null>(null);
    protected readonly recentMonths = computed(() => Math.round(this.rule()!.recentDays / DAYS_A_MONTH));
    protected readonly lines = signal<readonly Line[]>([]);
    protected readonly day = new FormControl<Day | null>(null);
    // The day the lines were checked for
    protected readonly checkedDay = signal<Day | null>(null);
    protected readonly running = signal(false);
    // Pages fetched from parkrun by "Check all"
    protected readonly allRequests = signal<number | null>(null);
    protected readonly current = signal<string | null>(null);
    protected readonly timeText = timeText;

    private readonly api = inject(Api);
    private readonly site = inject(SITE);

    constructor() {
        // Another day: what was checked was for the one before
        this.day.valueChanges.subscribe(day => {
            if (day === this.checkedDay()) return;
            this.checkedDay.set(day);
            this.lines.update(lines => lines.map(line => line.status === 'checking' ? line : this.unchecked(line)));
            this.allRequests.set(null);
        });
        void this.load();
    }

    // Its results were saved
    added(link: string): void {
        const line = this.lines().find(({ name }) => name === this.current());
        if (line?.results?.resultUrl === link) this.change(line.name, { status: 'added' });
    }

    protected async check({ name, latestUrl }: Line): Promise<void> {
        const day = this.checkedDay();
        this.change(name, { status: 'checking', error: undefined, requests: undefined, via: undefined });
        try {
            const [event, members] = await Promise.all([this.api.post<Event>('parkrun-check/latest', day ? { url: latestUrl, date: day } : { url: latestUrl }), this.members()]);
            const { requests, fetchedVia: via } = event;
            if (event.noEvent) return this.change(name, { status: 'noevent', requests, via, results: undefined, found: undefined });
            const found = this.teamOf(event, members);
            this.change(name, { status: event.alreadyAdded ? 'added' : found.length ? 'found' : 'none', requests, via, results: event, found });
        } catch (failure) {
            const requests = ((failure as Failure).data as { requests?: number } | null)?.requests;
            this.change(name, { status: 'error', error: reason(failure, 'Could not fetch the results'), requests });
        }
    }

    // One after the other: gentle on parkrun and the proxy
    protected async checkAll(): Promise<void> {
        this.running.set(true);
        this.allRequests.set(null);
        this.site.track('admin_action', { action: 'parkrun_check_all' });
        for (const line of this.lines()) if (line.latestUrl) await this.check(line);
        this.running.set(false);
        this.allRequests.set(this.lines().reduce((sum, { requests }) => sum + (requests ?? 0), 0));
    }

    protected open({ name, results, location }: Line): void {
        this.current.set(name);
        // Where it is: as the last time the team ran it
        this.opened.emit({ results: results!, day: dayOf(results!.raceDay), location: location ?? { country: 'USA', state: null } });
    }

    private teamOf(event: Event, members: readonly Runner[]): { name: string; time: number }[] {
        const day = dayOf(event.raceDay);
        if (!day) return [];
        const all = teamIn(event.data, guessMapping('parkrun.', event.headers), members, day, optionsFor(true));
        return all.filter(({ member }, i) => all.findIndex(other => other.member._id === member._id) === i)
            .map(({ member, time }) => ({ name: member.firstname + ' ' + member.lastname, time }));
    }

    private unchecked({ name, runs, latestUrl, location, lastEvent, lastDate }: Parkrun): Line {
        return { name, runs, latestUrl, location, lastEvent, lastDate, status: latestUrl ? 'idle' : 'nolink' };
    }
    private change(name: string, changes: Partial<Checked>): void {
        this.lines.update(lines => lines.map(line => line.name === name ? { ...line, ...changes } : line));
    }

    private async load(): Promise<void> {
        try {
            const { parkruns, ...rule } = await this.api.get<{ parkruns: Parkrun[]; minRuns: number; recentDays: number }>('parkrun-check');
            this.lines.set(parkruns.map(parkrun => this.unchecked(parkrun)));
            this.rule.set(rule);
        } catch (failure) {
            this.error.set(reason(failure, 'Could not list the parkruns'));
        }
        this.loading.set(false);
    }
}
