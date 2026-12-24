import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { copyText } from '../../shared/clipboard';
import { DatePicker } from '../../shared/date-picker';
import { Day, addDays, midnight, today } from '../../shared/days';
import { Api } from '../../site/api';
import { SITE } from '../../site/site';
import { CopyButton } from './copy-button';
import { Note, ReportRace, htmlReport, llmReport, textReport } from './report';

const FIRST_DAY: Day = '2013-01-01';

// Admins: the team's results between two dates, to paste elsewhere (report.ts)
@Component({
    selector: 'app-report-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CopyButton, DatePicker, DatePipe, ReactiveFormsModule],
    templateUrl: './report-page.html',
    styleUrl: './report-page.scss'
})
export class ReportPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private readonly sanitizer = inject(DomSanitizer);

    protected readonly period = new FormGroup({
        from: new FormControl<Day | null>(addDays(today(), -6)),
        to: new FormControl<Day | null>(today())
    });
    private readonly days = toSignal(this.period.valueChanges, { initialValue: this.period.value });
    protected readonly ready = computed(() => {
        const { from, to } = this.days();
        return !!from && !!to && from >= FIRST_DAY && to >= FIRST_DAY;
    });
    protected readonly from = computed(() => this.days().from ? midnight(this.days().from!) : null);
    protected readonly to = computed(() => this.days().to ? midnight(this.days().to!) : null);

    protected readonly loading = signal(false);
    protected readonly races = signal<ReportRace[] | null>(null);
    protected readonly resultCount = computed(() => (this.races() ?? []).reduce((sum, { results }) => sum + results.length, 0));
    protected readonly llm = signal('');
    protected readonly html = signal('');
    protected readonly text = signal('');
    // Trusted, as Angular would take out the styles an email needs: it is made
    // by htmlReport(), which escapes the names, or typed here by the admin
    protected readonly rendered = computed(() => this.sanitizer.bypassSecurityTrustHtml(this.html()));

    protected async generate(): Promise<void> {
        const { from, to } = this.period.getRawValue();
        if (!from || !to || !this.ready() || this.loading()) return;
        this.loading.set(true);
        try {
            const [races, notes] = await Promise.all([
                this.api.get<ReportRace[]>('raceinfos', {
                    filters: { dateFrom: Date.parse(midnight(from)), dateTo: Date.parse(midnight(to)) }, sort: '-race.racedate -race.order race.racename'
                }),
                // The report goes ahead without them if they can't be loaded
                this.api.get<Note[]>('result-submissions/highlights', { from, to }).catch(() => [])
            ]);
            this.races.set(races);
            this.llm.set(JSON.stringify(llmReport(races, notes || [], { from, to }), null, 2));
            this.html.set(htmlReport(races));
            this.text.set(textReport(races));
        } catch {
            this.site.notify(false, 'The results could not be loaded.');
        }
        this.loading.set(false);
    }

    // With its text, for where a table cannot be pasted
    protected readonly copyRendered = (table: HTMLElement) => () => copyText(table.innerText, this.html());
}
