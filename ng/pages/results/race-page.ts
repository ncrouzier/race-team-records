import { DatePipe, DecimalPipe, formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Chart } from '../../shared/chart';
import { Dialogs } from '../../shared/dialogs';
import { countryFlag, stateFlag } from '../../shared/flags';
import { placesHtml, timeText } from '../../shared/format';
import { LegsDialog } from '../../shared/legs-dialog';
import { MemberAvatar } from '../../shared/member-avatar';
import { ownMemberId } from '../../shared/members';
import { Ordinal } from '../../shared/ordinal';
import { sportsOf } from '../../shared/result';
import { RaceIcons, ResultIcons } from '../../shared/result-icons';
import { ResultNames } from '../../shared/result-names';
import { ResultPace } from '../../shared/result-pace';
import { isTimed, milesText, raceDistance, resultText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Track } from '../../shared/track';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { ResultForms } from './forms/result-forms';
import { PhotoLinks } from './photo-links';
import { Column, Entry, RaceWithResults, Sort, dotsOf, earnedAt, figuresOf, heightOf, highlightsOf, namesOf, shownOf, sortOn } from './race';
import { raceTimesChart } from './race-times';

interface Edition { _id: string; racename: string; racedate: string }
interface SeriesOfRace { _id: string; name: string; editions: number; previous: Edition | null; next: Edition | null }
interface Job { _id: string; member?: { _id: string; firstname: string; lastname: string; username: string }; race?: { _id: string }; jobDate: string; description: string }

const yearOf = (date: string): number => new Date(date).getUTCFullYear();

// One race: the team's results in it
@Component({
    selector: 'app-race-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Chart, DatePipe, DecimalPipe, MemberAvatar, Ordinal, PhotoLinks, RaceIcons, ResultIcons, ResultNames, ResultPace, SiteLink, Tooltip, Track],
    templateUrl: './race-page.html',
    styleUrl: './race-page.scss'
})
export class RacePage {
    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly user = inject(USER);
    private readonly id = this.site.param('raceId')!;

    protected readonly loading = signal(true);
    protected readonly race = signal<RaceWithResults | null>(null);
    protected readonly series = signal<SeriesOfRace | null>(null);
    protected readonly jobs = signal<Job[]>([]);
    protected readonly women = signal(false);
    private readonly sort = signal<Sort | null>(null);

    protected readonly admin = computed(() => this.user()?.role === 'admin');
    private readonly me = computed(() => ownMemberId(this.user()));
    private readonly results = computed(() => this.race()?.results ?? []);
    protected readonly figures = computed(() => figuresOf(this.results(), this.race()?.racetype));
    protected readonly timed = computed(() => isTimed(this.race()?.racetype));
    protected readonly highlights = computed(() => highlightsOf(this.results()));
    protected readonly shown = computed(() => shownOf(this.results(), this.women() ? 'Female' : null, this.sort(), this.race()?.racetype));
    protected readonly graded = computed(() => !this.race()?.isMultisport && this.results().some(({ agegrade }) => agegrade));
    protected readonly earned = computed(() => earnedAt(this.race() ?? { results: [] }));
    protected readonly sports = computed(() => sportsOf(this.race()!, this.results()[0]?.legs));
    protected readonly volunteers = computed(() => new Set(this.jobs().flatMap(({ member }) => member?._id ?? [])).size);
    protected readonly chart = computed(() => this.race() && raceTimesChart(this.race()!, id => this.site.photoOf(id), result => this.site.go('/results/' + result._id)));
    protected readonly chartHeight = computed(() => heightOf(dotsOf(this.results(), this.race()?.racetype)));

    protected readonly timeText = timeText;
    protected readonly milesText = milesText;
    protected readonly resultText = resultText;
    protected readonly raceDistance = raceDistance;
    protected readonly placesHtml = placesHtml;
    protected readonly stateFlag = stateFlag;
    protected readonly countryFlag = countryFlag;

    constructor() { void this.load(); }

    protected surfaceClass({ racetype: { surface } }: RaceWithResults): string { return surface ? 'surface-' + surface.toLowerCase().replace(/\s+/g, '-') : ''; }

    // Its year, or its day in a series run several times a year
    protected editionText({ racedate }: Edition): string {
        return yearOf(racedate) === yearOf(this.race()!.racedate) ? formatDate(racedate, 'MMM d', 'en-US', 'UTC') : String(yearOf(racedate));
    }
    protected editionTip(which: string, { racename, racedate }: Edition): string { return which + ' edition: ' + racename + ', ' + formatDate(racedate, 'longDate', 'en-US', 'UTC'); }

    protected isMine({ members }: Entry): boolean { return !!this.me() && members.some(({ _id }) => _id === this.me()); }
    protected placesOf({ ranking }: Entry) {
        return [{ label: 'Age', rank: ranking?.agerank }, { label: 'Gender', rank: ranking?.genderrank }, { label: 'Overall', rank: ranking?.overallrank }];
    }
    protected sortOn(by: Column): void { this.sort.update(sort => sortOn(sort, by)); }

    protected open({ _id }: Entry): void {
        this.site.track('select_content', { content_type: 'result', item_id: _id, source: 'race_page_row' });
        this.site.go('/results/' + _id);
    }
    protected back(): void { this.site.go('/results'); }

    // (inside the row, which opens the result)
    protected showLegs(event: Event, result: Entry): void {
        event.stopPropagation();
        void this.dialogs.open(LegsDialog, { race: this.race()!, result });
    }

    // A save can move everyone's places and achievements: all of it again
    protected async edit(event: Event, { _id }: Entry): Promise<void> {
        event.stopPropagation();
        if (await this.forms.editResult(_id)) await this.load(true);
    }
    protected async editRace(): Promise<void> { if (await this.forms.editRace(this.id)) await this.load(true); }
    protected async add(): Promise<void> {
        let added = false;
        await this.forms.addResults(this.results()[0]._id, () => { added = true; });
        if (added) await this.load(true);
    }

    protected async remove(event: Event, result: Entry): Promise<void> {
        event.stopPropagation();
        const whose = result.members?.length ? namesOf(result.members) : 'this result';
        if (!await this.dialogs.confirm('Delete result?', 'Delete ' + whose + "'s result at " + this.race()!.racename + '? This cannot be undone.')) return;
        try {
            await this.api.delete('results/' + result._id);
        } catch {
            return this.site.notify(false, 'Error while deleting result!');
        }
        this.site.notify(true, 'Result deleted successfully!');
        this.site.track('admin_action', { action: 'result_delete' });
        // A race goes with its last result
        if (this.results().length === 1) this.back();
        else await this.load(true);
    }

    private async load(fresh = false): Promise<void> {
        const race = await this.site.race(this.id, fresh) as RaceWithResults | null;
        this.loading.set(false);
        this.race.set(race && { ...race, results: race.results ?? [] });
        if (!race) return;
        // The year tells its editions apart
        this.site.setTitle(race.racename + ' (' + yearOf(race.racedate) + ')');
        this.site.seriesOfRace(this.id).then(series => this.series.set(series as SeriesOfRace | null), () => {});
        this.site.cached('volunteerJobs').then(jobs => this.jobs.set(this.jobsHere(jobs as Job[])), () => {});
    }

    private jobsHere(jobs: readonly Job[]): Job[] {
        const name = ({ member }: Job) => member?.lastname || '';
        return jobs.filter(({ race }) => race?._id === this.id)
            .sort((a, b) => new Date(a.jobDate).getTime() - new Date(b.jobDate).getTime() || (name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : a._id < b._id ? -1 : 1));
    }
}
