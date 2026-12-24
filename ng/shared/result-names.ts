import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SiteLink } from '../site/site-link';
import { Member, ageAt, nameOf } from './members';
import { Tooltip } from './tooltip';

// Who ran a result, linked to their page, with their ages that day in a
// tooltip (resultMembersNames, resultMembersNamesFull). cut: at most so many letters.
@Component({
    selector: 'result-members-names',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [SiteLink, Tooltip],
    template: ` <a class="hoverhand" siteLink [href]="'/members/' + members()[0]?.username" (click)="$event.stopPropagation()"><span [appTooltip]="ages()">{{ names() }}</span></a>`
})
export class ResultNames {
    readonly members = input.required<readonly Member[]>();
    readonly date = input.required<string>();
    readonly cut = input(Infinity);

    protected readonly names = computed(() => {
        const names = this.members().map(nameOf).join(', ');
        return names.length > this.cut() ? names.slice(0, this.cut()) + '...' : names;
    });
    protected readonly ages = computed(() => this.members().map(member => nameOf(member) + ' (' + ageAt(member.dateofbirth!, this.date()) + ')').join(' , '));
}
