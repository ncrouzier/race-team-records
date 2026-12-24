import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, computed, contentChild, inject, input } from '@angular/core';
import { HoverLit } from '../../shared/hover-lit';
import { ownMemberId } from '../../shared/members';
import { USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';

export interface Ranked { id: string; name: string; username: string }

// Members in order, the visitor's own row marked, with what earned them the
// place at the right and, if there is more to say, under their name:
//   <ul [appRankedMembers]="stats.mostMiles">
//       <ng-template #under let-member>{{ member.races }} races</ng-template>
//       <ng-template #beside let-member>{{ member.miles }} miles</ng-template>
//   </ul>
@Component({
    selector: 'ul[appRankedMembers]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [HoverLit, NgTemplateOutlet, SiteLink],
    host: { 'class': 'list-group', 'style': 'margin: 0; border: none;' },
    template: `
        @for (member of rows(); track member.id) {
            <li class="list-group-item text-left" style="border: none;" appHoverLit [class.my-member-row]="member.id === own()">
                <div class="row">
                    <div class="col-sm-8">
                        <strong>{{ $index + 1 }}. <a siteLink [href]="'/members/' + member.username">{{ member.name }}</a></strong>
                        @if (under(); as under) {<br><small><ng-container [ngTemplateOutlet]="under" [ngTemplateOutletContext]="{ $implicit: member }" /></small>}
                    </div>
                    <div class="col-sm-4 text-right"><ng-container [ngTemplateOutlet]="beside()" [ngTemplateOutletContext]="{ $implicit: member }" /></div>
                </div>
            </li>
        }
    `
})
export class RankedMembers {
    readonly rows = input.required<readonly Ranked[]>({ alias: 'appRankedMembers' });
    protected readonly under = contentChild<TemplateRef<unknown>>('under');
    protected readonly beside = contentChild.required<TemplateRef<unknown>>('beside');

    private readonly user = inject(USER);
    protected readonly own = computed(() => ownMemberId(this.user()));
}
