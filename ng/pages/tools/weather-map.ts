import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, inject, input, output, viewChild } from '@angular/core';
import { library } from '../../shared/lazy-load';
import { SITE } from '../../site/site';
import { Weather } from './weather';

// What of Leaflet is used here
type LatLng = [number, number];
interface Layer { addTo(to: Layers | LeafletMap): this; bindPopup(content: string): this }
interface Layers extends Layer { clearLayers(): void }
interface LeafletMap {
    setView(at: LatLng, zoom: number): this;
    fitBounds(bounds: LatLng[], options: object): void;
    addControl(control: object): void;
    invalidateSize(): void;
    on(event: 'click', listener: (event: { latlng: { lat: number; lng: number } }) => void): void;
    remove(): void;
}
interface Leaflet {
    map(element: HTMLElement, options: object): LeafletMap;
    tileLayer(url: string, options: object): Layer;
    layerGroup(): Layers;
    marker(at: LatLng, options: object): Layer;
    circle(at: LatLng, options: object): Layer;
    polyline(points: LatLng[], options: object): Layer;
    divIcon(options: object): unknown;
    Control: { extend(control: object): new () => object };
    DomEvent: { on(element: HTMLElement, event: string, listener: (event: Event) => void): void; stop(event: Event): void; disableClickPropagation(element: HTMLElement): void };
}
const leaflet = () => (window as unknown as { L: Leaflet }).L;

const HOME: LatLng = [39.0840, -77.1528];
const pin = (name: string, icon: string) => leaflet().divIcon({
    className: 'weather-marker', html: '<span class="weather-marker-pin ' + name + '"><i class="fa ' + icon + '"></i></span>', iconSize: [26, 26], iconAnchor: [13, 13]
});
const popup = (title: string, [lat, lon]: LatLng) => '<strong>' + title + '</strong><br>' + lat.toFixed(4) + ', ' + lon.toFixed(4);

// Where the runner is and where the reading is from: the weather is known on a
// grid, so never quite the same point. Its crosshair picks another place.
@Component({
    selector: 'app-weather-map',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { 'style': 'display: contents' },
    template: '<div #map class="weather-map-container"></div>',
    styleUrl: './weather-map.scss'
})
export class WeatherMap implements OnDestroy {
    readonly weather = input.required<Weather>();
    readonly pick = output<{ lat: number; lon: number }>();

    private readonly site = inject(SITE);
    private readonly container = viewChild.required<ElementRef<HTMLElement>>('map');
    private map: LeafletMap | null = null;
    private layers: Layers | null = null;
    private crosshair: HTMLAnchorElement | null = null;
    private picking = false;
    private gone = false;

    constructor() {
        effect(() => {
            const weather = this.weather();
            library('leaflet').then(() => {
                if (!this.gone && weather === this.weather()) this.draw(weather);
            }, error => this.site.reportError(error));
        });
    }

    ngOnDestroy(): void {
        this.gone = true;
        this.map?.remove();
        this.map = null;
    }

    private draw(weather: Weather): void {
        const L = leaflet(), map = this.map ??= this.start(), layers = this.layers!;
        layers.clearLayers();

        const here: LatLng = [weather.userLat, weather.userLon], picked = weather.origin === 'map', title = picked ? 'Picked spot' : 'You';
        L.marker(here, { icon: pin('weather-marker-you', picked ? 'fa-map-marker' : 'fa-user'), title, zIndexOffset: 900 }).bindPopup(popup(title, here)).addTo(layers);
        // A phone or a computer only knows about where it is
        if (weather.accuracyMeters) {
            L.circle(here, { radius: weather.accuracyMeters, color: '#008cba', weight: 1, fillColor: '#008cba', fillOpacity: 0.10 }).addTo(layers);
        }

        if (weather.sourceLat != null && weather.sourceLon != null) {
            const source: LatLng = [weather.sourceLat, weather.sourceLon];
            // (Font Awesome 4.5 has no thermometer)
            L.marker(source, { icon: pin('weather-marker-source', 'fa-cloud'), title: 'Weather reading location', zIndexOffset: 1000 }).bindPopup(popup('Weather reading', source)).addTo(layers);
            L.polyline([here, source], { color: '#6d6d6d', weight: 2, dashArray: '4,6' }).addTo(layers);
            // Often under a mile apart: closer than that, or one hides the other
            map.fitBounds([here, source], { padding: [40, 40], maxZoom: 15 });
        } else {
            map.setView(here, 14);
        }
        // (it may have been measured before it was laid out)
        setTimeout(() => this.map?.invalidateSize());
    }

    private start(): LeafletMap {
        const L = leaflet();
        // The wheel scrolls the page
        const map = L.map(this.container().nativeElement, { scrollWheelZoom: false, zoomControl: true, attributionControl: true }).setView(HOME, 11);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 18
        }).addTo(map);
        this.layers = L.layerGroup().addTo(map);
        map.addControl(new (L.Control.extend({ options: { position: 'topright' }, onAdd: () => this.control() }))());
        map.on('click', ({ latlng }) => { if (this.picking) this.pick.emit({ lat: latlng.lat, lon: latlng.lng }); });
        return map;
    }

    private control(): HTMLElement {
        const { DomEvent } = leaflet(), box = document.createElement('div'), link = this.crosshair = document.createElement('a');
        box.className = 'leaflet-bar leaflet-control weather-pick-control';
        link.href = '#';
        link.setAttribute('role', 'button');
        link.innerHTML = '<i class="fa fa-crosshairs"></i>';
        box.append(link);
        DomEvent.on(link, 'click', event => {
            DomEvent.stop(event);
            this.arm(!this.picking);
        });
        // (a click on it is not one on the map)
        DomEvent.disableClickPropagation(box);
        this.arm(false);
        return box;
    }

    private arm(on: boolean): void {
        this.picking = on;
        this.container().nativeElement.classList.toggle('weather-map-picking', on);
        this.crosshair!.classList.toggle('active', on);
        this.crosshair!.title = on ? 'Click the map to read the weather there (click to cancel)' : 'Pick a spot on the map';
    }
}
