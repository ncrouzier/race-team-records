// The address of a list of results with these filters filled in (the states
// '/results' and '/individualresults' in public/js/routes/appRoutes.js)

type Filters = Record<string, string | number | null | undefined>;

function address(path: string, filters: Filters): string {
    const given = Object.entries(filters).filter(([, value]) => value !== null && value !== undefined && value !== '');
    return given.length ? path + '?' + new URLSearchParams(given.map(([name, value]) => [name, String(value)])) : path;
}

// A row for each race. runner: "name", "name:1" for only their wins, "name:1-3",
// or several with commas between.
export const racesPath = (filters: Filters): string => address('/results', filters);
// A row for each result
export const resultsPath = (filters: Filters): string => address('/individualresults', filters);
