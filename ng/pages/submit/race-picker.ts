import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { switchMap, startWith } from 'rxjs';
import { today } from '../../shared/days';
import { OpenList } from './open-list';
import { SiteRace, dayLabel, racesNamed } from './submit';

// A race's name: the site's recent ones under it, or any other typed
//   <app-race-picker field="racename" listId="race-list" [control]="form.controls.racename" [races]="races()" [linked]="!!raceId()"
//       placeholder="…" (picked)="pick($event)" (typed)="unlink()" />
@Component({
    selector: 'app-race-picker',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule],
    template: `
        <div class="srf-picker">
            <input type="text" class="form-control" [id]="field()" [formControl]="control()" maxlength="300" [placeholder]="hint()" autocomplete="off"
                (focus)="list.open.set(true)" (input)="list.show(); typed.emit()" (keydown)="list.press($event)" (blur)="list.closeSoon()"
                role="combobox" [attr.aria-controls]="listId()" [attr.aria-expanded]="list.open() && matches().length > 0">
            <ul class="srf-picker-list srf-dist-list" [id]="listId()" role="listbox" [class.is-hidden]="!list.open() || !matches().length">
                <li class="srf-dist-header" role="presentation">{{ text().trim() ? 'Races on the site' : 'Recent races' }}</li>
                @for (race of matches(); track race._id; let i = $index) {
                    <li role="option" class="srf-event-row" [attr.aria-selected]="i === list.active()" [class.is-active]="i === list.active()"
                        (mousedown)="$event.preventDefault(); pick(race)" (mouseenter)="list.active.set(i)">
                        <span>{{ race.racename }}@if (race.clubRace) { <img class="club-mark" src="/images/mcrrc_logo_256.png" alt="MCRRC club race" title="MCRRC club race">}</span>
                        <small class="srf-event-meta">{{ about(race) }}</small>
                    </li>
                }
            </ul>
        </div>
    `,
    styleUrl: './race-picker.scss'
})
export class RacePicker {
    readonly field = input.required<string>();
    readonly listId = input.required<string>();
    readonly hint = input('');
    readonly control = input.required<FormControl<string>>();
    readonly races = input.required<readonly SiteRace[]>();
    // One was picked: nothing more to offer
    readonly linked = input(false);
    readonly picked = output<SiteRace>();
    // Typing again: it is now a race by name
    readonly typed = output<void>();

    protected readonly text = toSignal(toObservable(this.control).pipe(switchMap(control => control.valueChanges.pipe(startWith(control.value)))), { initialValue: '' });
    protected readonly matches = computed(() => this.linked() ? [] : racesNamed(this.races(), this.text(), today()));
    protected readonly list = new OpenList(() => this.matches().length, i => this.pick(this.matches()[i]));

    protected about({ racedate, distance, location, state }: SiteRace): string {
        return [dayLabel(racedate), distance, state || location?.state || location?.country].filter(Boolean).join(' · ');
    }

    protected pick(race: SiteRace): void {
        this.list.close();
        this.picked.emit(race);
    }
}
