import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { ShowMore } from '../../shared/show-more';
import { Race, Result } from '../../shared/result';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { BioDialog } from './bio-dialog';
import { FullMember, isOwn, memberOfPage } from './member';
import { MemberHeader, MemberTabs } from './member-header';
import { MemberResultsCard } from './member-results-card';
import { resultsOf } from './member-results';
import { PhotoDialog } from './photo-dialog';

// A member's own page: photo, awards, bio and results
@Component({
    selector: 'app-member-bio-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MemberHeader, MemberResultsCard, MemberTabs, ShowMore, SiteLink, Tooltip],
    templateUrl: './member-bio-page.html',
    styleUrl: './member-bio-page.scss'
})
export class MemberBioPage {
    private readonly site = inject(SITE);
    private readonly user = inject(USER);
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);

    private readonly page = memberOfPage();
    protected readonly member = this.page.member;
    private readonly races = signal<Race[] | null>(null);
    protected readonly failed = signal(false);
    protected readonly results = computed<Result[] | null>(() => {
        const id = this.member()?._id, races = this.races();
        return id && races ? resultsOf(races, id) : null;
    });
    // Theirs to change, or an admin's
    protected readonly mine = computed(() => this.user()?.role === 'admin' || (!!this.member() && isOwn(this.user(), this.member()!)));
    // Again only for another photo: the browser says nothing when a member is
    // reloaded with the same one
    private readonly picture = computed(() => this.member()?.pictureLink);
    protected readonly pictureLoading = linkedSignal(() => { this.picture(); return true; });

    constructor() { void this.loadRaces(); }

    protected async reload(): Promise<void> { await Promise.all([this.page.reload(), this.loadRaces()]); }

    protected yearOf(text = ''): string {
        const years = text.match(/\b(19|20)\d{2}\b/g);
        return years ? years[years.length - 1] : '';
    }

    protected async editBio({ _id, bio }: FullMember): Promise<void> {
        const changed = await this.dialogs.open<{ bio: string }, BioDialog>(BioDialog, { bio }, { keepOpen: true });
        if (!changed) return;
        try {
            await this.api.put('members/' + _id + '/bio', changed);
            await this.page.reload();
        } catch (error) {
            this.site.notify(false, reason(error, 'The bio could not be saved.'));
        }
    }

    // (no Escape: a photo may be on its way)
    protected async editPhoto(member: FullMember): Promise<void> {
        const changed = await this.dialogs.open<boolean, PhotoDialog>(PhotoDialog, { member }, { size: null, className: 'photo-edit-window', keepOpen: true, noEscape: true });
        if (changed) await this.page.reload().catch(error => this.site.reportError(error));
    }

    protected async loadRaces(): Promise<void> {
        try {
            this.races.set(await this.site.cached('races') as Race[]);
            this.failed.set(false);
        } catch (error) {
            this.failed.set(true);
            this.site.reportError(error);
        }
    }
}
