import { FormControl, FormGroup } from '@angular/forms';
import { Day, dayOf, midnight } from '../../shared/days';
import { easternText, fromEastern } from './eastern';
import { Places } from './responses';

export interface RaceType {
    _id: string;
    name: string;
    surface: string;
}

// A race on the site, or only its id until they are loaded
export interface LinkedRace {
    _id: string;
    racename: string;
    racedate?: string;
    racetype?: RaceType;
    count?: number;
}

export interface CompForm extends Places {
    _id: string;
    title: string;
    description?: string;
    race?: { racename: string; racedate?: string | null; racetype?: RaceType | null; linkedRace?: string | null } | null;
    uniqueId: string;
    isOpen: boolean;
    closesAt?: string | null;
    bannerImageUrl?: string | null;
    resultsLookbackMonths?: number;
    createdAt?: string;
    responseCount?: number;
}

// The form that the list opens with its fields ready to change
export const toEdit = { id: null as string | null };

const LOOKBACK_MONTHS = 6;

const text = (value = '') => new FormControl(value, { nonNullable: true });
const flag = (value = false) => new FormControl(value, { nonNullable: true });
const count = (value = 0) => new FormControl<number | null>(value);

export type CompFormFields = ReturnType<typeof compFormFields>;

export function compFormFields(form?: CompForm) {
    const race = form?.race;
    return new FormGroup({
        title: text(form?.title),
        description: text(form?.description),
        linkedRace: new FormControl<LinkedRace | null>(race?.linkedRace ? { _id: race.linkedRace, racename: '' } : null),
        racename: text(race?.racename),
        racedate: text(dayOf(race?.racedate) ?? ''),
        racetypeId: text(race?.racetype?._id),
        uniqueId: text(form?.uniqueId),
        isOpen: flag(form?.isOpen ?? true),
        closesAt: text(form?.closesAt ? easternText(form.closesAt) : ''),
        bannerImageUrl: text(form?.bannerImageUrl ?? ''),
        resultsLookbackMonths: count(form?.resultsLookbackMonths || LOOKBACK_MONTHS),
        splitCompsByGender: flag(form?.splitCompsByGender),
        splitDiscountsByGender: flag(form?.splitDiscountsByGender),
        numComps: count(form?.numComps), numCompsMale: count(form?.numCompsMale), numCompsFemale: count(form?.numCompsFemale),
        numDiscounts: count(form?.numDiscounts), numDiscountsMale: count(form?.numDiscountsMale), numDiscountsFemale: count(form?.numDiscountsFemale)
    });
}

// What the server is sent
export function payloadOf(fields: CompFormFields, raceTypes: readonly RaceType[]) {
    const { linkedRace, racename, racedate, racetypeId, closesAt, bannerImageUrl, resultsLookbackMonths, ...rest } = fields.getRawValue();
    const places = (value: number | null) => value && value > 0 ? value : 0;
    return {
        ...rest,
        title: rest.title.trim(),
        description: rest.description.trim(),
        uniqueId: rest.uniqueId || undefined,
        numComps: places(rest.numComps), numCompsMale: places(rest.numCompsMale), numCompsFemale: places(rest.numCompsFemale),
        numDiscounts: places(rest.numDiscounts), numDiscountsMale: places(rest.numDiscountsMale), numDiscountsFemale: places(rest.numDiscountsFemale),
        closesAt: fromEastern(closesAt),
        bannerImageUrl: isUrl(bannerImageUrl.trim()) ? bannerImageUrl.trim() : null,
        resultsLookbackMonths: resultsLookbackMonths && resultsLookbackMonths >= 1 ? resultsLookbackMonths : LOOKBACK_MONTHS,
        race: {
            linkedRace: linkedRace?._id ?? null,
            racename: racename.trim(),
            racedate: racedate ? midnight(racedate as Day) : null,
            racetype: raceTypes.find(({ _id }) => _id === racetypeId) ?? null
        }
    };
}

function isUrl(value: string): boolean {
    try {
        return !!new URL(value);
    } catch {
        return false;
    }
}

const LONGEST_ID = 60;

// "Harbor City: Marathon!" as harbor-city-marathon
export const slug = (name: string): string =>
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, LONGEST_ID);

// The same for one being typed, which may end with a hyphen for now
export const slugTyped = (typed: string): string =>
    typed.toLowerCase().replace(/[^a-z0-9-]+/g, '').replace(/^-+/, '').replace(/-{2,}/g, '-').substring(0, LONGEST_ID);
