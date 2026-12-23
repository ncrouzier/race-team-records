import { Segment, htmlDiff, wordDiff } from './diff';

export interface LogEntry {
    _id: string;
    username: string;
    action: string;
    description: string;
    targetType?: string;
    targetId?: string;
    targetName?: string;
    ipAddress?: string;
    createdAt: string;
    unseen?: boolean;
    // oldValue and newValue: a text for bios and photos, an object for comp
    // race forms and their entries
    metadata?: { targetUsername?: string; formId?: string; oldValue?: unknown; newValue?: unknown };
}

// The page about what an entry changed, or null
export function targetHref({ targetName, targetType, targetId, metadata }: LogEntry): string | null {
    if (!targetName) return null;
    const id = encodeURIComponent;
    switch (targetType) {
        // A member, or a submission for one picked from the list (a name typed
        // in has no page, and no targetUsername)
        case 'member': case 'resultsubmission': case 'volunteersubmission':
            return metadata?.targetUsername ? '/members/' + id(metadata.targetUsername) + '/bio' : null;
        case 'compraceform': case 'compraceform_response': {
            const form = targetType === 'compraceform' ? targetId : metadata?.formId;
            return form ? '/comp-race-forms/detail?formId=' + id(form) : null;
        }
        case 'teamapplication': return targetId ? '/applications?id=' + id(targetId) : '/applications';
        // An account: the Users page, searched for it
        case 'user': return '/users?q=' + id(targetName);
        default: return null;
    }
}

// "user_signup": "User signup"
export function actionLabel(action: string): string {
    const text = action.replace(/_/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
}

type Format = 'date' | 'centis' | 'agegrade' | 'bool';
// Where it is in the object, what to call it, how to write it
type Field = [path: string, label: string, format?: Format];

const RESPONSE_FIELDS: Field[] = [
    ['recentResult.racename', 'Recent race'],
    ['recentResult.racedate', 'Recent race date', 'date'],
    ['recentResult.time', 'Recent race time', 'centis'],
    ['recentResult.agegrade', 'Recent race age grade', 'agegrade'],
    ['recentResult.isManual', 'Recent race entered manually', 'bool'],
    ['projectedTimeCentiseconds', 'Projected time', 'centis'],
    ['comments', 'Comments']
];
const FORM_FIELDS: Field[] = [
    ['title', 'Title'],
    ['description', 'Description'],
    ['race.racename', 'Race name'],
    ['race.racedate', 'Race date', 'date'],
    ['race.racetype', 'Race type'],
    ['isOpen', 'Open', 'bool'],
    ['closesAt', 'Closes at', 'date'],
    ['numComps', 'Comps offered'],
    ['numCompsMale', 'Comps (M)'],
    ['numCompsFemale', 'Comps (F)'],
    ['numDiscounts', 'Discount codes'],
    ['numDiscountsMale', 'Discounts (M)'],
    ['numDiscountsFemale', 'Discounts (F)'],
    ['splitCompsByGender', 'Split comps by gender', 'bool'],
    ['splitDiscountsByGender', 'Split discounts by gender', 'bool'],
    ['resultsLookbackMonths', 'Results look-back (months)'],
    ['uniqueId', 'Form URL ID'],
    ['bannerImageUrl', 'Banner image URL']
];

const valueAt = (object: unknown, path: string): unknown =>
    path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | null | undefined)?.[key], object);
const blank = (value: unknown): boolean => value === undefined || value === null || value === '';

function written(value: unknown, format?: Format): string {
    if (blank(value)) return '—';
    switch (format) {
        case 'bool': return value ? 'Yes' : 'No';
        case 'date': return new Date(value as string).toLocaleDateString();
        case 'agegrade': return Number(value).toFixed(1) + '%';
        case 'centis': {
            const seconds = Math.floor(Number(value) / 100);
            const pad = (n: number) => String(n).padStart(2, '0');
            const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
            return h > 0 ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
        }
        default: return String(value);
    }
}

// What there is to show of an entry's change: whichever fits its action
export interface Details {
    bioDiff?: string;
    // A bio's or a photo's, in full
    before?: string;
    after?: string;
    changes?: { label: string; before: string; after: string }[];
    comments?: Segment[];
    values?: { label: string; value: string }[];
}

export function detailsOf({ action, metadata }: LogEntry): Details {
    if (!metadata) return {};
    const { oldValue, newValue } = metadata;
    const changes = (fields: Field[]) => fields
        .filter(([path]) => JSON.stringify(valueAt(oldValue, path)) !== JSON.stringify(valueAt(newValue, path)))
        .map(([path, label, format]) => ({ label, before: written(valueAt(oldValue, path), format), after: written(valueAt(newValue, path), format) }));
    const values = (fields: Field[]) => fields
        .filter(([path]) => !blank(valueAt(newValue, path)))
        .map(([path, label, format]) => ({ label, value: written(valueAt(newValue, path), format) }));
    const comments = (value: unknown) => valueAt(value, 'comments') as string || '';

    switch (action) {
        case 'bio_edit':
            return { bioDiff: htmlDiff(oldValue as string, newValue as string), before: oldValue as string, after: newValue as string };
        case 'photo_edit': return { before: oldValue as string, after: newValue as string };
        case 'comprace_response_edit':
            return { changes: changes(RESPONSE_FIELDS), comments: wordDiff(comments(oldValue), comments(newValue)) };
        case 'comprace_form_edit': return { changes: changes(FORM_FIELDS) };
        case 'comprace_response_submit': return { values: values(RESPONSE_FIELDS) };
        case 'comprace_form_create': return { values: values(FORM_FIELDS) };
        default: return {};
    }
}
