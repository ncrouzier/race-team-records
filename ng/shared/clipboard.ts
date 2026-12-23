// Puts a text on the clipboard, and with html also a rich version of it, which
// pastes as a table into an email. Whether it worked.
export async function copyText(text: string, html?: string): Promise<boolean> {
    const { clipboard } = navigator;
    try {
        if (html && clipboard && window.ClipboardItem) {
            await clipboard.write([new ClipboardItem({
                'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' })
            })]);
        } else {
            await clipboard.writeText(text);
        }
        return true;
    } catch {
        return oldCopy(text);
    }
}

// Without https there is no navigator.clipboard
function oldCopy(text: string): boolean {
    const box = document.createElement('textarea');
    box.value = text;
    box.readOnly = true;
    box.style.cssText = 'position: fixed; opacity: 0';
    document.body.append(box);
    box.select();
    try {
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        box.remove();
    }
}
