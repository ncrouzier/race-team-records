import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { clockText, secondsOf } from '../../shared/clock-text';
import { keep, recall } from '../../shared/kept';
import { ageOf } from '../../shared/members';
import { Stopwatch } from '../../shared/stopwatch';
import { TabRow } from '../../shared/tab-row';
import { Tooltip } from '../../shared/tooltip';
import { Settled } from '../../shared/track';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import {
    Best, Standards, Surface, TARGETS, TEAM_KIT, bestAt, bestsOf, distancesOf, equivalentsOf, gradeOf, levelOf, paceOf, targetRows, timeFor
} from './age-grade';
import { Podium } from './podium';

type Sex = 'Male' | 'Female';
const MIN_AGE = 5, MAX_AGE = 110;

@Component({
    selector: 'app-age-grade-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, Podium, SiteLink, Stopwatch, TabRow, Tooltip],
    templateUrl: './age-grade-page.html',
    styleUrl: './age-grade-page.scss'
})
export class AgeGradePage {
    private readonly site = inject(SITE);
    private readonly api = inject(Api);
    private readonly user = inject(USER);

    // Who for: as last time
    private readonly saved = recall<{ age?: number; sex?: Sex }>('tools.agegrade.options') ?? {};
    protected readonly age = signal<number | null>(this.saved.age ?? null);
    protected readonly sex = signal<Sex | null>(this.saved.sex ?? null);
    protected readonly tooYoung = computed(() => this.age() !== null && this.age()! < MIN_AGE);
    // The logged-in member, when their page says enough
    protected readonly me = computed(() => {
        const member = this.user()?.member;
        return typeof member === 'object' && member?.dateofbirth && member.sex ? member : null;
    });

    protected readonly standards = signal<{ age: number; Road: Standards | null; Track: Standards | null } | null>(null);
    protected readonly shown = computed(() => !!this.standards()?.Road || !!this.standards()?.Track);
    protected readonly surface = signal<Surface>('Road');
    protected readonly distances = computed(() => distancesOf(this.standards()?.[this.surface()] ?? null));

    protected readonly tab = signal<'calculator' | 'table'>('calculator');

    // The calculator. Another surface may not have the distance: then a 5K.
    protected readonly distance = linkedSignal<ReturnType<typeof distancesOf>, string | null>({
        source: this.distances,
        computation: (distances, before) => {
            const wanted = [before?.value, this.surface() === 'Road' ? '5k' : '5000m'];
            return wanted.find(key => distances.some(distance => distance.key === key)) ?? distances[0]?.key ?? null;
        }
    });
    // Before there is a right time too, for its standards
    protected readonly current = computed(() => this.distances().find(distance => distance.key === this.distance()) ?? null);
    protected readonly time = signal('');
    protected readonly timeError = computed(() => {
        const seconds = secondsOf(this.time());
        if (!this.time() || !this.current() || seconds) return null;
        return seconds === null ? 'Enter a time like 45:00 — type the digits and the colons appear as you go.' : 'Enter a time greater than zero.';
    });
    protected readonly result = computed(() => {
        const distance = this.current(), seconds = secondsOf(this.time());
        const grade = distance && gradeOf(distance, this.time());
        return grade && seconds ? { ...grade, distance, seconds, timeText: clockText(seconds), level: levelOf(grade.percent) } : null;
    });

    private readonly bests = signal<ReadonlyMap<string, Best>>(new Map());
    protected readonly rows = computed(() => {
        const distance = this.current();
        return distance ? targetRows(distance, this.result()?.seconds ?? null, bestAt(this.bests(), this.surface(), distance)) : [];
    });

    protected readonly equivalentsOpen = signal(recall('tools.agegrade.equivalents') === true);
    protected readonly allEquivalents = signal(recall('tools.agegrade.equivalents.all') === true);
    protected readonly equivalents = computed(() => {
        const result = this.result();
        return result ? equivalentsOf(this.distances(), this.surface(), result.distance, result.seconds, this.bests()) : [];
    });
    protected readonly hasMinor = computed(() => this.equivalents().some(row => !row.main));

    // The times typed in the table of standards, by distance
    private readonly times = signal<Readonly<Record<string, string>>>({});
    protected readonly graded = computed(() => this.distances().map(distance => {
        const time = this.times()[distance.key] ?? '', grade = gradeOf(distance, time);
        return { ...distance, time, grade, wrong: !!time && !grade };
    }));

    protected readonly TARGETS = TARGETS;
    protected readonly TEAM_KIT = TEAM_KIT;
    protected readonly timeFor = timeFor;
    protected readonly paceOf = paceOf;
    protected readonly starOf = (percent: number) => levelOf(percent).star;
    private readonly uses = new Settled();

    constructor() {
        void this.load();
        effect(() => {
            const member = this.user()?.member;
            void this.loadBests(typeof member === 'string' ? member : member?._id);
        });
    }

    protected typeAge(field: HTMLInputElement): void {
        const age = field.value === '' ? null : Math.min(MAX_AGE, parseInt(field.value.replace(/\D/g, ''), 10));
        if (age !== null && field.value !== String(age)) field.value = String(age);
        this.setWho(age, this.sex());
    }

    protected digitsOnly(event: KeyboardEvent): void {
        if (event.key.length === 1 && !/\d/.test(event.key) && !event.ctrlKey && !event.metaKey) event.preventDefault();
    }

    protected setWho(age: number | null, sex: Sex | null): void {
        this.age.set(age);
        this.sex.set(sex);
        void this.load();
    }

    protected useMyInfo(): void {
        const me = this.me()!;
        this.setWho(ageOf(me as Parameters<typeof ageOf>[0]), me.sex as Sex);
    }

    protected chooseDistance(key: string): void {
        this.distance.set(key);
        this.countUse();
    }

    protected chooseTime(time: string): void {
        this.time.set(time);
        this.countUse();
    }

    protected typeRow(key: string, time: string): void { this.times.update(times => ({ ...times, [key]: time })); }

    protected toggleEquivalents(): void {
        this.equivalentsOpen.update(open => !open);
        keep('tools.agegrade.equivalents', this.equivalentsOpen());
    }

    protected tickAll(all: boolean): void {
        this.allEquivalents.set(all);
        keep('tools.agegrade.equivalents.all', all);
    }

    private countUse(): void {
        this.uses.soon(() => {
            const result = this.result();
            if (result) this.site.track('tool_use', { tool: 'age_grade', distance: result.distance.name });
        });
    }

    private async load(): Promise<void> {
        const age = this.age(), sex = this.sex();
        if (age === null || age < MIN_AGE || age > MAX_AGE || !sex) return;
        try {
            const [road, track] = await this.api.get<(Standards | null)[]>('/api/agegrade', { sex, age });
            // (another age may have been typed meanwhile)
            if (age !== this.age() || sex !== this.sex()) return;
            keep('tools.agegrade.options', { age, sex });
            this.standards.set({ age, Road: road ?? null, Track: track ?? null });
            if (!road) this.surface.set('Track');
            else if (!track) this.surface.set('Road');
        } catch (error) {
            this.site.reportError(error);
        }
    }

    private async loadBests(memberId: string | undefined): Promise<void> {
        const bests = memberId ? bestsOf(await this.site.cached('races') as Parameters<typeof bestsOf>[0], memberId) : new Map<string, Best>();
        this.bests.set(bests);
    }
}
