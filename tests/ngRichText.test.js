// What the text editor of the bios gives, and what it is given
const { fromEditor, pasted, toEditor } = require('./support/ng')('shared/editor-html.ts');
const added = text => '<p data-bare="1">' + text + '</p>';

describe('the text editor', () => {
    test('the paragraphs it adds are taken out', () => {
        expect(fromEditor(added('One<br>Two'))).toBe('One<br>Two');
        expect(fromEditor(added('One') + '\n' + added('Two'))).toBe('One<br>\nTwo');
    });
    test('the paragraphs of the bio stay', () => {
        expect(fromEditor('<p>One</p>\n<p>Two</p>')).toBe('<p>One</p>\n<p>Two</p>');
        expect(fromEditor(added('Bare') + '\n<p>Para</p>\n' + added('tail'))).toBe('Bare\n<p>Para</p>\ntail');
    });
    test('blank lines at the end go', () => {
        expect(fromEditor(added('One<br><br>'))).toBe('One');
        expect(fromEditor(added('One&nbsp;'))).toBe('One');
        expect(fromEditor('')).toBe('');
    });
    test('pasted text keeps its blank lines', () => {
        expect(pasted(added('a<br>b') + added('c'))).toBe('a<br>b<br><br>c');
        expect(pasted('<p>One</p><p>Two</p>')).toBe('<p>One</p><p>Two</p>');
    });
    test('a "<" that is never closed is text', () => {
        expect(toEditor('<Santa Rosa, El Salvador')).toBe('&lt;Santa Rosa, El Salvador');
        expect(toEditor('5k < 20:00 <b>soon</b>')).toBe('5k &lt; 20:00 <b>soon</b>');
        expect(toEditor('<a href="https://example.com">x</a><br>')).toBe('<a href="https://example.com">x</a><br>');
    });
});
