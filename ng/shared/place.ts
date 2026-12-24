// Where a pop-up at the end of <body> goes, next to what it belongs to: as UI
// Bootstrap's $uibPosition works it out.

// Below, from the left edge; above, or from the right edge, when it does not
// fit there and does fit here. On a phone, further left rather than off the
// screen: that would widen the page, and push the tab bar down.
export function placeBelow(popup: HTMLElement, host: HTMLElement): void {
    popup.style.left = '0';   // (off the screen, it would make the page wider than it is)
    const at = host.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const { offsetWidth: width, offsetHeight: height } = popup;
    const above = height > clientHeight - at.bottom && height <= at.top;
    const fromRight = width - at.width > clientWidth - at.right && width - at.width <= at.left;
    move(popup, above ? at.top - height : at.bottom, fromRight ? at.right - width : Math.max(0, Math.min(at.left, clientWidth - width)));
}

// Above, centred
export function placeAbove(popup: HTMLElement, host: HTMLElement): void {
    const at = host.getBoundingClientRect();
    // (rounded first, as Bootstrap's: otherwise it may be a pixel off)
    move(popup, at.top - popup.offsetHeight, Math.round(at.left) + Math.round(at.width) / 2 - popup.offsetWidth / 2);
}

// Below, centred
export function placeUnder(popup: HTMLElement, host: HTMLElement): void {
    const at = host.getBoundingClientRect();
    move(popup, at.bottom, Math.round(at.left) + Math.round(at.width) / 2 - popup.offsetWidth / 2);
}

// To the right, halfway down
export function placeRight(popup: HTMLElement, host: HTMLElement): void {
    const at = host.getBoundingClientRect();
    move(popup, Math.round(at.top) + Math.round(at.height) / 2 - popup.offsetHeight / 2, at.right);
}

// To the left, halfway down
export function placeLeft(popup: HTMLElement, host: HTMLElement): void {
    const at = host.getBoundingClientRect();
    move(popup, Math.round(at.top) + Math.round(at.height) / 2 - popup.offsetHeight / 2, at.left - popup.offsetWidth);
}

function move(popup: HTMLElement, top: number, left: number): void {
    popup.style.top = Math.round(top + window.scrollY) + 'px';
    popup.style.left = Math.round(left + window.scrollX) + 'px';
}
