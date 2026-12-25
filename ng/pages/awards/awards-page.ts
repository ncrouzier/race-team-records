import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MemberAvatar } from '../../shared/member-avatar';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { AwardYear, awardsByYear } from './awards';

// Under the Stats pages' tabs (ng/frame/stats-frame.ts)
@Component({
    selector: 'app-awards-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MemberAvatar, SiteLink],
    template: `
        <div class="jumbotron racing-stats-page awards-stats-page">

            <!-- Awards Content -->
            <div class="awards-content">
                <h2 class="awards-title"><i class="fa fa-trophy"></i> ROY &amp; MUTROY Awards</h2>

                @if (!years()) {
                    <div class="text-center" style="padding: 40px;">
                        <i class="fa fa-spinner fa-spin fa-2x"></i>
                    </div>
                }

                @if (years()?.length === 0) {
                    <div class="text-muted text-center" style="padding: 40px;">
                        No awards found.
                    </div>
                }

                @for (year of years(); track year.year) {
                    <div class="member-card awards-year">
                        <div class="member-card-header">
                            <h3>{{ year.year }}</h3>
                            <span class="member-results-count">{{ year.awards.length }}
                                award{{ year.awards.length === 1 ? '' : 's' }}</span>
                        </div>
                        <div class="awards-grid">
                            @for (award of year.awards; track $index) {
                                <a class="award-tile" [class.award-tile-mutroy]="award.type === 'MUTROY'" siteLink [href]="'/members/' + award.member.username">
                                    <span class="award-tile-photo">
                                        <member-avatar [member]="award.member" [size]="52" />
                                        @if (award.img) {<span class="award-tile-badge"><img [src]="award.img" alt=""></span> }
                                    </span>
                                    <span class="award-tile-text">
                                        <span class="award-tile-name">{{ award.member.firstname }} {{ award.member.lastname }}</span>
                                        <span class="award-tile-type">{{ award.type }}@if (award.category) {<span> &middot; {{ award.category }}</span>}</span>
                                    </span>
                                </a>
                            }
                        </div>
                    </div>
                }
            </div>
        </div>
    `,
    styleUrl: './awards-page.scss'
})
export class AwardsPage {
    private readonly site = inject(SITE);
    protected readonly years = signal<AwardYear[] | null>(null);

    constructor() { void this.load(); }

    private async load(): Promise<void> {
        try {
            this.years.set(awardsByYear(await this.site.cached('membersWithAwards') as Parameters<typeof awardsByYear>[0]));
        } catch (error) {
            this.site.reportError(error);
        }
    }
}
