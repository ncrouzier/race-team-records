import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Api } from '../../../site/api';
import { RaceDraft, raceKey } from './values';

const PAUSE_MS = 400;

// In the result form: whether saving adds to a race on the site or makes a new
// one, which can be ticked as a club race. One on the site keeps its own flag:
// that is changed in the race form.
@Component({
    selector: 'app-club-flag',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule],
    template: `
        @if (state(); as state) {
            <div class="new-race-club-flag">
                @if (state.race; as race) {
                    <span class="nrc-existing">
                        <i class="fa fa-flag-checkered"></i> Race already on the site
                        <span class="site-tag" [class]="race.clubRace ? 'site-tag-info' : 'site-tag-muted'">
                            {{ race.clubRace ? 'MCRRC club race' : 'not a club race' }}</span>
                    </span>
                } @else {
                    <span class="nrc-new">
                        <span class="nrc-label"><i class="fa fa-plus-circle"></i> New race</span>
                        <label class="nrc-check"><input type="checkbox" [formControl]="flag()" (change)="tickedFor = key()"> MCRRC club race</label>
                    </span>
                }
            </div>
        }
    `,
    styleUrl: './club-flag.scss'
})
export class ClubFlag {
    readonly race = input.required<RaceDraft>();
    readonly flag = input.required<FormControl<boolean>>();
    // Editing a result, a change to the race makes a new one: it keeps the flag
    // of the race it was. Adding results, each new race starts without it.
    readonly edit = input(false);

    protected readonly state = signal<{ race: { clubRace?: boolean } | null } | null>(null);
    protected readonly key = computed(() => {
        const race = this.race();
        return race.racedate && race.location?.country && race.racetype?._id ? raceKey(race) : '';
    });
    protected tickedFor = '';
    private readonly api = inject(Api);
    private latest = 0;

    constructor() {
        effect(onCleanup => {
            const known = this.key();
            const timer = setTimeout(() => void this.look(known), known ? PAUSE_MS : 0);
            onCleanup(() => clearTimeout(timer));
        });
    }

    private async look(key: string): Promise<void> {
        const mine = ++this.latest;
        const answer = key ? await this.api.post<{ complete: boolean; race: { clubRace?: boolean } | null }>('races/match',
            { race: { ...untracked(this.race), _id: undefined } }).catch(() => null) : null;
        if (mine !== this.latest) return;
        this.state.set(answer?.complete ? { race: answer.race } : null);
        if (answer?.complete && !answer.race && !this.edit() && this.tickedFor !== key) this.flag().setValue(false);
    }
}
