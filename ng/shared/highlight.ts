import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// A text with what was searched for marked: "road" searched for "oa": r, OA, d
@Component({
    selector: 'app-highlight',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `@for (part of parts(); track $index) {@if (part.match) {<span class="ui-select-highlight">{{ part.text }}</span>} @else {{{ part.text }}}}`
})
export class Highlight {
    readonly text = input.required<string>();
    readonly term = input('');

    protected readonly parts = computed(() => {
        const text = this.text(), term = this.term().toLowerCase();
        const parts: { text: string; match: boolean }[] = [];
        let from = 0;
        for (let at; term && (at = text.toLowerCase().indexOf(term, from)) !== -1; from = at + term.length) {
            if (at > from) parts.push({ text: text.slice(from, at), match: false });
            parts.push({ text: text.slice(at, at + term.length), match: true });
        }
        if (from < text.length) parts.push({ text: text.slice(from), match: false });
        return parts;
    });
}
