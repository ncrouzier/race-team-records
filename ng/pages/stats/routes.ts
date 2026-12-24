// The routes the team may follow, each in public/data/routes/<key>.json with
// the order of its stops and where each is along it
export interface RouteChoice { key: string; name: string; description: string }

export const ROUTES: RouteChoice[] = [
    { key: 'crossCountry2', name: 'Cross Country to SF (2,941 miles)', description: 'MCRRC HQ to Golden Gate Bridge via major cities' },
    { key: 'perimeterUS', name: 'US Perimeter (9,402 miles)', description: 'Around the entire contiguous US border and back to MCRRC HQ' },
    { key: 'stateCapitals2', name: 'State Capitals + DC (13,355 miles)', description: 'From MCRRC HQ through all 48 contiguous state capitals + DC' }
];
