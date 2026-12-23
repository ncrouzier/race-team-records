// The deadline of a form is always by the clock in Washington DC, wherever the
// captain's browser is. Here it is text, as <input type="datetime-local"> has
// it ("2027-08-31T23:59"), and never a Date in the browser's own time zone.
const ZONE = 'America/New_York';

export function easternText(instant: string | number | Date): string {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date(instant));
    const get = (type: string) => parts.find(part => part.type === type)!.value;
    return get('year') + '-' + get('month') + '-' + get('day') + 'T' + get('hour') + ':' + get('minute');
}

// The moment it is that time there, or null for no time
export function fromEastern(text: string): string | null {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(text)) return null;
    const wanted = Date.parse(text.slice(0, 16) + ':00Z');
    const behind = (instant: number) => instant - Date.parse(easternText(instant) + ':00Z');
    // Twice: the first may be on the other side of a clock change
    return new Date(wanted + behind(wanted + behind(wanted))).toISOString();
}

// "Aug 31, 2027, 11:59 PM EDT" (the etDate filter)
export const easternDate = (instant: string): string => new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ZONE, timeZoneName: 'short'
}).format(new Date(instant));
