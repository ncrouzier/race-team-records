// The conditions at a place, from the server's /api/weather/current (Open-Meteo)

export interface Conditions {
    temperature: number; dewPoint: number; humidity?: number | null; weatherCode?: number; observedAt?: string;
    timezone?: string; elevation?: number; latitude?: number | null; longitude?: number | null;
}

// What the readout and its map show
export interface Weather {
    // Where the browser says they are, or a spot picked on the map
    origin: 'gps' | 'map';
    temperature: number; dewPoint: number; humidity?: number | null; description: string | null; observedAt: string | null;
    timezone?: string; elevation?: number;
    userLat: number; userLon: number; accuracyMeters: number | null;
    // The weather is known on a grid: the nearest point of it, and how far that is
    sourceLat?: number | null; sourceLon?: number | null; sourceDistanceMiles: number | null;
}

// WMO weather codes
const DESCRIPTIONS: Record<number, string> = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Depositing rime fog',
    51: 'Light drizzle', 53: 'Moderate drizzle', 55: 'Dense drizzle',
    56: 'Light freezing drizzle', 57: 'Dense freezing drizzle',
    61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
    66: 'Light freezing rain', 67: 'Heavy freezing rain',
    71: 'Slight snow', 73: 'Moderate snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Slight rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
    85: 'Slight snow showers', 86: 'Heavy snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm with slight hail', 99: 'Thunderstorm with heavy hail'
};

export function weatherOf(conditions: Conditions, lat: number, lon: number, accuracyMeters: number | null, origin: Weather['origin']): Weather {
    const { temperature, dewPoint, humidity, weatherCode, observedAt, timezone, elevation, latitude, longitude } = conditions;
    return {
        origin, temperature, dewPoint, humidity, timezone, elevation, accuracyMeters, userLat: lat, userLon: lon,
        description: DESCRIPTIONS[weatherCode ?? -1] ?? null, observedAt: clockOf(observedAt), sourceLat: latitude, sourceLon: longitude,
        sourceDistanceMiles: latitude != null && longitude != null ? milesBetween(lat, lon, latitude, longitude) : null
    };
}

function milesBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const radians = (degrees: number) => degrees * Math.PI / 180, EARTH = 3958.8;
    const a = Math.sin(radians(lat2 - lat1) / 2) ** 2
        + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
    return EARTH * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// "2026-08-21T11:15", in that place's time: not through Date, which would take
// it for this browser's
export function clockOf(local: string | undefined): string | null {
    const [, hour, minute] = /^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})/.exec(local ?? '') ?? [];
    return hour ? (Number(hour) % 12 || 12) + ':' + minute + (Number(hour) >= 12 ? ' PM' : ' AM') : local || null;
}
