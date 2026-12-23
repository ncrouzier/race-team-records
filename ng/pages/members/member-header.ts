import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ageAt, categoryOf, genderOf, nameOf } from '../../shared/members';
import { Api, reason } from '../../site/api';
import { Dialogs } from '../../shared/dialogs';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { FullMember, isOwn, isStaff } from './member';
import { membershipText } from './membership';

// The top of each page about a member: who they are, and the tabs to the others
//   <div class="row text-center member-page-header" [appMemberHeader]="member" (edited)="reload()"></div>
//   <div class="row text-center member-navigation-buttons" [appMemberTabs]="member" active="bio"></div>
@Component({
    selector: '[appMemberHeader]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <h2 class="member-name">{{ nameOf(member()) }}</h2>
        <div class="member-meta">
            <div class="member-attrs">
                <span class="member-attr">{{ categoryOf(member()) }} {{ genderOf(member()) }}</span>
                @if (age() !== null) {<span class="member-attr">Age {{ age() }}</span>}
            </div>
            @if (user()?.role === 'admin') {
                <span class="member-admin-actions">
                    <i class="hoverhand fa fa-pencil-square-o" (click)="edit()" title="edit user"></i>
                    <i class="hoverhand fa fa-trash" (click)="remove()" title="remove user"></i>
                </span>
            }
        </div>
        <div class="member-since">{{ membershipText(member().membershipDates) }}</div>
    `
})
export class MemberHeader {
    readonly member = input.required<FullMember>({ alias: 'appMemberHeader' });
    readonly edited = output();

    private readonly site = inject(SITE);
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    protected readonly user = inject(USER);
    protected readonly nameOf = nameOf;
    protected readonly categoryOf = categoryOf;
    protected readonly genderOf = genderOf;
    protected readonly membershipText = membershipText;
    protected readonly age = computed(() => {
        const { dateofbirth } = this.member();
        return dateofbirth && isStaff(this.user()) ? ageAt(dateofbirth, new Date()) : null;
    });

    protected async edit(): Promise<void> {
        try {
            if (await this.site.editMember(this.member()._id)) this.edited.emit();
        } catch (error) {
            this.site.notify(false, reason(error, 'The member could not be saved.'));
        }
    }

    protected async remove(): Promise<void> {
        if (!await this.dialogs.confirm('Remove Member?', 'Are you sure you want to remove this member?')) return;
        try {
            await this.api.delete('members/' + this.member()._id);
            this.site.go('/members');
        } catch (error) {
            this.site.notify(false, reason(error, 'The member could not be removed.'));
        }
    }
}

const TABS = [
    { path: 'bio', icon: 'fa-user', title: 'Bio & Results' }, { path: 'stats', icon: 'fa-bar-chart', title: 'Statistics' },
    { path: 'records', icon: 'fa-star', title: 'Records' }, { path: 'head-to-head', icon: 'fa-trophy', title: 'Head-to-Head' },
    { path: 'volunteer-jobs', icon: 'fa-heart', title: 'Volunteer Jobs' }
];
export type MemberTab = 'bio' | 'stats' | 'records' | 'head-to-head' | 'volunteer-jobs';

@Component({
    selector: '[appMemberTabs]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [SiteLink],
    host: { style: 'margin-bottom: 20px;' },
    template: `<div class="btn-group" role="group">
        @for (tab of tabs(); track tab.path) {<a siteLink [href]="'/members/' + member().username + '/' + tab.path" class="btn btn-primary" [class.active]="tab.path === active()"
            ><i class="fa {{ tab.icon }}"></i> {{ tab.title }}</a>}
    </div>`
})
export class MemberTabs {
    readonly member = input.required<FullMember>({ alias: 'appMemberTabs' });
    readonly active = input.required<MemberTab>();

    private readonly user = inject(USER);
    // Their volunteer jobs: for themselves, captains and admins
    protected readonly tabs = computed(() => TABS.filter(({ path }) =>
        path !== 'volunteer-jobs' || path === this.active() || isStaff(this.user()) || isOwn(this.user(), this.member())));
}
