import { ChangeDetectionStrategy, Component, OnDestroy, computed, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Day, parseDay } from '../../shared/days';
import { Highlight } from '../../shared/highlight';
import { Member, nameOf } from '../../shared/members';
import { SearchSelect } from '../../shared/search-select';
import { Tooltip } from '../../shared/tooltip';
import { FilterCounts } from './filter-counts';
import { MISSING, Missing, Options, PanelFilters, PlaceOption, Span, TypeOption, countOf, typeKey } from './filters';
import { RangeFilter } from './range-filter';

type ListName = 'types' | 'countries' | 'states' | 'members';
const ADDED_MS = 1500;

// The Advanced Filters above the results, by race and by result
@Component({
    selector: 'app-filter-panel',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Highlight, RangeFilter, ReactiveFormsModule, SearchSelect, Tooltip],
    templateUrl: './filter-panel.html',
    styleUrl: './filter-panel.scss'
})
export class FilterPanel implements OnDestroy {
    readonly filters = input.required<PanelFilters>();
    readonly options = input.required<Options>();
    readonly members = input.required<readonly Member[]>();
    readonly counts = input.required<FilterCounts>();
    readonly admin = input(false);
    // Under the pointer: what these two do here
    readonly membersTip = input.required<string>();
    readonly missingTip = input.required<string>();
    // How many are on, when the page has others too
    readonly count = input<number>();
    readonly changed = output<Partial<PanelFilters>>();
    readonly cleared = output<void>();

    protected readonly expanded = signal(true);
    protected readonly on = computed(() => this.count() ?? countOf(this.filters()));
    // The list something was just picked from
    protected readonly added = signal<ListName | null>(null);
    private adding?: ReturnType<typeof setTimeout>;
    protected readonly days = [{ name: 'from', label: 'From' }, { name: 'to', label: 'To' }] as const;
    protected readonly missing = MISSING;

    protected readonly type = new FormControl<TypeOption | null>(null);
    protected readonly country = new FormControl<PlaceOption | null>(null);
    protected readonly state = new FormControl<PlaceOption | null>(null);
    protected readonly member = new FormControl<Member | null>(null);

    protected readonly typeId = (type: TypeOption) => type._id;
    protected readonly typeText = (type: TypeOption) => type.name;
    protected readonly typeFound = ({ name, surface }: TypeOption, term: string) => [name, surface].some(text => text.toLowerCase().includes(term));
    protected readonly placeId = (place: PlaceOption) => place.code;
    protected readonly placeText = ({ name, code, count }: PlaceOption) => name + ' (' + code + ') - ' + count + ' races';
    protected readonly placeFound = ({ name, code }: PlaceOption, term: string) => [name, code].some(text => text.toLowerCase().includes(term));
    protected readonly memberId = (member: Member) => member._id;
    protected readonly memberText = (member: Member) => nameOf(member) + (member.memberStatus === 'past' ? ' (past)' : '');

    ngOnDestroy(): void { clearTimeout(this.adding); }

    protected pickDay(name: 'from' | 'to', field: HTMLInputElement): void {
        if (field.validity.badInput) return; // (only half typed yet)
        const day: Day | null = parseDay(field.value);
        this.changed.emit(name === 'from' ? { from: day } : { to: day });
        this.counts().appliedSoon('date_' + name);
    }
    protected limit(name: 'distance' | 'ageGrade' | 'age', span: Span): void { this.changed.emit({ [name]: span }); }

    protected pickType(type: TypeOption): void { this.add('types', type, typeKey, this.type, 'race_type', type.name + ' (' + type.surface + ')'); }
    protected pickCountry(place: PlaceOption): void { this.add('countries', place, this.placeId, this.country, 'country', place.code); }
    protected pickState(place: PlaceOption): void { this.add('states', place, this.placeId, this.state, 'state', place.code); }
    protected pickMember({ _id, firstname, lastname, username }: Member): void {
        this.add('members', { _id, firstname, lastname, username }, member => member._id, this.member, 'member');
    }
    protected pickMissing(key: string): void {
        const missing: Missing | null = MISSING.find(one => one.key === key) ?? null;
        this.changed.emit({ missing });
        if (missing) this.counts().applied('missing_ranking', missing.key);
        else this.counts().cleared('missing_ranking');
    }

    // Once each. The list itself stays on "Add a..."
    private add<T>(name: ListName, item: T, idOf: (item: T) => string, control: FormControl, type: string, value?: string): void {
        control.reset();
        const items = this.filters()[name] as unknown as T[];
        if (!items.some(one => idOf(one) === idOf(item))) {
            this.changed.emit({ [name]: [...items, item] });
            this.counts().applied(type, value);
        }
        this.added.set(name);
        clearTimeout(this.adding);
        this.adding = setTimeout(() => this.added.set(null), ADDED_MS);
    }
}
