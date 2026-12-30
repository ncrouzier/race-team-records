import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Dialogs } from '../../shared/dialogs';
import { placesHtml } from '../../shared/format';
import { Highlight } from '../../shared/highlight';
import { keep, recall } from '../../shared/kept';
import { ownMemberId } from '../../shared/members';
import { Pages, Paging } from '../../shared/paging';
import { RaceType, Result } from '../../shared/result';
import { ResultIcons } from '../../shared/result-icons';
import { ResultNames } from '../../shared/result-names';
import { ResultPace } from '../../shared/result-pace';
import { SearchSelect } from '../../shared/search-select';
import { comparable, isTimed, resultText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE, USER, USER_KNOWN } from '../../site/site';
import { ResultForms } from '../results/forms/result-forms';
import { Order, Ranked, gapShown, ranked, sortSent } from './record-list';

// The size "All" is for admins, to check the data: a couple of thousand
// results, shown a page at a time
type Size = number | 'All';
interface Choices {
    sex: 'Male' | 'Female' | '.*'; category: '.*' | 'Master'; mode: 'All' | 'Best'; limit: Size; sortMode: Order;
    racetype: (RaceType & { hasAgeGradedInfo?: boolean }) | '';
}

const SIZES: Size[] = [3, 5, 10, 20], DEFAULT_SIZE = 5, PER_PAGE = 100;
const KEPT = 'records.options';
const DEFAULTS: Choices = { sex: '.*', category: '.*', mode: 'All', racetype: '', limit: DEFAULT_SIZE, sortMode: 'time' };
const NO_HOVER = !!window.matchMedia?.('(hover: none)').matches;

// The team's records: the best results at a distance
@Component({
    selector: 'app-records-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, Highlight, Pages, ReactiveFormsModule, ResultIcons, ResultNames, ResultPace, SearchSelect, Tooltip],
    templateUrl: './records-page.html',
    styleUrl: './records-page.scss'
})
export class RecordsPage {
    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly user = inject(USER);
    protected readonly admin = computed(() => this.user()?.role === 'admin');
    private readonly me = computed(() => ownMemberId(this.user()));

    protected readonly choices = signal<Choices>({ ...DEFAULTS, ...recall<Choices>(KEPT) });
    protected readonly types = signal<RaceType[]>([]);
    protected readonly sizes = computed<Size[]>(() => this.admin() ? [...SIZES, 'All'] : SIZES);
    protected readonly type = new FormControl<RaceType | null>(this.choices().racetype || null);
    protected readonly size = new FormControl<Size>(this.choices().limit, { nonNullable: true });
    // The best is the farthest
    protected readonly timed = computed(() => isTimed(this.choices().racetype || null));
    protected readonly graded = computed(() => !!(this.choices().racetype || null)?.hasAgeGradedInfo);

    private readonly results = signal<Result[]>([]);
    private readonly rows = computed(() => {
        const { limit, sortMode } = this.choices(), rows = ranked(this.results(), sortMode);
        return limit === 'All' ? rows : rows.slice(0, Number(limit));
    });
    protected readonly count = computed(() => this.rows().length);
    protected readonly paging = new Paging(this.rows, PER_PAGE);
    protected readonly perPage = PER_PAGE;
    private asked = 0;

    protected readonly sexes = [{ value: 'Male', text: 'Men' }, { value: 'Female', text: 'Women' }, { value: '.*', text: 'Both' }] as const;
    protected readonly resultText = resultText;
    protected readonly gapShown = gapShown;
    protected readonly placesHtml = placesHtml;
    protected readonly placesSide = NO_HOVER ? 'left' : 'top';
    protected readonly typeText = ({ name, surface }: RaceType) => name + ' ' + surface;
    protected readonly typeId = ({ _id }: RaceType) => _id;
    protected readonly colorOf = ({ surface }: RaceType) => surface.replace(/ /g, '') + '-col';

    constructor() {
        const known = inject(USER_KNOWN), allKept = this.choices().limit === 'All';
        // "All", kept by an admin: only once it is known that they still are
        if (!allKept) void this.load();
        effect(() => {
            const admin = this.admin();
            if (known()) untracked(() => {
                if (this.choices().limit !== 'All') return;
                if (admin) void this.load();
                else this.chooseSize(DEFAULT_SIZE);
            });
        });
        void this.loadTypes();
    }

    protected choose(change: Partial<Choices>): void {
        this.choices.update(choices => ({ ...choices, ...change }));
        void this.load();
    }
    protected chooseSize(limit: Size): void {
        this.size.setValue(limit);
        this.choose({ limit });
    }

    protected isMine({ members }: Result): boolean { return !!this.me() && members[0]?._id === this.me(); }
    protected medal({ rank }: Ranked): string { return ['', 'gold', 'silver', 'bronze'][rank] ?? ''; }
    protected hasPlaces({ ranking }: Result): boolean { return !!placesHtml(ranking); }
    protected lastShown(): number { return Math.min(this.paging.page() * PER_PAGE, this.count()); }

    protected open({ _id }: Result): void {
        this.site.track('select_content', { content_type: 'result', item_id: _id, source: 'records_row' });
        this.site.go('/results/' + _id);
    }
    // (inside the row, which opens the result)
    protected openRace(event: Event, { race }: Result): void {
        event.stopPropagation();
        this.site.go('/races/' + race._id);
    }

    // To the top of the list, not wherever the pages' numbers were
    protected toTop(): void {
        const list = document.querySelector('.records-list');
        if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    protected async edit(event: Event, { _id }: Result): Promise<void> {
        event.stopPropagation();
        if (await this.forms.editResult(_id)) await this.load();
    }

    protected async remove(event: Event, { _id }: Result): Promise<void> {
        event.stopPropagation();
        if (!await this.dialogs.confirm('Remove Result?', 'Are you sure you want to remove this result?')) return;
        try {
            await this.api.delete('results/' + _id);
        } catch {
            return this.site.notify(false, 'Error while deleting result!');
        }
        this.site.notify(true, 'Result deleted successfully!');
        this.site.track('admin_action', { action: 'result_delete' });
        await this.load();
    }

    private async load(): Promise<void> {
        if (!this.graded() && this.choices().sortMode !== 'time') this.choices.update(choices => ({ ...choices, sortMode: 'time' }));
        const choices = this.choices(), { sex, category, mode, racetype, limit, sortMode } = choices;
        keep(KEPT, choices);
        if (!racetype) return;
        this.site.track('view_records', {
            race_type: racetype.name, surface: racetype.surface, sex: sex === '.*' ? 'All' : sex, category: category === '.*' ? 'All' : category, mode
        });
        const asked = ++this.asked;
        try {
            // One more than shown, to see a tie on the last place
            const results = await this.api.get<Result[]>('results', {
                filters: { sex, category, mode, racetype }, limit: limit === 'All' ? undefined : Number(limit) + 1, sort: sortSent(sortMode, racetype)
            });
            // (the answer to an earlier choice can come last)
            if (asked !== this.asked) return;
            this.results.set(results);
            this.paging.go(1);
        } catch {
            if (asked === this.asked) this.site.notify(false, 'The records could not be loaded.');
        }
    }

    private async loadTypes(): Promise<void> {
        try {
            // By distance, then the timed races: no records for odd distances
            const types = (await this.api.get<RaceType[]>('racetypes', { sort: 'meters' })).filter(comparable);
            this.types.set(types.sort((a, b) => (a.duration ?? 0) - (b.duration ?? 0)));
        } catch {
            this.site.notify(false, 'The race types could not be loaded.');
        }
    }
}
