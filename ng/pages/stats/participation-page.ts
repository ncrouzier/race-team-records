import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DatePicker } from '../../shared/date-picker';
import { Day, makeDay, midnight, today } from '../../shared/days';
import { Member, ageAt } from '../../shared/members';
import { Api } from '../../site/api';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { by, byBirth, byFirstName } from './ages';
import { SortHeader } from './sort-header';
import { Sorting } from './sorting';

interface Participant extends Member { numberofraces: number; max?: number | null; maxRaceId?: string | null }

const LOW_AGE_GRADE = 70;

// Captains and admins: how much each member raced between two days
@Component({
    selector: 'app-participation-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePicker, ReactiveFormsModule, SiteLink, SortHeader],
    templateUrl: './participation-page.html',
    styleUrl: './participation-page.scss'
})
export class ParticipationPage {
    private readonly server = inject(Api);
    private readonly site = inject(SITE);

    protected readonly dates = new FormGroup({
        from: new FormControl<Day | null>(makeDay(new Date().getFullYear(), 1, 1)), to: new FormControl<Day | null>(today())
    });
    protected readonly loading = signal(true);
    private readonly participants = signal<Participant[]>([]);
    protected readonly count = computed(() => this.participants().length);
    protected readonly sorting = new Sorting<Participant, 'name' | 'age' | 'races' | 'best'>(
        { name: byFirstName, age: byBirth, races: by(({ numberofraces }) => numberofraces), best: by(({ max }) => max) });
    protected readonly rows = computed(() => this.sorting.rows(this.participants()));

    private asked = 0;

    constructor() {
        void this.load();
        this.dates.valueChanges.subscribe(() => { if (this.dates.valid) void this.load(); });
    }

    protected ageOf({ dateofbirth }: Participant): number | string { return dateofbirth ? ageAt(dateofbirth, new Date()) : ''; }
    protected isLow({ max }: Participant): boolean { return max != null && max < LOW_AGE_GRADE; }

    protected openRace(id: string): void {
        this.site.track('stats_drilldown', { panel: 'participation_race' });
        this.site.go('/races/' + id);
    }

    // No first day: since the beginning. No last one: to today.
    private async load(): Promise<void> {
        const { from, to } = this.dates.value, asked = ++this.asked;
        this.loading.set(true);
        try {
            const participants = await this.server.get<Participant[]>('stats/participation', {
                startdate: from ? Date.parse(midnight(from)) : 0, enddate: Date.parse(midnight(to ?? today()))
            });
            if (asked === this.asked) this.participants.set(participants);
        } catch {
            if (asked === this.asked) this.site.notify(false, 'The participation could not be loaded.');
        }
        if (asked === this.asked) this.loading.set(false);
    }
}
