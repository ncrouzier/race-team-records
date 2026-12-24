import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { START } from '../site/start';

// The round photo of who is signed in, over their initials (or the first letter
// of their account) for want of one
@Component({
    selector: 'span[appUserAvatar]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'member-avatar nav-avatar' },
    template: `<span class="member-avatar-initials">{{ initials }}</span>@if (photo && !broken()) {<img [src]="photo" alt="" (error)="broken.set(true)">}`
})
export class UserAvatar {
    private readonly member = START.user?.member;
    protected readonly initials = (this.member ? (this.member.firstname || '').charAt(0) + (this.member.lastname || '').charAt(0) : (START.user?.username || '').charAt(0)).toUpperCase();
    protected readonly photo = this.member?.hasPhoto ? '/api/members/' + this.member._id + '/thumbnail.jpg' : null;
    protected readonly broken = signal(false);
}
