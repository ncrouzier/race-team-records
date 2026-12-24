import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { keep, recall } from '../../shared/kept';
import { Api } from '../../site/api';
import { USER } from '../../site/site';
import { Choice, Choices, Look, Sex, choicesOf, lookOf } from './runner';

const KEPT = 'tools.agegrade.runner';

// What the runner on the podium looks like: kept by this browser, and with the
// account of who is logged in, so that it follows them to another
@Injectable({ providedIn: 'root' })
export class RunnerLooks {
    private readonly api = inject(Api);
    private readonly user = inject(USER);
    readonly choices = signal<Choices>(choicesOf(recall(KEPT)));
    // Decided once: what is random must not change with each key of a time
    private readonly decided = new Map<Sex, { choice: Choice; look: Look }>();
    private asked = false;

    constructor() {
        effect(() => {
            if (!this.user() || this.asked) return;
            this.asked = true;
            untracked(() => void this.fromAccount());
        });
    }

    look(sex: Sex): Look {
        const choice = this.choices()[sex], before = this.decided.get(sex);
        if (before?.choice === choice) return before.look;
        const look = lookOf(choice, sex);
        this.decided.set(sex, { choice, look });
        return look;
    }

    save(sex: Sex, choice: Choice): void {
        this.choices.update(choices => ({ ...choices, [sex]: choice }));
        keep(KEPT, this.choices());
        // (refused: this browser has it anyway)
        if (this.user()) this.api.put('users/me/runner-style', { runnerStyle: this.choices() }).catch(() => {});
    }

    private async fromAccount(): Promise<void> {
        const { runnerStyle: kept } = await this.api.get<{ runnerStyle?: Partial<Choices> }>('users/me/runner-style').catch(() => ({ runnerStyle: undefined }));
        if (!kept?.male && !kept?.female) return;
        const theirs = choicesOf(kept);
        this.choices.update(({ male, female }) => ({ male: kept.male ? theirs.male : male, female: kept.female ? theirs.female : female }));
        keep(KEPT, this.choices());
    }
}
