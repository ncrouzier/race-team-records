import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, inject, input, output, viewChild } from '@angular/core';
import { formatDate } from '@angular/common';
import { library } from '../../shared/lazy-load';
import { Race } from '../../shared/result';
import { SITE } from '../../site/site';
import { MeasuredRoute, Progress, Segment } from './progress';

// What of Leaflet is used here
type LatLng = [number, number];
interface Layer { addTo(to: Layers | LeafletMap): this; bindTooltip(content: string | HTMLElement, options?: object): this; bindPopup(content: string): this; on(event: string, listener: () => void): this }
interface Layers extends Layer { clearLayers(): void }
interface LeafletMap { setView(at: LatLng, zoom: number): this; fitBounds(bounds: unknown, options: object): void; remove(): void }
interface Leaflet {
    map(element: HTMLElement): LeafletMap;
    tileLayer(url: string, options: object): Layer;
    layerGroup(): Layers;
    polyline(points: LatLng[], options: object): Layer;
    marker(at: LatLng, options: object): Layer;
    divIcon(options: object): unknown;
    latLngBounds(points: LatLng[]): unknown;
}
const leaflet = () => (window as unknown as { L: Leaflet }).L;
const turned = (points: readonly [number, number][]) => points.map(([lng, lat]): LatLng => [lat, lng]);

const LAID_OUT_MS = 100;
// Longer than Leaflet's own zoom, which fails when its map goes meanwhile
const ZOOM_OVER_MS = 500;

// The route, with what was covered of it: each race or member in its color
@Component({
    selector: 'div[appRouteMap]',
    exportAs: 'routeMap',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: '<div #map class="progress-map-container" style="height: 500px; width: 100%;"></div>'
})
export class RouteMap implements OnDestroy {
    readonly route = input.required<MeasuredRoute>({ alias: 'appRouteMap' });
    readonly progress = input.required<Progress>();
    readonly segments = input.required<readonly Segment[]>();
    readonly raceClicked = output<Race>();

    private readonly site = inject(SITE);
    private readonly container = viewChild.required<ElementRef<HTMLElement>>('map');
    private map: LeafletMap | null = null;
    private layers: Layers | null = null;
    private gone = false;

    constructor() {
        effect(() => {
            const route = this.route(), progress = this.progress(), segments = this.segments();
            library('leaflet').then(() => setTimeout(() => {
                if (!this.gone && segments === this.segments() && route === this.route()) this.draw(route, progress, segments);
            }, LAID_OUT_MS), error => this.site.reportError(error));
        });
    }

    ngOnDestroy(): void {
        this.gone = true;
        const map = this.map;
        if (map) setTimeout(() => map.remove(), ZOOM_OVER_MS);
    }

    center({ lat, lng }: { lat: number; lng: number }): void { this.map?.setView([lat, lng], 8); }

    show({ points }: Segment): void {
        if (points.length > 1) this.map?.fitBounds(turned(points), { padding: [40, 40], maxZoom: 12 });
    }

    showAll(): void { this.map?.fitBounds(leaflet().latLngBounds(turned(this.route().geometry.coordinates)), { padding: [30, 30] }); }

    private draw(route: MeasuredRoute, { miles, routeMiles, waypoints }: Progress, segments: readonly Segment[]): void {
        const L = leaflet();
        if (!this.map) {
            this.map = L.map(this.container().nativeElement).setView([39.5, -98.35], 4);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 18
            }).addTo(this.map);
            this.layers = L.layerGroup().addTo(this.map);
        }
        const layers = this.layers!;
        layers.clearLayers();
        const icon = (name: string, style: string, size: number, anchor: LatLng) => L.divIcon({
            className: 'progress-marker', html: '<i class="fa ' + name + '" style="' + style + ' text-shadow: 1px 1px 2px rgba(0,0,0,0.5);"></i>', iconSize: [size, size], iconAnchor: anchor
        });

        L.polyline(turned(route.geometry.coordinates), { color: '#6d6d6dff', weight: 4, opacity: 0.5, dashArray: '8, 8' }).addTo(layers);
        for (const segment of segments) {
            if (segment.points.length < 2) continue;
            const line = L.polyline(turned(segment.points), { color: segment.color, weight: 6, opacity: 0.85 }).addTo(layers);
            line.bindTooltip(tipOf(segment), { sticky: true });
            line.on('click', () => { if (segment.race) this.raceClicked.emit(segment.race); });
        }

        // How far the team is
        const last = segments.filter(({ points }) => points.length).pop();
        if (last) {
            const [lng, lat] = last.points[last.points.length - 1];
            L.marker([lat, lng], { icon: icon('fa-flag', 'color: #e83e8c; font-size: 20px;', 20, [4, 18]), title: 'Current Progress', zIndexOffset: 1000 })
                .bindPopup('<strong>Current Progress</strong><br>' + miles.toFixed(0) + ' of ' + routeMiles.toFixed(0) + ' miles').addTo(layers);
        }

        for (const { name, lat, lng, reached } of waypoints) {
            const dot = L.divIcon({
                className: 'waypoint-marker', iconSize: [10, 10], iconAnchor: [5, 5],
                html: '<div style="width:10px;height:10px;border-radius:50%;background:' + (reached ? '#28a745' : '#999') + ';border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,0.4);"></div>'
            });
            L.marker([lat, lng], { icon: dot, title: name }).bindTooltip(name + (reached ? ' (reached)' : ''), { direction: 'top', offset: [0, -5] }).addTo(layers);
        }

        const [start] = route.orderedStops, label = route.startLabel ?? start.name;
        L.marker([route.startLat ?? start.lat, route.startLng ?? start.lng], { icon: icon('fa-play-circle', 'color: #28a745; font-size: 22px;', 22, [11, 11]), title: 'Start: ' + label, zIndexOffset: 900 })
            .bindPopup('<strong>Start</strong><br>' + label).addTo(layers);
        this.showAll();
    }
}

function tipOf({ name, date, detail, miles }: Segment): HTMLElement {
    const tip = document.createElement('div'), strong = document.createElement('strong');
    strong.textContent = name;
    tip.append(strong);
    for (const text of [date && formatDate(date, 'MMM d, yyyy', 'en-US', 'UTC'), detail, miles.toFixed(1) + ' team miles']) {
        if (text) tip.append(document.createElement('br'), text);
    }
    return tip;
}
