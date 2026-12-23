// Times, paces and places in words (public/js/filters/filters.js)

const two = (n: number): string => (n < 10 ? '0' : '') + n;

// Hundredths of a second as 35:54, 1:02:03 or 35:54.07 (secondsToTimeString)
export function timeText(hundredths: number): string {
    const hours = Math.floor(hundredths / 360000);
    const rest = (hundredths % 8640000) % 360000;
    const minutes = Math.floor(rest / 6000), seconds = Math.floor(rest % 6000 / 100), hundredth = Math.floor(rest % 6000 % 100);
    return (hours ? hours + ':' + two(minutes) : minutes) + ':' + two(seconds) + (hundredth ? '.' + two(hundredth) : '');
}

// Per mile, as 7:05, of a time in hundredths of a second (resultToPace)
export function paceText(hundredths: number, miles: number): string {
    const pace = Math.ceil(hundredths / 100) / 60 / miles;
    let minutes = Math.floor(pace), seconds = Math.round(pace % 1 * 60);
    if (seconds === 60) {
        minutes++;
        seconds = 0;
    }
    return minutes + ':' + two(seconds);
}

// "st" for 1, 21, 101...
export function ordinalSuffix(n: number): string {
    const ones = n % 10, tens = n % 100;
    if (ones === 1 && tens !== 11) return 'st';
    if (ones === 2 && tens !== 12) return 'nd';
    if (ones === 3 && tens !== 13) return 'rd';
    return 'th';
}

export interface Ranking {
    agerank?: number | null; agetotal?: number | null;
    genderrank?: number | null; gendertotal?: number | null;
    overallrank?: number | null; overalltotal?: number | null;
}

// "Age group rank: 2nd of 40, Overall rank: 18th", or nothing (rankTooltipOneLine)
export function placesText(ranking: Ranking): string {
    const places: [string, number | null | undefined, number | null | undefined][] = [
        ['Age group', ranking.agerank, ranking.agetotal], ['Gender', ranking.genderrank, ranking.gendertotal], ['Overall', ranking.overallrank, ranking.overalltotal]
    ];
    return places.filter(([, rank]) => rank)
        .map(([what, rank, total]) => what + ' rank: ' + rank + ordinalSuffix(rank!) + (total ? ' of ' + total : '')).join(', ');
}
