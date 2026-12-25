import { ChangeDetectionStrategy, Component, OnInit, computed, input, signal } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { COLORS, Choice, HairStyle, Look, Part, Sex, anyLook, hairFor, lookOf } from './runner';
import { RunnerFigure } from './runner-figure';

// A color field needs one to open on, even while the choice is "random"
const FIRST: Record<Part, string> = { skin: COLORS.skin[1], hair: COLORS.hair[2], shorts: COLORS.shorts[0], shoes: COLORS.shoes[0] };

// How the runner on the podium looks: each part one of the colors offered, any
// other, or left to chance
@Component({
    selector: 'app-looks-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RunnerFigure],
    templateUrl: './looks-dialog.html',
    styleUrl: './looks-dialog.scss'
})
export class LooksDialog implements DialogContent<Choice>, OnInit {
    readonly sex = input.required<Sex>();
    readonly teamKit = input(false);
    readonly before = input.required<Choice>();
    close!: (result?: Choice) => void;

    protected readonly choice = signal<Choice>(anyLook());
    // One roll of what is random
    protected readonly look = signal<Look>(null!);
    protected readonly custom = signal<Record<Part, string>>(FIRST);
    protected readonly female = computed(() => this.sex() === 'female');
    protected readonly styles = computed<readonly HairStyle[]>(() => hairFor(this.sex()));
    protected readonly parts: { part: Part; title: string; colors: readonly string[] }[] = [
        { part: 'skin', title: 'Skin tone', colors: COLORS.skin }, { part: 'hair', title: 'Hair colour', colors: COLORS.hair },
        { part: 'shorts', title: 'Shorts', colors: COLORS.shorts }, { part: 'shoes', title: 'Shoes', colors: COLORS.shoes }
    ];

    ngOnInit(): void {
        const before = this.before();
        const color = (part: Part) => before[part] === 'random' ? FIRST[part] : before[part];
        this.custom.set({ skin: color('skin'), hair: color('hair'), shorts: color('shorts'), shoes: color('shoes') });
        this.change(before);
    }

    protected change(changes: Partial<Choice>): void {
        this.choice.update(choice => ({ ...choice, ...changes }));
        this.roll();
    }
    protected color(part: Part, color: string): void {
        this.custom.update(custom => ({ ...custom, [part]: color }));
        this.change({ [part]: color });
    }
    protected random(part: Part): void { this.change({ [part]: 'random' }); }
    protected roll(): void { this.look.set(lookOf(this.choice(), this.sex())); }
    protected reset(): void { this.change(anyLook()); }
    protected save(): void { this.close(this.choice()); }
}
