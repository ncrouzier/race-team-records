import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, inject, input } from '@angular/core';
import { SITE } from '../../site/site';

// The runner on the podium, still AngularJS (agePodiumDirective.js), with the
// dialog to change their looks. Nobody on it without a percentage.
@Component({
    selector: 'app-podium', changeDetection: ChangeDetectionStrategy.OnPush, host: { 'style': 'display: contents' }, template: ''
})
export class Podium implements OnDestroy {
    readonly percent = input.required<number | null>();
    readonly sex = input.required<string | null>();

    private readonly podium = inject(SITE).podium(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);

    constructor() { effect(() => this.podium.show(this.percent(), this.sex())); }
    ngOnDestroy(): void { this.podium.remove(); }
}
