import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, model, output, signal } from '@angular/core';
import { OpenList } from './open-list';
import { Listed, NOBODY, Runner, named } from './submit';

// Who is sending: found in the current roster; not on it, among the past
// members; not there either, by a name typed.
//   <app-runner-picker [(runner)]="runner" [members]="members" [pastMembers]="past" [error]="errors().runner" (changed)="check()" />
@Component({
    selector: 'app-runner-picker',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="srf-runner" [class.has-error]="error()">
            @if (runner().notListed) {
                <div>
                    <label class="srf-label" for="runner-name">Your full name</label>
                    <input #name type="text" class="form-control srf-runner-name-input" id="runner-name" [value]="runner().runnerName" (input)="write(name.value)"
                        autocomplete="name" maxlength="300">
                    <p class="form-text">Can't find your name? This submission is for team members only. If for some reason you're not on the list, just type your name here.</p>
                    <button type="button" class="srf-link-btn" (click)="setNotListed(false)">Pick my name from the list instead</button>
                </div>
            } @else if (runner().memberId) {
                <div class="srf-runner-picked">
                    <i class="fa fa-user-circle"></i>
                    <span class="srf-runner-name">{{ chosen()?.name }}</span>
                    @if (isPast()) {<span class="site-tag site-tag-muted srf-past-tag">past member</span>}
                    <button type="button" class="srf-link-btn srf-change" (click)="change()">Change</button>
                </div>
            } @else {
                <div class="srf-picker">
                    <label class="srf-label" for="runner-search">{{ past() ? 'Past team members' : 'Your name' }}</label>
                    @if (past()) {<p class="form-text srf-past-hint">Raced for the team before? Find your name here.</p>}
                    <input #search type="text" class="form-control srf-runner-search" id="runner-search" [value]="typed()" (input)="typed.set(search.value); list.show()"
                        (focus)="list.open.set(true)" (keydown)="list.press($event)" (blur)="list.closeSoon()"
                        [placeholder]="past() ? 'Search past team members…' : 'Start typing your name…'" autocomplete="off" spellcheck="false"
                        role="combobox" aria-controls="runner-list" [attr.aria-expanded]="list.open() && matches().length > 0">
                    <ul class="srf-picker-list" id="runner-list" role="listbox" [class.is-hidden]="!list.open() || !matches().length">
                        @for (one of matches(); track one._id; let i = $index) {
                            <li role="option" [attr.aria-selected]="i === list.active()" [class.is-active]="i === list.active()"
                                (mousedown)="$event.preventDefault(); pick(one)" (mouseenter)="list.active.set(i)">{{ one.name }}</li>
                        }
                    </ul>
                    <div class="srf-picker-empty" [class.is-hidden]="!list.open() || typed().trim().length < 2 || matches().length">
                        {{ past() ? 'No past member by that name.' : 'No current team member by that name.' }}
                    </div>
                    <div class="srf-picker-links">
                        @if (past()) {
                            <button type="button" class="srf-link-btn" (click)="setNotListed(true)">Not on this list either? Type your name</button>
                            {{ ' ' }}
                            <button type="button" class="srf-link-btn srf-link-muted" (click)="setPast(false)">Back to current members</button>
                        } @else {
                            <button type="button" class="srf-link-btn" (click)="pastMembers().length ? setPast(true) : setNotListed(true)">I'm not on the list</button>
                        }
                    </div>
                </div>
            }
            @if (error()) {<div class="srf-field-error">{{ error() }}</div>}
        </div>
    `,
    styleUrl: './runner-picker.scss'
})
export class RunnerPicker {
    readonly runner = model.required<Runner>();
    readonly members = input.required<readonly Listed[]>();
    readonly pastMembers = input.required<readonly Listed[]>();
    readonly error = input('');
    // Another one: what is wrong with it, and what the site has of theirs, is
    // no longer so
    readonly changed = output<void>();
    // Something typed or tapped: the message may go
    readonly touched = output<void>();

    protected readonly typed = signal('');
    // Searching the past members rather than the current ones
    protected readonly past = signal(false);
    protected readonly matches = computed(() => named(this.past() ? this.pastMembers() : this.members(), this.typed()));
    protected readonly list = new OpenList(() => this.matches().length, i => this.pick(this.matches()[i]));
    protected readonly isPast = computed(() => this.pastMembers().some(({ _id }) => _id === this.runner().memberId));
    protected readonly chosen = computed(() => [...this.members(), ...this.pastMembers()].find(({ _id }) => _id === this.runner().memberId));

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly injector = inject(Injector);

    protected pick({ _id }: Listed): void {
        this.typed.set('');
        this.list.close();
        this.become({ memberId: _id });
    }

    protected change(): void {
        this.past.set(this.isPast());
        this.become({ memberId: '' });
        this.focus();
    }

    protected setPast(past: boolean): void {
        this.past.set(past);
        this.typed.set('');
        this.touched.emit();
        this.focus();
    }

    protected setNotListed(notListed: boolean): void {
        if (!notListed) this.past.set(false);
        this.become({ notListed });
        this.focus();
    }

    protected write(runnerName: string): void {
        this.runner.set({ ...this.runner(), runnerName });
        this.touched.emit();
    }

    private become(part: Partial<Runner>): void {
        this.runner.set({ ...NOBODY, ...this.runner(), ...part });
        this.touched.emit();
        this.changed.emit();
    }

    private focus(): void {
        afterNextRender(() => this.element.querySelector('input')?.focus(), { injector: this.injector });
    }
}
