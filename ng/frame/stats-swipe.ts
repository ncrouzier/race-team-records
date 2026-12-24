// On a phone, the Stats pages follow a sideways swipe to the next tab, and the
// line under the tabs glides along.
//
// Behind the page under the finger is a copy of the next one as last seen, or
// its icon and name over empty cards until it has been opened once. That stays
// on top while the real page opens under it.

// What is dragged itself, like a map (a chart is not)
const NOT_FROM = 'input, textarea, select, .race-map, .leaflet-container, .noUi-target, .nav-tabs, .modal';
const phone = window.matchMedia('(max-width: 767px)');

// The pages as last seen, by their tab, for the whole visit
const copies = new Map<string, HTMLElement>();

function copyOf(page: HTMLElement): HTMLElement {
    const copy = page.cloneNode(true) as HTMLElement, canvases = copy.querySelectorAll('canvas');
    // (a copied canvas is blank: its picture instead)
    page.querySelectorAll('canvas').forEach((canvas, i) => {
        const { width, height } = canvas.getBoundingClientRect(), picture = document.createElement('img');
        try {
            picture.src = canvas.toDataURL();
        } catch {
            return; // (one with other sites' pictures in it)
        }
        picture.style.width = width + 'px';
        picture.style.height = height + 'px';
        canvases[i].replaceWith(picture);
    });
    [copy, ...copy.querySelectorAll('[id]')].forEach(element => element.removeAttribute('id'));
    return copy;
}

// Something under the finger that scrolls sideways itself (a wide table)
function scrollsSideways(element: Element | null, stop: Element): boolean {
    for (; element && element !== stop; element = element.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(element).overflowX) && element.scrollWidth > element.clientWidth + 2) return true;
    }
    return false;
}

function moveTo(element: HTMLElement, x: number, smooth = false): void {
    element.style.transition = smooth ? 'transform 0.22s ease-out' : 'none';
    element.style.transform = x ? 'translateX(' + x + 'px)' : '';
}

interface Drag {
    x: number;
    y: number;
    since: number;
    mode: 'swipe' | 'scroll' | null;
    dx: number;
    // 1: to the next tab, -1: to the one before
    direction?: 1 | -1;
    link?: HTMLElement | null;
    panel?: HTMLElement | null;
}

export class StatsSwipe {
    private drag: Drag | null = null;
    // Over the page while its tab opens
    private cover: HTMLElement | null = null;
    // That page is in place under it
    private inPlace = false;
    private overdue = 0;
    private line: HTMLElement | null = null;
    private readonly listeners = new AbortController();

    // shell: around it all; row: the tabs; slot: around the page; centre:
    // scrolls the row to a tab; current: the name of the page one is on
    constructor(private readonly shell: HTMLElement, private readonly row: HTMLElement, private readonly slot: HTMLElement,
        private readonly centre: (tab: HTMLElement, smooth: boolean) => void, private readonly current: () => string) {
        const { signal } = this.listeners, start = (event: TouchEvent) => this.start(event), end = () => this.end();
        slot.addEventListener('touchstart', start, { signal, passive: true });
        slot.addEventListener('touchmove', event => this.move(event), { signal, passive: false });
        slot.addEventListener('touchend', end, { signal });
        slot.addEventListener('touchcancel', end, { signal });
        phone.addEventListener('change', () => this.drawLine(this.tab()), { signal });
        // (once the row has its fonts and its arrows)
        setTimeout(() => this.drawLine(this.tab()), 100);
    }

    stop(): void {
        this.listeners.abort();
        clearTimeout(this.overdue);
        this.cover?.remove();
    }

    // A page is left for this one: a copy of it is kept, and the line glides
    // there at once, before the page has loaded
    leaving(to: string): void {
        const page = this.slot.querySelector<HTMLElement>('.jumbotron');
        if (page && this.tab()) copies.set(this.current(), copyOf(page));
        const tab = this.tab(to);
        if (!tab) return;
        this.drawLine(tab, true);
        this.centre(tab, true);
    }

    // The new page is in: back in place under the cover, which goes once there is
    // something to see and it has loaded (no wheel turning), or after 1.5s of it.
    // Another swipe does not wait for that.
    arrived(): void {
        setTimeout(() => { if (!this.drag) this.drawLine(this.tab()); });
        if (!this.drag) moveTo(this.slot, 0);
        if (!this.cover) return;
        const cover = this.cover;
        let waited = 0;
        this.inPlace = true;
        const look = () => {
            if (this.cover !== cover) return;
            const empty = !this.slot.querySelector('.jumbotron, .alert');
            const busy = [...this.slot.querySelectorAll<HTMLElement>('.fa-spin')].some(wheel => wheel.offsetParent);
            if (empty || busy && waited < 1500) {
                waited += 100;
                setTimeout(look, 100);
            } else {
                setTimeout(() => { if (this.cover === cover) this.uncover(); }, 60);
            }
        };
        look();
    }

    private links(): HTMLElement[] { return [...this.row.querySelectorAll<HTMLElement>('li:not(.nav-tabs-arrow) > a')]; }
    private tab(name = this.current()): HTMLElement | null {
        return this.links().find(link => link.getAttribute('href') === name)?.parentElement ?? null;
    }

    // The line under a tab, or part of the way from one to another
    private drawLine(tab: HTMLElement | null, smooth = false, from = tab, share = 1): void {
        this.row.classList.toggle('nav-tabs-glide', phone.matches && !!tab);
        if (!phone.matches || !tab || !from) {
            this.line?.remove();
            this.line = null;
            return;
        }
        if (!this.line) {
            this.line = document.createElement('span');
            this.line.className = 'nav-tabs-indicator';
            this.line.setAttribute('aria-hidden', 'true');
            this.row.append(this.line);
        }
        this.line.style.transition = smooth ? 'left 0.25s ease-out, width 0.25s ease-out' : 'none';
        this.line.style.left = from.offsetLeft + (tab.offsetLeft - from.offsetLeft) * share + 'px';
        this.line.style.width = from.offsetWidth + (tab.offsetWidth - from.offsetWidth) * share + 'px';
    }

    private panelFor(link: HTMLElement): HTMLElement {
        const copy = copies.get(link.getAttribute('href')!), panel = document.createElement('div');
        panel.className = 'stats-swipe-panel';
        panel.setAttribute('aria-hidden', 'true');
        if (copy) {
            panel.classList.add('stats-swipe-panel-copy');
            panel.append(copy.cloneNode(true));
        } else {
            const card = '<div class="stats-swipe-placeholder-card"></div>';
            panel.innerHTML = '<div class="stats-swipe-placeholder"><div class="stats-swipe-placeholder-name"></div>' + card + card + card + '</div>';
            panel.querySelector('.stats-swipe-placeholder-name')!.append(...link.cloneNode(true).childNodes);
            panel.style.minHeight = this.slot.offsetHeight + 'px';
        }
        panel.style.top = this.slot.offsetTop + 'px';
        this.shell.append(panel);
        return panel;
    }

    private start(event: TouchEvent): void {
        if (this.drag) this.putBack(); // (a second finger)
        const target = event.target as Element;
        if (!phone.matches || event.touches.length !== 1 || this.cover && !this.inPlace || target.closest(NOT_FROM) || scrollsSideways(target, this.shell)) return;
        const { clientX: x, clientY: y } = event.touches[0];
        this.drag = { x, y, since: Date.now(), mode: null, dx: 0 };
        this.followAway(target);
    }

    // A finger's events all go to what it first touched, even once that has left
    // the page (drawn again meanwhile): the slot then misses them
    private followAway(target: Element): void {
        const listening = new AbortController(), { signal } = listening;
        const away = () => !this.slot.contains(target);
        const end = () => {
            listening.abort();
            if (away()) this.end();
        };
        target.addEventListener('touchmove', event => { if (away()) this.move(event as TouchEvent); }, { signal, passive: false });
        target.addEventListener('touchend', end, { signal });
        target.addEventListener('touchcancel', end, { signal });
    }

    private move(event: TouchEvent): void {
        const { drag } = this;
        if (!drag || drag.mode === 'scroll') return;
        const dx = event.touches[0].clientX - drag.x, dy = event.touches[0].clientY - drag.y;
        if (!drag.mode) {
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
            drag.mode = Math.abs(dy) > Math.abs(dx) ? 'scroll' : 'swipe';
            if (drag.mode === 'scroll') return;
            this.uncover(); // (the last swipe's page may still be under its cover)
        }
        if (event.cancelable) event.preventDefault();
        const direction = dx < 0 ? 1 : -1, width = this.slot.offsetWidth, tab = this.tab();
        if (drag.direction !== direction) {
            const links = this.links(), at = links.findIndex(link => link.parentElement === tab);
            drag.direction = direction;
            drag.link = at === -1 ? null : links[at + direction] ?? null;
            drag.panel?.remove();
            drag.panel = drag.link && this.panelFor(drag.link);
        }
        // No tab that way: the page only gives a little
        drag.dx = drag.link ? dx : dx * 0.25;
        moveTo(this.slot, drag.dx);
        if (drag.panel) moveTo(drag.panel, drag.dx + direction * width);
        this.drawLine(drag.link?.parentElement ?? tab, false, tab, drag.link ? Math.min(1, Math.abs(drag.dx) / width) : 0);
    }

    private end(): void {
        const { drag } = this;
        if (!drag) return;
        const { mode, link, panel, direction, dx, since } = drag, width = this.slot.offsetWidth;
        const flick = Date.now() - since < 300 && Math.abs(dx) > 40;
        if (mode !== 'swipe' || !link || !panel || !(Math.abs(dx) > width * 0.3 || flick)) return this.putBack();
        // The next page slides in, and its tab opens under it
        this.drag = null;
        moveTo(this.slot, -direction! * width, true);
        moveTo(panel, 0, true);
        this.drawLine(link.parentElement, true);
        this.cover = panel;
        this.inPlace = false;
        setTimeout(() => link.click(), 220);
        // (for a page that never comes)
        this.overdue = window.setTimeout(() => {
            moveTo(this.slot, 0);
            this.uncover();
        }, 8000);
    }

    // The page back where it was, no other opened
    private putBack(): void {
        const { mode, panel, direction } = this.drag!;
        this.drag = null;
        if (mode !== 'swipe') return;
        moveTo(this.slot, 0, true);
        this.drawLine(this.tab(), true);
        if (!panel) return;
        moveTo(panel, direction! * this.slot.offsetWidth, true);
        setTimeout(() => panel.remove(), 250);
    }

    private uncover(): void {
        const { cover } = this;
        if (!cover) return;
        this.cover = null;
        clearTimeout(this.overdue); // (else it would end the next swipe instead)
        cover.classList.add('stats-swipe-panel-out');
        setTimeout(() => cover.remove(), 160);
    }
}
