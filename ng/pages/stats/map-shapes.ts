import { ExtendedFeature, geoAlbersUsa, geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { PlaceCount, PlaceKind } from './places';

// The outlines of the states or the countries: public/data/maps
export type MapFile = Topology<{ places: GeometryCollection<{ name: string }> }>;
export interface Shape { code: string; name: string; path: string }

// Drawn as wide as the page has room for
export function shapesOf(map: MapFile, kind: PlaceKind, width: number, height: number): Shape[] {
    const projection = kind === 'state' ? geoAlbersUsa().scale(width).translate([width / 2, height / 2]) :
        geoMercator().scale((width + 1) / 2 / Math.PI).translate([width / 2, height / 1.45]);
    const draw = geoPath(projection);
    return feature(map, map.objects.places).features.map(place => ({
        code: String(place.id), name: place.properties.name, path: draw(place as ExtendedFeature) ?? ''
    }));
}

const FEWEST = [0, 113, 150], MOST = [255, 0, 0];

// The more races, the redder: on a log scale, or the home state would leave
// all the others alike
export function colorsOf(places: readonly PlaceCount[]): Map<string, string> {
    const all = places.map(({ count }) => count), fewest = Math.min(...all), most = Math.max(...all);
    return new Map(places.map(({ code, count }) => {
        const share = fewest < most ? Math.log(count / fewest) / Math.log(most / fewest) : 0;
        return [code, 'rgb(' + FEWEST.map((from, i) => Math.round(from + (MOST[i] - from) * share)).join(', ') + ')'];
    }));
}
