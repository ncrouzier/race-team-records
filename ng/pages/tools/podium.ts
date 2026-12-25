import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { TEAM_KIT } from './age-grade';
import { Choice, EMBERS, FIREWORKS, INNER_FLAMES, OUTER_FLAMES, SPOTS, levelAt, sexKey } from './runner';
import { RunnerFigure } from './runner-figure';
import { RunnerLooks } from './runner-looks';
import { LooksDialog } from './looks-dialog';

// The step an age grade reaches, with a runner on it: nobody without a
// percentage. A drawing (SVG), which the styles color for each class.
@Component({
    selector: 'app-podium',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RunnerFigure],
    templateUrl: './podium.html',
    styleUrl: './podium.scss'
})
export class Podium {
    readonly percent = input.required<number | null>();
    readonly sex = input.required<string | null>();

    private readonly looks = inject(RunnerLooks);
    private readonly dialogs = inject(Dialogs);
    private readonly who = computed(() => sexKey(this.sex()));

    protected readonly level = computed(() => this.percent() === null ? null : levelAt(this.percent()!));
    protected readonly female = computed(() => this.who() === 'female');
    protected readonly teamKit = computed(() => (this.percent() ?? 0) >= TEAM_KIT);
    protected readonly look = computed(() => this.looks.look(this.who()));
    // By the styles, not an attribute, so that the runner glides from step to step
    protected readonly spot = computed(() => {
        const { x, y } = SPOTS[this.level() ?? 'local'];
        return 'translate(' + x + 'px, ' + y + 'px)';
    });
    protected readonly label = computed(() => this.level() ? 'Podium showing ' + this.percent()!.toFixed(1) + '%, ' + this.level() + ' class' : 'Age grade podium');

    // 2nd, 1st and 3rd, from left to right
    protected readonly steps = [
        { level: 'national', x: 76, y: 128, height: 64, name: 'silver', middle: 117, percent: '80%' },
        { level: 'world', x: 160, y: 100, height: 92, name: 'gold', middle: 201, percent: '90%+' },
        { level: 'regional', x: 245, y: 150, height: 42, name: 'bronze', middle: 286, percent: '70%' }
    ];
    protected readonly names = [
        { level: 'local', x: 36, name: 'Local' }, { level: 'national', x: 117, name: 'National' },
        { level: 'world', x: 201, name: 'World' }, { level: 'regional', x: 286, name: 'Regional' }
    ];
    protected readonly fireworks = FIREWORKS;
    protected readonly outerFlames = OUTER_FLAMES;
    protected readonly innerFlames = INNER_FLAMES;
    protected readonly embers = EMBERS;
    // On the upper outer corner of the bib, which is higher and narrower on a woman
    protected readonly rosette = computed(() => this.female() ? 'translate(10.00 -5.80)' : 'translate(10.60 -1.80)');

    protected async choose(): Promise<void> {
        const sex = this.who();
        const choice = await this.dialogs.open<Choice, LooksDialog>(LooksDialog, { sex, teamKit: this.teamKit(), before: this.looks.choices()[sex] });
        if (choice) this.looks.save(sex, choice);
    }
}
