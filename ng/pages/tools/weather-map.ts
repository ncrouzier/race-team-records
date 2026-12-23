import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, inject, input, output } from '@angular/core';
import { SITE } from '../../site/site';
import { Weather } from './weather';

// Where the reading is from, still AngularJS (weatherMapDirective.js). Its
// crosshair picks another place.
@Component({
    selector: 'app-weather-map', changeDetection: ChangeDetectionStrategy.OnPush, host: { 'style': 'display: contents' }, template: ''
})
export class WeatherMap implements OnDestroy {
    readonly weather = input.required<Weather>();
    readonly pick = output<{ lat: number; lon: number }>();

    private readonly map = inject(SITE).weatherMap(
        inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, (lat, lon) => this.pick.emit({ lat, lon }));

    constructor() { effect(() => this.map.show(this.weather())); }
    ngOnDestroy(): void { this.map.remove(); }
}
