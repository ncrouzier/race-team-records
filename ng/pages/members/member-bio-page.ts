import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { ShowMore } from '../../shared/show-more';
import { Race, Result } from '../../shared/result';
import { Tooltip } from '../../shared/tooltip';
import { reason } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { FullMember, isOwn, memberOfPage } from './member';
import { MemberHeader, MemberTabs } from './member-header';
import { MemberResultsCard } from './member-results-card';
import { resultsOf } from './member-results';

// A member's own page: photo, awards, bio and results
@Component({
    selector: 'app-member-bio-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MemberHeader, MemberResultsCard, MemberTabs, ShowMore, SiteLink, Tooltip],
    templateUrl: './member-bio-page.html'
})
export class MemberBioPage {
    private readonly site = inject(SITE);
    private readonly user = inject(USER);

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

    protected editBio({ _id }: FullMember): void { void this.change(() => this.site.editBio(_id), 'The bio could not be saved.'); }
    protected editPhoto({ _id }: FullMember): void { void this.change(() => this.site.editPhoto(_id), 'The photo could not be saved.'); }

    protected async loadRaces(): Promise<void> {
        try {
            this.races.set(await this.site.cached('races') as Race[]);
            this.failed.set(false);
        } catch (error) {
            this.failed.set(true);
            this.site.reportError(error);
        }
    }

    private async change(form: () => PromiseLike<boolean>, refused: string): Promise<void> {
        try {
            if (await form()) await this.page.reload();
        } catch (error) {
            this.site.notify(false, reason(error, refused));
        }
    }
}
