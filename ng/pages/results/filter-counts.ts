import { Settled } from '../../shared/track';
import { SiteServices } from '../../site/site';

// The filters used, for Google Analytics: codes and race types, never a name
export class FilterCounts {
    private readonly typed: Record<string, Settled> = {};

    constructor(private readonly site: SiteServices, private readonly list: 'race_results' | 'individual_results') {}

    applied(type: string, value?: string): void {
        this.site.track('filter_apply', { list: this.list, filter_type: type, ...value && { filter_value: value } });
    }
    // Once the typing stops
    appliedSoon(type: string, value?: string): void { (this.typed[type] ??= new Settled()).soon(() => this.applied(type, value)); }
    cleared(type: string): void { this.site.track('filter_clear', { list: this.list, filter_type: type }); }

    searched(term: string, found: () => number): void {
        (this.typed['search'] ??= new Settled()).soon(() => {
            if (term.length >= 2) this.site.track('search', { list: this.list, search_term: term, result_count: found() });
        });
    }
}
