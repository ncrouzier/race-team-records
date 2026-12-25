import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { MemberAvatar } from '../shared/member-avatar';
import { Row } from '../site/data/lists';
import { SiteLink } from '../site/site-link';
import { Dropdown, DropdownToggle } from './dropdown';

type Way = 'full' | 'first' | 'short';

// In random order
function shuffled<T>(list: readonly T[]): T[] {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

// Today's birthdays, between the banner and the menu. Up to three by full name.
// More: the fullest way of writing them that fits on one line, which is every
// full name, else every first name, else three of them by chance and "+N",
// which opens the whole list.
@Component({
    selector: 'div[appBirthdays]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Dropdown, DropdownToggle, MemberAvatar, SiteLink],
    host: { class: 'wide-line birthday-ribbon', '(window:resize)': 'measureSoon()' },
    // (no line breaks between the names: they would be spaces before the commas)
    template: `<span class="birthday-ribbon-cake" aria-hidden="true">🎂</span> <span class="birthday-ribbon-hello">Happy birthday</span>&ngsp;
        @for (part of parts(way()); track $index) {<span><a siteLink [href]="'/members/' + part.member['username']">{{ part.name }}</a>{{ part.after }}</span>}@if (way() === 'short') {<span
            class="birthday-ribbon-more" appDropdown><a href="" appDropdownToggle title="Everyone with a birthday today">+{{ members().length - 3 }}&nbsp;<span class="caret"></span></a><ul
            class="dropdown-menu birthday-ribbon-list">
            @for (member of byChance(); track member['_id']) {
                <li><a class="dropdown-item" siteLink [href]="'/members/' + member['username']"><member-avatar [member]="$any(member)" [size]="28" /> {{ member['firstname'] }} {{ member['lastname'] }}</a></li>
            }
        </ul></span>}!`
})
export class Birthdays implements OnDestroy {
    readonly members = input.required<readonly Row[]>();
    // (once per visit: the "+N" list has the same order)
    protected readonly byChance = computed(() => shuffled(this.members()));
    private readonly fitting = signal<Way>('short');
    protected readonly way = computed<Way>(() => this.members().length > 3 ? this.fitting() : 'full');

    private readonly ribbon = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // A hidden copy of the line, inside the ribbon for its fonts
    private readonly probe = document.createElement('span');
    private waiting = 0;

    constructor() {
        this.probe.setAttribute('aria-hidden', 'true');
        this.probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:0;top:0;pointer-events:none';
        afterNextRender(() => {
            this.ribbon.append(this.probe);
            this.measure();
            void document.fonts?.ready.then(() => this.measureSoon());
        });
    }

    ngOnDestroy(): void { clearTimeout(this.waiting); }

    // The names, each with what follows it
    protected parts(way: Way): { member: Row; name: string; after: string }[] {
        const shown = way === 'short' ? this.byChance().slice(0, 3) : this.members(), last = shown.length - 1;
        return shown.map((member, i) => ({
            member,
            name: way === 'full' ? member['firstname'] + ' ' + member['lastname'] : member['firstname'],
            after: way === 'short' ? i < last ? ', ' : ' ' : i < last - 1 ? ', ' : i === last - 1 ? ' and ' : ''
        }));
    }

    protected measureSoon(): void {
        clearTimeout(this.waiting);
        this.waiting = window.setTimeout(() => this.measure(), 120);
    }

    private measure(): void {
        if (this.members().length <= 3) return;
        const { paddingLeft, paddingRight } = getComputedStyle(this.ribbon);
        const room = this.ribbon.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
        this.fitting.set((['full', 'first'] as const).find(way => this.widthOf(way) <= room) ?? 'short');
    }

    private widthOf(way: Way): number {
        const part = (tag: string, text: string, className = '') => Object.assign(document.createElement(tag), { className, textContent: text });
        this.probe.replaceChildren(part('span', '🎂', 'birthday-ribbon-cake'), ' ', part('span', 'Happy birthday', 'birthday-ribbon-hello'), ' ',
            ...this.parts(way).flatMap(({ name, after }) => [part('a', name), after]), '!');
        const width = this.probe.offsetWidth;
        this.probe.replaceChildren();
        return width;
    }
}
