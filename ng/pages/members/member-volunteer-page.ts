import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { Api } from '../../site/api';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { SearchBox } from '../../shared/search-box';
import { memberOfPage } from './member';
import { MemberHeader, MemberTabs } from './member-header';
import { Job, firstYear, jobsShown, yearsOf } from './volunteering';

// What a member did as a volunteer
@Component({
    selector: 'app-member-volunteer-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, MemberHeader, MemberTabs, SearchBox, SiteLink],
    templateUrl: './member-volunteer-page.html',
    styleUrl: './member-volunteer-page.scss'
})
export class MemberVolunteerPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);

    private readonly page = memberOfPage();
    protected readonly member = this.page.member;
    protected readonly reload = this.page.reload;
    private readonly memberId = computed(() => this.member()?._id);

    protected readonly jobs = signal<Job[] | null>(null);
    protected readonly failed = signal(false);
    protected readonly years = computed(() => yearsOf(this.jobs() ?? []));
    protected readonly year = linkedSignal(() => firstYear(this.years(), new Date().getFullYear()));
    protected readonly search = signal('');
    protected readonly shown = computed(() => jobsShown(this.jobs() ?? [], this.year(), this.search()));

    constructor() {
        effect(() => {
            const id = this.memberId();
            if (id) untracked(() => void this.load(id));
        });
    }

    protected pickYear(value: string): void { this.year.set(value ? Number(value) : null); }

    private async load(id: string): Promise<void> {
        try {
            this.jobs.set(await this.api.get<Job[]>('members/' + id + '/volunteerjobs'));
        } catch (error) {
            this.failed.set(true);
            this.site.reportError(error);
        }
    }
}
