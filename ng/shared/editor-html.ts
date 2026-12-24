// The text editor (rich-text.ts) puts any text that is in no block into a
// paragraph; the bios are made of bare text and <br>. So the editor marks the
// paragraphs it adds, and they are taken out of what it gives.
export const ADDED = { 'data-bare': '1' };

const ADDED_PARAGRAPH = /<p data-bare="1">([\s\S]*?)<\/p>(\s*)(?=(<p data-bare)?)/g;
const unwrap = (html: string, between: string) =>
    html.replace(ADDED_PARAGRAPH, (_, text: string, space: string, next?: string) => text + (next ? between : '') + space);

// What to keep of the editor's content: without the blank lines at its end either
export const fromEditor = (html: string) => unwrap(html, '<br>').replace(/(\s|&nbsp;|<br>)+$/, '');

// Plain text that is pasted has a paragraph for each blank line: they stay
// blank lines, and the text continues the line it is pasted on
export const pasted = (html: string) => unwrap(html, '<br><br>');

// A "<" that is never closed is text: read as a tag, it would hide what follows
export const toEditor = (html: string) => html.replace(/<(?=[^<>]*(<|$))/g, '&lt;');
