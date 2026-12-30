import { DatePipe, DecimalPipe, NgTemplateOutlet, formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { timeText } from '../../shared/format';
import { performanceText } from '../../shared/timed';
import { MemberAvatar } from '../../shared/member-avatar';
import { nameOf } from '../../shared/members';
import { Api, Failure } from '../../site/api';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { ShareImage } from './share-image';
import {
    Background, MemberYear, PLACES, Picks, PlaceKind, RaceChoice, TeamYear, changeText, defaultYear, hasHighlights, hoursText, joinedText, paramsOf, perMile, picksOf,
    placeText, placesIn, queryOf, raceOf, withRace
} from './year';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STAT_ICONS: Record<string, string> = { pbdrop: '⏱️', rank: '🏆', favorite: '❤️', agegrade: '📈', streak: '🔁', newplaces: '🗺️', teammates: '🤝', time: '⌛', miles: '👟' };

// A year in review: a member's (/members/:member/year-in-review/:year), or the
// team's, one of the Stats tabs (/stats/year-in-review/:year)
@Component({
    selector: 'app-year-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, MemberAvatar, NgTemplateOutlet, SiteLink],
    templateUrl: './year-page.html',
    styleUrl: './year-page.scss'
})
export class YearPage {
    private readonly site = inject(SITE);
    private readonly server = inject(Api);

    private readonly username = this.site.param('member');
    protected readonly year = Number(this.site.param('year')) || defaultYear();
    private readonly api = '/api/year-in-review/' + (this.username ? 'members/' + encodeURIComponent(this.username) : 'team') + '/' + this.year;

    // One of the two, once loaded
    protected readonly mine = signal<MemberYear | null>(null);
    protected readonly team = signal<TeamYear | null>(null);
    protected readonly any = computed(() => this.mine() ?? this.team());
    protected readonly state = signal<'loading' | 'loaded' | 'not found' | 'failed'>('loading');
    protected readonly isTeam = !this.username;
    protected readonly today = new Date();

    protected readonly years = computed(() => {
        const years = this.any()?.years ?? [];
        return years.includes(this.year) ? years : [this.year, ...years];
    });
    protected readonly places = computed(() => this.any() ? placesIn(this.any()!) : 0);
    protected readonly highest = computed(() => Math.max(1, ...this.any()?.months ?? []));
    protected readonly boards = computed(() => {
        const leaders = this.team()?.leaders;
        return leaders ? [
            { title: 'Most races', list: leaders.races, unit: 'races' }, { title: 'Most miles', list: leaders.miles, unit: 'mi' },
            { title: 'Most personal bests', list: leaders.pbs, unit: 'PBs' }, { title: 'Best age grade', list: leaders.agegrade, unit: '%' }
        ] : [];
    });

    // ---- The share image ----
    protected readonly picks = signal<Picks | null>(null);
    private readonly query = computed(() => this.mine() && this.picks() ? queryOf(paramsOf(this.mine()!, this.picks()!)) : '');
    protected readonly webp = computed(() => this.api + '/image.webp' + this.query());
    protected readonly png = computed(() => this.api + '/image.png' + this.query());
    protected readonly pickedRace = computed(() => this.mine() && raceOf(this.mine()!, this.picks()?.race ?? null));
    protected readonly pickedPlace = computed(() => this.mine() && this.picks() ? placeText(this.mine()!, this.picks()!) : '');
    protected readonly pickedFood = computed(() => this.mine()?.foods?.find(({ key }) => key === this.picks()?.food));
    private readonly image = new ShareImage('mcrrc-' + this.year + '-in-review.png');
    protected readonly canShare = ShareImage.canShare;
    protected readonly canCopy = ShareImage.canCopy;
    protected readonly copied = signal<boolean | null>(null);

    protected readonly months = MONTHS;
    protected readonly icons = STAT_ICONS;
    protected readonly placeKinds = PLACES;
    protected readonly timeText = timeText;
    protected readonly performanceText = performanceText;
    protected readonly hoursText = hoursText;
    protected readonly perMile = perMile;
    protected readonly joinedText = joinedText;
    protected readonly hasHighlights = hasHighlights;
    protected readonly change = (now: number, before: number | null | undefined) => changeText(now, before, this.year);
    protected readonly pathOf = (username: string) => '/members/' + username + '/year-in-review/' + this.year;
    protected readonly recordText = (text: string) => text.replace('New team record: ', '').replace('!', '');

    constructor() { void this.load(); }

    protected raceText({ racename, racedate }: RaceChoice): string { return racename + ' · ' + formatDate(racedate, 'MMM d', 'en-US', 'UTC'); }

    // The food and the background stay as picked
    protected pickYear(year: string): void {
        this.site.track('view_switch', { from: 'year_' + this.year, to: 'year_' + year });
        const { food = null, bg = null } = this.mine() && this.picks() ? paramsOf(this.mine()!, this.picks()!) : {};
        this.site.go(this.path(year) + queryOf({ food, bg }));
    }

    protected pickRace(resultId: string): void { this.pick(withRace(this.mine()!, this.picks()!, resultId)); }
    protected pickPlace(place: PlaceKind): void { this.pick({ ...this.picks()!, place }); }
    protected pickStat(stat: string): void { this.pick({ ...this.picks()!, stat }); }
    protected pickFood(food: string): void { this.pick({ ...this.picks()!, food }); }
    protected pickBackground(bg: Background): void { if (bg !== this.picks()!.bg) this.pick({ ...this.picks()!, bg }); }

    // Without a share sheet, as on most computers: the image, to save
    protected share(): void {
        this.trackShare();
        if (!ShareImage.canShare) {
            window.open(this.png(), '_blank');
            return;
        }
        const member = this.mine()?.member;
        this.image.share((member ? nameOf(member) : 'MCRRC Racing Team') + ' – ' + this.year + ' in review', location.origin + this.path(this.year) + this.query());
    }

    protected async copy(): Promise<void> {
        this.trackShare('copy_image');
        this.copied.set(null);
        this.copied.set(await this.image.copy());
    }

    private path(year: string | number): string { return (this.username ? '/members/' + this.username : '/stats') + '/year-in-review/' + year; }

    private trackShare(method?: string): void {
        this.site.track('share', { content_type: 'year_in_review', ...method ? { method } : {}, item_id: (this.username ?? 'team') + '_' + this.year });
    }

    private pick(picks: Picks): void {
        this.picks.set(picks);
        this.copied.set(null);
        this.site.setParams(paramsOf(this.mine()!, picks), true);
        this.image.prepare(this.webp(), this.png());
    }

    private async load(): Promise<void> {
        try {
            const year = await this.server.get<MemberYear | TeamYear>(this.api);
            if ('member' in year) {
                this.mine.set(year);
                this.picks.set(picksOf(year, name => this.site.param(name)));
            } else {
                this.team.set(year);
            }
            this.state.set('loaded');
            this.site.setTitle(('member' in year ? nameOf(year.member) + ': ' : 'Team ') + year.year + ' in Review');
            this.image.prepare(this.webp(), this.png());
        } catch (error) {
            this.state.set((error as Partial<Failure>).status === 404 ? 'not found' : 'failed');
        }
    }
}
