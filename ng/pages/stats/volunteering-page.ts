import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Chart } from '../../shared/chart';
import { Member } from '../../shared/members';
import { SearchSelect } from '../../shared/search-select';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SiteLink } from '../../site/site-link';
import { ALL_TIME } from './years';

interface Volunteer {
    member: Member;
    jobCount: number;
    eventCount: number;
    lastDate: string;
    jobs: { jobDate: string; eventName: string; raceId?: string | null; description: string }[];
}
interface VolunteeringStats {
    // null for all of them
    year: number | null;
    years: number[];
    totals: { jobs: number; volunteers: number; events: number; currentVolunteers: number; currentMembers: number };
    volunteers: Volunteer[];
    events: { name: string; raceId?: string | null; jobs: number; volunteers: number }[];
    // By month (0 to 11) of a year, or by year
    timeline: { label: number; jobs: number }[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FEW_EVENTS = 10;

// Who volunteered, where and doing what
@Component({
    selector: 'app-volunteering-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Chart, DatePipe, ReactiveFormsModule, SearchSelect, SiteLink, Tooltip],
    templateUrl: './volunteering-page.html',
    styleUrl: './volunteering-page.scss'
})
export class VolunteeringPage {
    private readonly server = inject(Api);

    private readonly thisYear = String(new Date().getFullYear());
    protected readonly yearPicked = new FormControl(this.thisYear);
    protected readonly year = signal(this.thisYear);
    // Those with any jobs, and this one so that a quiet January has it too
    protected readonly years = signal([ALL_TIME, this.thisYear]);
    protected readonly yearText = computed(() => this.year() === ALL_TIME ? 'all time' : this.year());

    protected readonly state = signal<'loading' | 'loaded' | 'failed'>('loading');
    protected readonly stats = signal<VolunteeringStats | null>(null);
    protected readonly share = computed(() => {
        const totals = this.stats()?.totals;
        return totals?.currentMembers ? Math.round(totals.currentVolunteers / totals.currentMembers * 100) : 0;
    });

    // Whose jobs are listed
    protected readonly opened = signal<ReadonlySet<string>>(new Set());
    protected readonly few = FEW_EVENTS;
    protected readonly allEvents = signal(false);
    protected readonly events = computed(() => (this.stats()?.events ?? []).slice(0, this.allEvents() ? undefined : FEW_EVENTS));
    private readonly mostJobs = computed(() => Math.max(0, ...(this.stats()?.volunteers ?? []).map(({ jobCount }) => jobCount)));
    private readonly mostEventJobs = computed(() => Math.max(0, ...(this.stats()?.events ?? []).map(({ jobs }) => jobs)));

    protected readonly chart = computed(() => {
        const { year, timeline = [] } = this.stats() ?? {};
        return {
            type: 'bar',
            data: {
                labels: timeline.map(({ label }) => year ? MONTHS[label] : String(label)),
                datasets: [{ label: 'Jobs', data: timeline.map(({ jobs }) => jobs), backgroundColor: '#008cba', borderRadius: 3, maxBarThickness: 36 }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: ({ raw }: { raw: number }) => raw + ' job' + (raw === 1 ? '' : 's') } } },
                scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } }
            }
        };
    });

    constructor() { void this.load(this.thisYear); }

    // Of the busiest row's bar
    protected jobsWidth({ jobCount }: Volunteer): number { return width(jobCount, this.mostJobs()); }
    protected eventWidth(jobs: number): number { return width(jobs, this.mostEventJobs()); }

    protected toggle({ member: { _id } }: Volunteer): void {
        this.opened.update(opened => new Set(opened.has(_id) ? [...opened].filter(id => id !== _id) : [...opened, _id]));
    }

    protected async load(year: string): Promise<void> {
        this.year.set(year);
        this.state.set('loading');
        try {
            const stats = await this.server.get<VolunteeringStats>('stats/volunteering', { year: year === ALL_TIME ? 'all' : year });
            if (this.year() !== year) return;   // (another was picked since)
            const years = (stats.years ?? []).map(String);
            this.years.set([ALL_TIME, ...years.includes(this.thisYear) ? [] : [this.thisYear], ...years]);
            this.stats.set(stats);
            this.opened.set(new Set());
            this.allEvents.set(false);
            this.state.set('loaded');
        } catch {
            if (this.year() === year) this.state.set('failed');
        }
    }
}

const width = (value: number, most: number) => most ? Math.max(4, value / most * 100) : 0;
