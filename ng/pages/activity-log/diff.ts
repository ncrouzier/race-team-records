// What changed between two texts, word by word
export interface Segment {
    type: 'equal' | 'add' | 'remove';
    text: string;
}

const TOO_LONG = 250000;

// The longest run of tokens the two have in common, and the rest around it
function diffTokens(a: string[], b: string[]): Segment[] {
    if (a.length * b.length > TOO_LONG) {
        // Not worth the memory: all of the old, then all of the new
        return ([{ type: 'remove', text: a.join('') }, { type: 'add', text: b.join('') }] as Segment[]).filter(({ text }) => text);
    }
    // common[i][j]: how many tokens a from i and b from j share, in order
    const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) {
        for (let j = b.length - 1; j >= 0; j--) {
            common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
        }
    }
    const segments: Segment[] = [];
    const push = (type: Segment['type'], token: string) => {
        const last = segments[segments.length - 1];
        if (last?.type === type) last.text += token;
        else segments.push({ type, text: token });
    };
    let i = 0, j = 0;
    while (i < a.length || j < b.length) {
        if (i < a.length && j < b.length && a[i] === b[j]) { push('equal', a[i++]); j++; }
        else if (i < a.length && (j === b.length || common[i + 1][j] >= common[i][j + 1])) push('remove', a[i++]);
        else push('add', b[j++]);
    }
    return segments;
}

export const wordDiff = (before = '', after = ''): Segment[] =>
    diffTokens(before.match(/\S+|\s+/g) ?? [], after.match(/\S+|\s+/g) ?? []);

// HTML with its bold, links and paragraphs kept: a tag is one token, never
// split. For [innerHTML], which drops anything unsafe.
export function htmlDiff(before: string | null = '', after: string | null = ''): string {
    const tokens = (html: string | null) => (html ?? '').match(/<[^>]+>|\s+|[^\s<]+/g) ?? [];
    return diffTokens(tokens(before), tokens(after))
        .map(({ type, text }) => type === 'equal' ? text : '<span class="diff-' + type + '">' + text + '</span>').join('');
}
