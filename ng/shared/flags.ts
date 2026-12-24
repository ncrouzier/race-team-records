// The names and flags of the places raced in (the site's UtilsService)

interface Coded { code: string; name: string }
// config/locations.js, in the page already
export const placesOf = (kind: 'states' | 'countries'): readonly Coded[] => (window as unknown as { raceLocations: Record<typeof kind, Coded[]> }).raceLocations[kind];
const named = (kind: 'states' | 'countries', code: string): string => placesOf(kind).find(place => place.code.toLowerCase() === code.toLowerCase())?.name ?? code;
export const stateName = (code: string): string => named('states', code);
export const countryName = (code: string): string => named('countries', code);

const STATES = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' '));

export function stateFlag(code: string | null | undefined): string | null {
    const state = code?.toUpperCase();
    return state && STATES.has(state) ? 'images/us_state_flags/' + state + '.svg' : null;
}

const COUNTRIES: Record<string, string> = {
    'USA': '🇺🇸', 'CAN': '🇨🇦', 'MEX': '🇲🇽', 'GBR': '🇬🇧', 'FRA': '🇫🇷',
    'DEU': '🇩🇪', 'ITA': '🇮🇹', 'ESP': '🇪🇸', 'NLD': '🇳🇱', 'BEL': '🇧🇪',
    'CHE': '🇨🇭', 'AUT': '🇦🇹', 'SWE': '🇸🇪', 'NOR': '🇳🇴', 'DNK': '🇩🇰',
    'FIN': '🇫🇮', 'POL': '🇵🇱', 'CZE': '🇨🇿', 'HUN': '🇭🇺', 'ROU': '🇷🇴',
    'BGR': '🇧🇬', 'HRV': '🇭🇷', 'SVN': '🇸🇮', 'SVK': '🇸🇰', 'LTU': '🇱🇹',
    'LVA': '🇱🇻', 'EST': '🇪🇪', 'GRC': '🇬🇷', 'PRT': '🇵🇹', 'IRL': '🇮🇪',
    'ISL': '🇮🇸', 'LUX': '🇱🇺', 'MLT': '🇲🇹', 'CYP': '🇨🇾', 'AUS': '🇦🇺',
    'NZL': '🇳🇿', 'JPN': '🇯🇵', 'KOR': '🇰🇷', 'CHN': '🇨🇳', 'TWN': '🇹🇼',
    'HKG': '🇭🇰', 'SGP': '🇸🇬', 'THA': '🇹🇭', 'VNM': '🇻🇳', 'MYS': '🇲🇾',
    'IDN': '🇮🇩', 'PHL': '🇵🇭', 'IND': '🇮🇳', 'PAK': '🇵🇰', 'BGD': '🇧🇩',
    'LKA': '🇱🇰', 'NPL': '🇳🇵', 'BTN': '🇧🇹', 'MMR': '🇲🇲', 'KHM': '🇰🇭',
    'LAO': '🇱🇦', 'BRN': '🇧🇳', 'MNG': '🇲🇳', 'RUS': '🇷🇺', 'KAZ': '🇰🇿',
    'UZB': '🇺🇿', 'KGZ': '🇰🇬', 'TJK': '🇹🇯', 'TKM': '🇹🇲', 'AFG': '🇦🇫',
    'IRN': '🇮🇷', 'IRQ': '🇮🇶', 'SYR': '🇸🇾', 'LBN': '🇱🇧', 'ISR': '🇮🇱',
    'PSE': '🇵🇸', 'JOR': '🇯🇴', 'SAU': '🇸🇦', 'YEM': '🇾🇪', 'OMN': '🇴🇲',
    'ARE': '🇦🇪', 'QAT': '🇶🇦', 'BHR': '🇧🇭', 'KWT': '🇰🇼', 'EGY': '🇪🇬',
    'LBY': '🇱🇾', 'TUN': '🇹🇳', 'DZA': '🇩🇿', 'MAR': '🇲🇦', 'SDN': '🇸🇩',
    'SSD': '🇸🇸', 'ETH': '🇪🇹', 'ERI': '🇪🇷', 'DJI': '🇩🇯', 'SOM': '🇸🇴',
    'KEN': '🇰🇪', 'UGA': '🇺🇬', 'TZA': '🇹🇿', 'RWA': '🇷🇼', 'BDI': '🇧🇮',
    'COD': '🇨🇩', 'COG': '🇨🇬', 'GAB': '🇬🇦', 'GNQ': '🇬🇶', 'CMR': '🇨🇲',
    'NGA': '🇳🇬', 'NER': '🇳🇪', 'TCD': '🇹🇩', 'MLI': '🇲🇱', 'BFA': '🇧🇫',
    'GIN': '🇬🇳', 'GNB': '🇬🇼', 'SEN': '🇸🇳', 'GMB': '🇬🇲', 'SLE': '🇸🇱',
    'LBR': '🇱🇷', 'CIV': '🇨🇮', 'GHA': '🇬🇭', 'TGO': '🇹🇬', 'BEN': '🇧🇯',
    'CAF': '🇨🇫', 'GEO': '🇬🇪', 'ARM': '🇦🇲', 'AZE': '🇦🇿', 'TUR': '🇹🇷',
    'BRA': '🇧🇷', 'ARG': '🇦🇷', 'CHL': '🇨🇱', 'PER': '🇵🇪', 'BOL': '🇧🇴',
    'ECU': '🇪🇨', 'COL': '🇨🇴', 'VEN': '🇻🇪', 'GUY': '🇬🇾', 'SUR': '🇸🇷',
    'PRY': '🇵🇾', 'URY': '🇺🇾', 'ZAF': '🇿🇦', 'NAM': '🇳🇦', 'BWA': '🇧🇼',
    'ZWE': '🇿🇼', 'ZMB': '🇿🇲', 'MWI': '🇲🇼', 'MOZ': '🇲🇿', 'MDG': '🇲🇬',
    'MUS': '🇲🇺', 'SYC': '🇸🇨', 'COM': '🇰🇲', 'SWZ': '🇸🇿', 'LSO': '🇱🇸',
    'UKR': '🇺🇦', 'SLV': '🇸🇻'
};

export const countryFlag = (code: string): string => COUNTRIES[code.toUpperCase()] || '🏳️';
