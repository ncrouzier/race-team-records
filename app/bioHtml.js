// Member bios are HTML (the bio editor is a rich text box) shown on public
// pages and in the admins' activity log. Whatever is saved goes through here
// first: formatting, links and images stay, scripts and event handlers go.

const sanitizeHtml = require('sanitize-html');

const STYLED = { '*': {
    'text-align': [/^left$/, /^right$/, /^center$/, /^justify$/],
    'font-size': [/^\d+(?:px|em|rem|%)$/],
    'font-weight': [/^(?:bold|normal|\d{3})$/],
    'font-style': [/^(?:italic|normal)$/],
    'text-decoration': [/^(?:underline|line-through|none)$/],
    'color': [/^#[0-9a-fA-F]{3,6}$/, /^rgb\(\d{1,3},\s*\d{1,3},\s*\d{1,3}\)$/],
    'background-color': [/^#[0-9a-fA-F]{3,6}$/, /^rgb\(\d{1,3},\s*\d{1,3},\s*\d{1,3}\)$/]
} };

const OPTIONS = {
    allowedTags: ['span', 'div', 'b', 'i', 'u', 'em', 'strong', 'a', 'p', 'br', 'ul', 'ol', 'li',
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'strike', 'pre', 'img'],
    allowedAttributes: {
        'a': ['href', 'target', 'rel', 'title'],
        'img': ['src', 'alt', 'width', 'height'],
        'span': ['style', 'title'],
        'div': ['style'],
        'p': ['style'],
        'h1': ['style'], 'h2': ['style'], 'h3': ['style'],
        'h4': ['style'], 'h5': ['style'], 'h6': ['style']
    },
    // "bold" is not only looks: the bio editor finds each field by its
    // <span class="bold">Label: </span> (ng/pages/members/bio-fields.ts)
    allowedClasses: { 'span': ['bold', 'hoverhand'] },
    allowedStyles: STYLED,
    allowedSchemes: ['http', 'https', 'mailto']
};

// No bio at all (undefined, null) stays that way
function sanitizeBio(html) {
    if (html === undefined || html === null) return html;
    return sanitizeHtml(String(html), OPTIONS);
}

module.exports = { sanitizeBio };
