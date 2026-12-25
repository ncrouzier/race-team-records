import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { dayOf, midnight } from '../../shared/days';
import { Api } from '../../site/api';
import { SITE } from '../../site/site';
import { ReportRace, htmlReport } from './report';

// /mcrrcreport?from&to: the team's results between two dates as a table to
// paste in an email. A click selects it all.
@Component({
    selector: 'app-email-report-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="jumbotron">
            <div style="display: flow-root; padding: 0 15px;">
                Report
                <div #table style="background-color:#FFF;width:430px;height:600px;overflow: scroll;" (click)="selectAll(table)" [innerHTML]="html()"></div>
            </div>
        </div>
    `
})
export class EmailReportPage {
    private readonly races = signal<ReportRace[] | null>(null);
    private readonly sanitizer = inject(DomSanitizer);
    // Trusted, as Angular would take out the styles an email needs: htmlReport()
    // escapes the names
    protected readonly html = computed(() => this.races() && this.sanitizer.bypassSecurityTrustHtml(htmlReport(this.races()!, '<tr style="height: 30px;"></tr>')));

    constructor() {
        const site = inject(SITE), [from, to] = ['from', 'to'].map(name => dayOf(site.param(name)));
        if (!from || !to) return;
        void inject(Api).get<ReportRace[]>('raceinfos', {
            filters: { dateFrom: Date.parse(midnight(from)), dateTo: Date.parse(midnight(to)) }, sort: '-racedate -order racename'
        }).then(races => this.races.set(races), () => site.notify(false, 'The results could not be loaded.'));
    }

    protected selectAll(table: HTMLElement): void { getSelection()?.selectAllChildren(table); }
}
