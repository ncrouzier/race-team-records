import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Dialogs } from '../../shared/dialogs';
import { placesHtml } from '../../shared/format';
import { Highlight } from '../../shared/highlight';
import { LegsDialog } from '../../shared/legs-dialog';
import { ageAt, nameOf } from '../../shared/members';
import { Ordinal } from '../../shared/ordinal';
import { Pages, Paging } from '../../shared/paging';
import { RaceType, Result, sportsOf } from '../../shared/result';
import { ResultIcons } from '../../shared/result-icons';
import { ResultPace } from '../../shared/result-pace';
import { resultText } from '../../shared/timed';
import { SearchSelect } from '../../shared/search-select';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { ResultForms } from '../results/forms/result-forms';
import { FullMember } from './member';
import { Column, Sort, matching, sortOn, sorted, typesOf } from './member-results';

const PER_PAGE = 10;

// A member's results, to search and sort, on their bio page
@Component({
    selector: 'app-member-results-card',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Highlight, Ordinal, Pages, ReactiveFormsModule, ResultIcons, ResultPace, SearchSelect, Tooltip],
    templateUrl: './member-results.html',
    styleUrl: './member-results-card.scss'
})
export class MemberResultsCard {
    readonly member = input.required<FullMember>();
    readonly results = input.required<readonly Result[]>();
    // A result was changed or removed
    readonly changed = output();

    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly user = inject(USER);
    protected readonly admin = computed(() => this.user()?.role === 'admin');

    protected readonly query = signal('');
    protected readonly type = new FormControl<RaceType | null>(null);
    protected readonly picked = toSignal(this.type.valueChanges, { initialValue: null });
    protected readonly types = computed(() => typesOf(this.results()));
    // Null: latest first, and within a day as the race list has them
    private readonly sort = signal<Sort | null>(null);
    protected readonly shown = computed(() => {
        const sort = this.sort(), found = matching(this.results(), this.query(), this.picked());
        return sort ? sorted(found, sort) : found;
    });
    protected readonly paging = new Paging(this.shown, PER_PAGE);
    protected readonly hovered = signal<string | null>(null);

    protected readonly resultText = resultText;
    protected readonly placesHtml = placesHtml;
    protected readonly sportsOf = sportsOf;
    protected readonly typeText = ({ name, surface }: RaceType) => name + ' ' + surface;
    protected readonly typeId = ({ _id }: RaceType) => _id;
    protected readonly colorOf = ({ surface }: RaceType) => surface.replace(/ /g, '') + '-col';

    protected sortOn(by: Column): void { this.sort.update(sort => sortOn(sort ?? { by: 'date', up: false }, by)); }

    protected placesOf({ ranking }: Result) {
        return [
            { label: 'Age', title: 'Age Group ranking', rank: ranking?.agerank }, { label: 'Gender', title: 'Gender ranking', rank: ranking?.genderrank },
            { label: 'Overall', title: 'Overall ranking', rank: ranking?.overallrank }
        ];
    }

    protected runnersOf({ members, race }: Result): string {
        return members.map(member => nameOf(member) + ' (' + ageAt(member.dateofbirth!, race.racedate) + ')').join(' , ');
    }

    protected open(result: Result): void { this.site.go('/results/' + result._id); }
    // (inside the row, which opens the result)
    protected openRace(event: Event, result: Result): void {
        event.stopPropagation();
        this.site.go('/races/' + result.race._id);
    }
    protected showLegs(event: Event, result: Result): void {
        event.stopPropagation();
        void this.dialogs.open(LegsDialog, { race: result.race, result });
    }

    protected async edit(event: Event, result: Result): Promise<void> {
        event.stopPropagation();
        if (await this.forms.editResult(result._id)) this.changed.emit();
    }

    protected async remove(event: Event, result: Result): Promise<void> {
        event.stopPropagation();
        if (!await this.dialogs.confirm('Remove Result?', 'Are you sure you want to remove this result?')) return;
        try {
            await this.api.delete('results/' + result._id);
            this.site.notify(true, 'Result deleted successfully!');
            this.site.track('admin_action', { action: 'result_delete' });
            this.changed.emit();
        } catch {
            this.site.notify(false, 'Error while deleting result!');
        }
    }
}
