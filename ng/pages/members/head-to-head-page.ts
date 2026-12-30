import { DecimalPipe, NgTemplateOutlet, formatNumber } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Chart } from '../../shared/chart';
import { ordinalSuffix, timeText } from '../../shared/format';
import { Highlight } from '../../shared/highlight';
import { keep, recall } from '../../shared/kept';
import { MemberAvatar } from '../../shared/member-avatar';
import { Member, nameOf } from '../../shared/members';
import { Race, Result } from '../../shared/result';
import { racesPath } from '../../shared/results-lists';
import { SearchSelect } from '../../shared/search-select';
import { isTimed, resultText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { Figures, figuresOf, yearOf } from './figures';
import { Opponent, OpponentColumn, SharedRace, countriesOf, marginText, opponentsOf, resultsOf, scoreByYear, scoreOf, sharedRaces, sortedOpponents, statesOf, yearsRaced } from './head-to-head';
import { memberOfPage } from './member';
import { MemberHeader, MemberTabs } from './member-header';
import { winsByYear } from './wins-by-year';

const ALL_TIME = 'All Time';
const AGE_GRADE_MODE = 'headToHeadAgeGradeMode';

type Compared = Figures & { states: number; countries: number };
// digits: after the point. panel: a click opens what it counts, the races of these places.
interface Line { label: string; of: keyof Compared; digits?: number; unit?: string; panel?: string; places?: string }
const LINES: readonly Line[] = [
    { label: 'Total Races', of: 'totalRaces' }, { label: 'Years Racing', of: 'yearsRacing' }, { label: 'Avg Races/Year', of: 'avgRacesPerYear', digits: 1 },
    { label: 'Total Wins', of: 'wins', panel: 'h2h_wins', places: '1' }, { label: 'Top 3 Finishes', of: 'top3Finishes', panel: 'h2h_top3', places: '1-3' },
    { label: 'Best Age Grade', of: 'bestAgeGrade', digits: 1, unit: '%', panel: 'h2h_best_age_grade' }, { label: 'Avg Age Grade', of: 'avgAgeGrade', digits: 1, unit: '%' },
    { label: 'Total Miles', of: 'totalMiles', digits: 1 }, { label: 'States Raced In', of: 'states' }, { label: 'Countries Raced In', of: 'countries' }
];

// A colour the stylesheet gives (.head-to-head-page .member-1-color), for the chart
function colorOf(name: string): string {
    const page = document.createElement('div'), part = document.createElement('div');
    page.className = 'head-to-head-page';
    page.style.display = 'none';
    part.className = name;
    page.append(part);
    document.body.append(page);
    const { color } = getComputedStyle(part);
    page.remove();
    return color;
}

// A member against each of the others they raced with; or, with a second name
// in the address, against that one
@Component({
    selector: 'app-head-to-head-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Chart, DecimalPipe, Highlight, MemberAvatar, MemberHeader, MemberTabs, NgTemplateOutlet, ReactiveFormsModule, SearchSelect, SiteLink, Tooltip],
    templateUrl: './head-to-head-page.html',
    styleUrl: './head-to-head-page.scss'
})
export class HeadToHeadPage {
    private readonly site = inject(SITE);

    private readonly page = memberOfPage();
    protected readonly member = this.page.member;
    private readonly members = signal<Member[]>([]);
    private readonly races = signal<Race[] | null>(null);
    protected readonly failed = signal(false);
    protected readonly ready = computed(() => !!this.member() && (!!this.races() || this.failed()));

    private readonly secondName = this.site.param('member2');
    protected readonly second = computed(() => this.members().find(({ username }) => username === this.secondName) ?? null);

    protected readonly byAgeGrade = signal(recall<boolean>(AGE_GRADE_MODE) ?? false);
    protected readonly yearPicked = new FormControl<string>(ALL_TIME, { nonNullable: true });
    protected readonly year = toSignal(this.yearPicked.valueChanges, { initialValue: ALL_TIME });
    protected readonly allTime = computed(() => this.year() === ALL_TIME);
    protected readonly years = computed(() => [ALL_TIME, ...yearsRaced(this.races() ?? [], this.member()?._id ?? '').map(String)]);
    private readonly ofYear = computed(() => {
        const races = this.races() ?? [];
        return this.allTime() ? races : races.filter(({ racedate }) => yearOf(racedate) === Number(this.year()));
    });

    // ---- Everyone ----
    protected readonly opponents = computed(() => opponentsOf(this.ofYear(), this.member()?._id ?? '', this.members(), this.byAgeGrade()));
    protected readonly toPick = computed(() => [...this.opponents()].sort((a, b) => b.count - a.count));
    protected readonly opponent = new FormControl<Member | null>(null);
    protected readonly sex = signal<string | null>(null);
    protected readonly sort = signal<{ by: OpponentColumn; up: boolean }>({ by: 'wins', up: false });
    protected readonly shown = computed(() => {
        const { by, up } = this.sort(), sex = this.sex();
        return sortedOpponents(this.opponents(), by, up).filter(member => !sex || member.sex === sex);
    });
    protected readonly columns = computed((): { by: OpponentColumn; title: string; style: string }[] => {
        const name = this.member()?.firstname;
        return [
            { by: 'name', title: 'Team Member', style: '' }, { by: 'count', title: 'Races Together', style: 'text-center' },
            { by: 'wins', title: name + ' Wins', style: 'member-1-color text-center' }, { by: 'losses', title: name + ' Losses', style: 'member-2-color text-center' },
            { by: 'ties', title: 'Ties', style: 'text-center' }, { by: 'winRate', title: 'Win Rate', style: 'text-center' }
        ];
    });

    // ---- The two ----
    private readonly results = computed(() => [this.member(), this.second()].map(member => member ? resultsOf(this.ofYear(), member._id) : []));
    protected readonly shared = computed(() => sharedRaces(this.results()[0], this.results()[1], this.byAgeGrade()));
    protected readonly score = computed(() => scoreOf(this.shared()));
    protected readonly chart = computed(() => {
        const first = this.member(), second = this.second();
        if (!first || !second || !this.shared().length) return null;
        return winsByYear(scoreByYear(this.shared()), { name: first.firstname, color: colorOf('member-1-color') }, { name: second.firstname, color: colorOf('member-2-color') },
            colorOf('member-tie-color'));
    });
    private readonly figures = computed(() => this.results().map((results): Compared => ({ ...figuresOf(results), states: statesOf(results), countries: countriesOf(results) })));
    protected readonly lines = computed(() => LINES.map(line => {
        const [first, second] = this.figures().map(figures => figures[line.of] as number);
        return { ...line, values: [first, second], winner: first === second ? null : first > second ? 0 : 1 };
    }));

    protected readonly nameOf = nameOf;
    protected readonly timeText = timeText;
    protected readonly resultText = resultText;
    protected readonly marginText = marginText;
    protected readonly isTimed = isTimed;
    protected readonly idOf = ({ _id }: Member) => _id;
    protected readonly dayOf = (date: string) => new Date(date).toLocaleDateString(undefined, { timeZone: 'UTC' });

    constructor() {
        void this.load();
        // The second, among those to pick, with how often they met this year
        effect(() => {
            const second = this.second();
            this.opponent.setValue(second && (this.opponents().find(({ _id }) => _id === second._id) ?? second), { emitEvent: false });
        });
        this.opponent.valueChanges.subscribe(member => { if (member) this.compare(member); });
    }

    protected async reload(): Promise<void> { await Promise.all([this.page.reload(), this.load()]); }

    protected together(member: Member): number {
        const { count = 0, gradedCount = 0 } = member as Partial<Opponent>;
        return this.byAgeGrade() ? gradedCount : count;
    }

    protected setMode(byAgeGrade: boolean): void {
        this.byAgeGrade.set(byAgeGrade);
        keep(AGE_GRADE_MODE, byAgeGrade);
    }

    protected sortOn(by: OpponentColumn): void { this.sort.update(sort => ({ by, up: sort.by === by && !sort.up })); }

    protected compare({ username }: Member): void { this.site.go(this.path(this.member()!) + '/' + username); }
    protected openRecords(member: Member): void { this.site.go(this.path(member)); }
    protected path({ username }: Member): string { return '/members/' + username + '/head-to-head'; }

    protected valueText({ digits = 0, unit = '' }: Line, value: number): string {
        return (digits ? formatNumber(value, 'en-US', '1.' + digits + '-' + digits) : value) + unit;
    }

    // What a figure counts: races by place, or the best age grade's result
    protected open({ panel, places }: Line, side: number): void {
        this.site.track('stats_drilldown', { panel: panel! });
        if (places) return this.site.go(racesPath({ runner: [this.member()!, this.second()!][side].username + ':' + places }));
        const best = this.figures()[side].bestAgeGradeResult;
        if (best) this.site.go('/results/' + best._id);
    }

    protected track(panel: string): void { this.site.track('stats_drilldown', { panel }); }

    // The same time, or age grade: who placed better
    protected tiebreak({ winner, margin, first, second }: SharedRace): string | null {
        if (winner === 'tie' || margin) return null;
        const place = ({ ranking }: Result) => ranking?.overallrank ? ranking.overallrank + ordinalSuffix(ranking.overallrank) : 'N/A';
        return 'Rankings: ' + this.member()!.firstname + ': ' + place(first) + ', ' + this.second()!.firstname + ': ' + place(second);
    }

    private async load(): Promise<void> {
        try {
            const [members, races] = await Promise.all([this.site.cached('members') as PromiseLike<Member[]>, this.site.cached('races') as PromiseLike<Race[]>]);
            if (this.secondName && !members.some(({ username }) => username === this.secondName)) return this.site.replaceWith('/members');
            const first = !this.races();
            this.members.set(members);
            this.races.set(races);
            this.failed.set(false);
            // (no names: the page's address already says who)
            if (first) this.site.track('head_to_head', { kind: this.secondName ? 'pair' : 'member_tab' });
        } catch (error) {
            this.failed.set(true);
            this.site.reportError(error);
        }
    }
}
