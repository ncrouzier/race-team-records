import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { placesHtml } from '../../shared/format';
import { HoverLit } from '../../shared/hover-lit';
import { LegsDialog } from '../../shared/legs-dialog';
import { ownMemberId } from '../../shared/members';
import { Ordinal } from '../../shared/ordinal';
import { Paging } from '../../shared/paging';
import { sportsOf } from '../../shared/result';
import { RaceIcons, ResultIcons } from '../../shared/result-icons';
import { ResultNames } from '../../shared/result-names';
import { ResultPace } from '../../shared/result-pace';
import { isTimed, raceDistance, resultText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import type { SavedResult } from './forms/result-dialog';
import { ResultForms } from './forms/result-forms';
import { Column, Entry, RaceWithResults, Sort, shownOf, sortOn } from './race';
import { RaceColumn, RaceSort, clicked, sorted, wonAt } from './race-list';
import { RacePhotos } from './race-photos';

// Every name on the team may be long: more than this is cut
const NAMES_CUT = 25;

// A list of races, whose rows open into their results
@Component({
    selector: 'app-race-rows',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, HoverLit, Ordinal, RaceIcons, RacePhotos, ResultIcons, ResultNames, ResultPace, Tooltip],
    templateUrl: './race-rows.html',
    styleUrl: './race-rows.scss'
})
export class RaceRows {
    // Newest first
    readonly races = input.required<readonly RaceWithResults[]>();
    readonly pageSize = input(10);
    // Where the list is, for Google Analytics
    readonly list = input.required<string>();
    // By an admin: these races are not as they were
    readonly changed = output<string[]>();

    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly user = inject(USER);
    protected readonly admin = computed(() => this.user()?.role === 'admin');
    private readonly me = computed(() => ownMemberId(this.user()));

    private readonly sorts = signal<readonly RaceSort[]>([]);
    private readonly inOrder = computed(() => sorted(this.races(), this.sorts()));
    readonly paging = new Paging(this.inOrder, this.pageSize);

    private readonly opened = signal<ReadonlySet<string>>(new Set());
    protected readonly allOpen = computed(() => this.races().length > 0 && this.races().every(({ _id }) => this.opened().has(_id)));
    private readonly resultSorts = signal<Readonly<Record<string, Sort>>>({});
    protected readonly ticked = signal<ReadonlySet<string>>(new Set());

    protected readonly rows = computed(() => this.paging.rows().map(race => ({
        race, open: this.opened().has(race._id), won: wonAt(race),
        sports: race.racetype.name === 'Multisport' ? sportsOf(race, race.results[0]?.legs) : null,
        results: this.opened().has(race._id) ? shownOf(race.results, null, this.resultSorts()[race._id] ?? null, race.racetype) : [],
        ticked: race.results.filter(({ _id }) => this.ticked().has(_id))
    })));

    protected readonly resultText = resultText;
    protected readonly raceDistance = raceDistance;
    protected readonly isTimed = isTimed;
    protected readonly placesHtml = placesHtml;
    protected readonly namesCut = NAMES_CUT;

    protected sortOn(by: RaceColumn): void {
        const sorts = clicked(this.sorts(), by);
        this.sorts.set(sorts);
        this.site.track('sort_list', { list: this.list(), column: by, direction: sorts[sorts.length - 1].up ? 'asc' : 'desc' });
    }
    protected sortResults({ _id }: RaceWithResults, by: Column): void { this.resultSorts.update(sorts => ({ ...sorts, [_id]: sortOn(sorts[_id] ?? null, by) })); }

    protected toggle(event: Event, { _id }: RaceWithResults): void {
        event.stopPropagation();
        this.opened.update(opened => flipped(opened, _id));
    }
    protected toggleAll(): void { this.opened.set(new Set(this.allOpen() ? [] : this.races().map(({ _id }) => _id))); }

    protected isMine({ members }: Entry): boolean { return !!this.me() && members.some(({ _id }) => _id === this.me()); }
    protected placesOf({ ranking }: Entry) {
        return [{ label: 'Age', title: 'Age Group ranking', rank: ranking?.agerank }, { label: 'Gender', title: 'Gender ranking', rank: ranking?.genderrank }, { label: 'Overall', title: 'Overall ranking', rank: ranking?.overallrank }];
    }

    protected openRace({ _id }: RaceWithResults): void {
        this.site.track('select_content', { content_type: 'race', item_id: _id, source: this.list() + '_row' });
        this.site.go('/races/' + _id);
    }
    protected openResult({ _id }: Entry): void {
        this.site.track('select_content', { content_type: 'result', item_id: _id, source: this.list() + '_result_row' });
        this.site.go('/results/' + _id);
    }
    // (inside the row, which opens the result)
    protected showLegs(event: Event, race: RaceWithResults, result: Entry): void {
        event.stopPropagation();
        void this.dialogs.open(LegsDialog, { race, result });
    }

    // ---- For admins ----

    protected tick({ _id }: Entry): void { this.ticked.update(ticked => flipped(ticked, _id)); }
    protected tickAll({ results }: RaceWithResults): void {
        const ids = results.map(({ _id }) => _id);
        this.ticked.update(ticked => ids.every(id => ticked.has(id)) ? new Set([...ticked].filter(id => !ids.includes(id))) : new Set([...ticked, ...ids]));
    }

    protected async editRace(event: Event, { _id }: RaceWithResults): Promise<void> {
        event.stopPropagation();
        // (which another race may have taken in)
        const saved = await this.forms.editRace(_id);
        if (saved) this.changed.emit([_id, saved._id]);
    }
    protected async addResult(event: Event, race: RaceWithResults): Promise<void> {
        event.stopPropagation();
        await this.forms.addResults(race.results[0]._id, saved => this.changed.emit(racesOf(saved, race)));
    }
    protected async editResult(event: Event, race: RaceWithResults, { _id }: Entry): Promise<void> {
        event.stopPropagation();
        const saved = await this.forms.editResult(_id);
        if (saved) this.changed.emit(racesOf(saved, race));
    }

    protected async removeRace(event: Event, { _id }: RaceWithResults): Promise<void> {
        event.stopPropagation();
        if (!await this.dialogs.confirm('Remove Race?', 'Are you sure you want to remove this race?')) return;
        try {
            await this.api.delete('raceinfos/' + _id);
        } catch {
            return this.site.notify(false, 'Error while deleting race!');
        }
        this.site.notify(true, 'Race deleted successfully!');
        this.site.track('admin_action', { action: 'race_delete' });
        this.changed.emit([_id]);
    }
    protected async removeResult(event: Event, race: RaceWithResults, result: Entry): Promise<void> {
        event.stopPropagation();
        if (await this.dialogs.confirm('Remove Result?', 'Are you sure you want to remove this result?')) await this.remove(race, [result]);
    }
    protected async removeTicked(event: Event, race: RaceWithResults, results: Entry[]): Promise<void> {
        event.stopPropagation();
        if (await this.dialogs.confirm('Delete Selected Results', 'Are you sure you want to delete all selected results?')) await this.remove(race, results);
    }

    private async remove(race: RaceWithResults, results: readonly Entry[]): Promise<void> {
        const done = await Promise.all(results.map(({ _id }) => this.api.delete('results/' + _id).then(() => true, () => false)));
        done.filter(Boolean).forEach(() => this.site.track('admin_action', { action: 'result_delete' }));
        if (done.includes(false)) this.site.notify(false, 'Error while deleting result!');
        else this.site.notify(true, results.length === 1 ? 'Result deleted successfully!' : results.length + ' results deleted successfully!');
        if (done.includes(true)) this.changed.emit([race._id]);
    }
}

const racesOf = (saved: SavedResult, { _id }: RaceWithResults): string[] => saved.race._id !== _id ? [_id, saved.race._id] : [_id];

function flipped(set: ReadonlySet<string>, id: string): Set<string> {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
}
