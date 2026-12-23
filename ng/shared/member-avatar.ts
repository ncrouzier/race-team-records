import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { SITE } from '../site/site';

// A member's round photo, over their initials for want of one. Off-screen ones
// load when scrolled to. (memberAvatarDirective.js, whose element's name it
// keeps, for the styles.)
//   <member-avatar [member]="member" [size]="52" />
@Component({
    selector: 'member-avatar',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<span class="member-avatar" [style.width.px]="size()" [style.height.px]="size()" [style.font-size.px]="fontSize()"
        ><span class="member-avatar-initials">{{ initials() }}</span
        >@if (photo(); as url) {@if (url !== broken()) {<img [src]="url" alt="" loading="lazy" (error)="broken.set(url)">}}</span>`
})
export class MemberAvatar {
    readonly member = input.required<{ _id: string; firstname: string; lastname: string; profileThumbUrl?: string }>();
    readonly size = input(40);

    protected readonly fontSize = computed(() => Math.round(this.size() * 0.36));
    protected readonly initials = computed(() => ((this.member().firstname || '').charAt(0) + (this.member().lastname || '').charAt(0)).toUpperCase());
    // (not every list of members comes with their photos)
    private readonly found = signal<string | null>(null);
    protected readonly photo = computed(() => this.member().profileThumbUrl || this.found());
    protected readonly broken = signal<string | null>(null);

    private readonly site = inject(SITE);

    constructor() {
        effect(() => {
            const { _id, profileThumbUrl } = this.member();
            this.found.set(null);
            if (profileThumbUrl) return;
            this.site.photoOf(_id).then(url => { if (untracked(this.member)._id === _id) this.found.set(url); }, () => {});
        });
    }
}
