import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { StandardsRow, StandardsTable, TableInfo, formatSeconds, toCsv } from './standards';

type Choice = Pick<TableInfo, 'sex' | 'type' | 'version'>;

// Admins: the standards results are graded with, to look at and export
@Component({
    selector: 'app-age-grading-tables-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './age-grading-tables-page.html',
    styleUrl: './age-grading-tables-page.scss'
})
export class AgeGradingTablesPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);

    protected readonly tables = signal<TableInfo[]>([]);
    protected readonly shown = signal<Choice | null>(null);
    protected readonly table = signal<StandardsTable | null>(null);
    protected readonly loading = signal(true);
    protected readonly refreshing = signal(false);
    protected readonly inSeconds = signal(false);

    protected readonly types = computed(() => [...new Set(this.tables().map(({ type }) => type))]);
    protected readonly info = computed(() => {
        const shown = this.shown();
        return shown && this.tables().find(({ sex, type, version }) => sex === shown.sex && type === shown.type && version === shown.version);
    });

    constructor() {
        onlyFor(['admin'], () => void this.start());
    }

    // The track and the road each have versions of their own
    protected versionsOf(type: string): (string | number)[] {
        return [...new Set(this.tables().filter(table => table.type === type).map(({ version }) => version))];
    }

    protected choose(change: Partial<Choice>): void {
        const before = this.shown()!;
        const choice = { ...before, ...change };
        const versions = this.versionsOf(choice.type);
        if (!versions.includes(choice.version)) choice.version = versions[0];
        if (choice.sex === before.sex && choice.type === before.type && choice.version === before.version) return;
        this.shown.set(choice);
        void this.load(choice);
    }

    protected cell(row: StandardsRow, distance: string): string | number {
        const value = row.values[distance];
        return this.inSeconds() ? value ?? '' : formatSeconds(value);
    }

    protected async refreshCache(): Promise<void> {
        this.refreshing.set(true);
        try {
            await this.api.post('refresh-agegrading-cache', {});
            this.site.notify(true, 'Age grading cache refreshed.');
        } catch {
            this.site.notify(false, 'Could not refresh the age grading cache.');
        }
        this.refreshing.set(false);
    }

    // As it is on screen: times or seconds
    protected exportCsv(): void {
        const table = this.table();
        if (!table) return;
        const lines = [['age', ...table.distances], ...table.rows.map(row => [row.age, ...table.distances.map(distance => this.cell(row, distance))])];
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([toCsv(lines)], { type: 'text/csv;charset=utf-8;' }));
        link.download = 'agegrading-' + table.type + '-' + table.sex + '-' + table.version + '.csv';
        document.body.append(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(link.href);
    }

    private async start(): Promise<void> {
        try {
            const { tables } = await this.api.get<{ tables: TableInfo[] }>('agegrading/meta');
            this.tables.set(tables);
        } catch {
            this.site.notify(false, 'Error while loading the age grading tables.');
        }
        if (!this.tables().length) return this.loading.set(false);
        // The newest road table, which nearly every result now is graded with
        const { sex, type, version } = this.tables().filter(table => table.type === 'road' && table.sex === 'male')
            .reduce<TableInfo | null>((newest, table) => !newest || table.version > newest.version ? table : newest, null) ?? this.tables()[0];
        this.shown.set({ sex, type, version });
        await this.load({ sex, type, version });
    }

    private async load(choice: Choice): Promise<void> {
        this.loading.set(true);
        let table: StandardsTable | null = null;
        try {
            table = await this.api.get<StandardsTable>('agegrading/table', choice);
        } catch {
            this.site.notify(false, 'Error while loading the age grading table.');
        }
        // (another may have been chosen since)
        if (choice.sex !== this.shown()?.sex || choice.type !== this.shown()?.type || choice.version !== this.shown()?.version) return;
        this.table.set(table);
        this.loading.set(false);
    }
}
