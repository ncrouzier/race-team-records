// Small things several pages and emails write.

// A time in centiseconds as H:MM:SS or M:SS
function centisToString(cs) {
    if (!cs) return '—';
    const totalSec = Math.floor(cs / 100);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
}

// Text to put in HTML
function escapeHtmlText(text) {
    return String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

module.exports = {
    centisToString,
    escapeHtmlText
};
