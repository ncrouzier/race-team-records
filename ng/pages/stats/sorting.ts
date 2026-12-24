import { signal } from '@angular/core';
import { Order, ordered } from './ages';

// The headers of the captains' tables: each click turns the order round, and
// may be on another column. Without a first one, the rows start as they came.
export class Sorting<T, Column extends string> {
    private readonly column = signal<Column | null>(null);
    private readonly down = signal(false);

    constructor(private readonly orders: Record<Column, Order<T>>, first: Column | null = null) { this.column.set(first); }

    by(column: Column): void {
        this.column.set(column);
        this.down.update(down => !down);
    }
    rows(rows: readonly T[]): readonly T[] {
        const column = this.column();
        return column ? ordered(rows, this.orders[column], this.down()) : rows;
    }
    // Beside the header of the column sorted on
    arrow(column: Column): string { return this.column() !== column ? '' : this.down() ? 'fa-sort-desc' : 'fa-sort-asc'; }
}
