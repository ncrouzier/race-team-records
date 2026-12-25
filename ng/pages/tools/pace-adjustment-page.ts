import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { keep, recall } from '../../shared/kept';
import { TipLine, Tooltip } from '../../shared/tooltip';
import { Settled } from '../../shared/track';
import { Api, reason } from '../../site/api';
import { SITE } from '../../site/site';
import { adjustmentOf, colorOf, feelingOf, paceSeconds, paceText, withValue } from './pace-adjustment';
import { Conditions, Weather, weatherOf } from './weather';
import { WeatherMap } from './weather-map';

const KEPT = 'ageAdjustment.pace';

@Component({
    selector: 'app-pace-adjustment-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe, Tooltip, WeatherMap],
    templateUrl: './pace-adjustment-page.html',
    styleUrl: './pace-adjustment-page.scss'
})
export class PaceAdjustmentPage {
    private readonly site = inject(SITE);
    private readonly api = inject(Api);

    protected readonly temp = signal<number | null>(null);
    protected readonly dew = signal<number | null>(null);
    protected readonly pace = signal(recall<string>(KEPT) || '');
    private readonly seconds = computed(() => paceSeconds(this.pace()));

    protected readonly inputError = computed(() => this.both() && this.dew()! > this.temp()! ? 'Dew point cannot be higher than temperature' : null);
    private readonly both = computed(() => this.temp() !== null && this.dew() !== null);
    private readonly right = computed(() => this.both() && !this.inputError());
    protected readonly adjusted = computed(() => {
        if (!this.right()) return null;
        const sum = this.temp()! + this.dew()!;
        return { text: adjustmentOf(sum, this.seconds()).long, emoji: feelingOf(sum) };
    });

    // The table, with what was typed among its rows and columns
    protected readonly temps = computed(() => withValue(this.right() ? this.temp() : null));
    protected readonly dews = computed(() => withValue(this.right() ? this.dew() : null));
    protected readonly hovered = signal<{ temp: number; dew: number } | null>(null);

    protected readonly weather = signal<Weather | null>(null);
    protected readonly weatherLoading = signal(false);
    protected readonly weatherError = signal<string | null>(null);
    private readonly uses = new Settled();

    protected typeTemp(text: string): void {
        this.temp.set(whole(text));
        // A dew point is nothing without it
        if (this.temp() === null) this.dew.set(null);
        this.countUse();
    }

    protected typeDew(text: string): void {
        this.dew.set(whole(text));
        this.countUse();
    }

    protected typePace(text: string): void {
        this.pace.set(text);
        if (text === '' || this.seconds() !== null) keep(KEPT, text);
        this.countUse();
    }

    protected nudge(event: KeyboardEvent): void {
        const seconds = this.seconds();
        if (seconds === null || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
        event.preventDefault();
        if (event.key === 'ArrowUp') this.typePace(paceText(seconds + 1));
        else if (seconds > 1) this.typePace(paceText(seconds - 1));
    }

    protected hover(temp: number, dew: number): void { this.hovered.set(dew <= temp ? { temp, dew } : null); }
    protected choose(temp: number, dew: number): void {
        if (dew > temp) return;
        this.temp.set(temp);
        this.dew.set(dew);
        this.countUse();
    }

    protected classOf(temp: number, dew: number): string { return dew <= temp ? colorOf(temp + dew) : 'adj-impossible'; }
    protected shortText(temp: number, dew: number): string { return adjustmentOf(temp + dew, this.seconds()).short; }
    protected tipOf(temp: number, dew: number): TipLine[] | null {
        return dew <= temp ? [{ name: '', text: adjustmentOf(temp + dew, null).long + ' ' + feelingOf(temp + dew) }] : null;
    }

    protected useMyLocation(): void {
        this.weatherError.set(null);
        // (browsers only tell over https)
        if (!navigator.geolocation) return this.weatherError.set('Your browser does not support location lookup.');
        this.weatherLoading.set(true);
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => void this.readWeather(coords.latitude, coords.longitude, coords.accuracy, 'gps'),
            error => {
                this.weatherLoading.set(false);
                this.weatherError.set(
                    error.code === error.PERMISSION_DENIED ? 'Location access was denied. You can still enter the temperature and dew point by hand.'
                    : error.code === error.POSITION_UNAVAILABLE ? 'Your location is unavailable right now. Please enter the values by hand.'
                    : error.code === error.TIMEOUT ? 'Timed out getting your location. Please try again.'
                    : 'Could not get your location. Please enter the values by hand.');
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
        );
    }

    protected async readWeather(lat: number, lon: number, accuracy: number | null, origin: Weather['origin']): Promise<void> {
        this.weatherLoading.set(true);
        this.weatherError.set(null);
        try {
            const conditions = await this.api.get<Conditions>('weather/current', { lat, lon });
            // (the table is in whole degrees)
            this.temp.set(Math.round(conditions.temperature));
            this.dew.set(Math.round(conditions.dewPoint));
            this.weather.set(weatherOf(conditions, lat, lon, accuracy, origin));
            this.countUse();
        } catch (error) {
            this.weatherError.set(reason(error, 'Could not fetch current conditions.'));
        }
        this.weatherLoading.set(false);
    }

    protected clearWeather(): void {
        this.weather.set(null);
        this.weatherError.set(null);
    }

    private countUse(): void {
        this.uses.soon(() => { if (this.adjusted()) this.site.track('tool_use', { tool: 'pace_adjustment' }); });
    }
}

function whole(text: string): number | null {
    const value = parseInt(text, 10);
    return isNaN(value) ? null : value;
}
