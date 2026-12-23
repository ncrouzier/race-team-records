// A bio is one piece of HTML, with a line for each question answered:
//   <span class="bold">Occupation: </span>Lighthouse keeper<br>
export interface BioField { key: string; label: string; height: number; logs?: boolean }

export const BIO_FIELDS: readonly BioField[] = [
    { key: 'occupation', label: 'Occupation', height: 80 }, { key: 'college', label: 'College/Grad School Attended', height: 80 },
    { key: 'hometown', label: 'Hometown', height: 80 }, { key: 'favoriteRace', label: 'Favorite race', height: 80 },
    { key: 'bestMoment', label: 'Best running moment', height: 120 }, { key: 'goals', label: 'Running goals', height: 120 },
    { key: 'gear', label: 'Running gear I can\'t live without', height: 80 }, { key: 'funFact', label: 'Fun fact', height: 120 },
    { key: 'prs', label: 'All Time PRs', height: 150 }, { key: 'runningLogs', label: 'Running logs', height: 80, logs: true }
];
// Their answers start on a line of their own
const LONG = ['prs', 'runningLogs'];
const START = '<span class="bold">';

export type Answers = Record<string, string>;

export function answersOf(bio = ''): Answers {
    return Object.fromEntries(BIO_FIELDS.map(({ key, label }) => {
        const question = new RegExp(START + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':?\\s*</span>', 'i').exec(bio);
        if (!question) return [key, ''];
        const start = question.index + question[0].length, next = bio.indexOf(START, start);
        return [key, bio.slice(start, next === -1 ? undefined : next)
            .replace(/^(\s|<br\s*\/?>|<\/?div>|<\/?p>)+/i, '').replace(/(\s|<br\s*\/?>|<\/?div>|<\/?p>)+$/i, '')];
    }));
}

export function bioOf(answers: Answers): string {
    return BIO_FIELDS.flatMap(({ key, label }) => {
        const answer = (answers[key] || '').trim(), question = START + label + ': </span>';
        if (!answer) return [];
        return LONG.includes(key) ? ['<br>' + question + '<br>', answer + '<br>'] : [question + answer + '<br>'];
    }).join('\n');
}
