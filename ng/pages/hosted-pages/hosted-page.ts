// An HTML page uploaded by an admin, served at /pages/<slug>
export interface HostedPage {
    _id: string;
    title: string;
    slug: string;
    description?: string;
    access: string;
    published: boolean;
    // Runs as part of the site instead of in a sandbox
    trusted: boolean;
    // Missing on pages saved before the option existed: they show the bar
    showBanner?: boolean;
    filename?: string;
    size?: number;
    updatedAt?: string;
    updatedBy?: { username?: string };
}

export const ACCESS_LEVELS = [
    { key: 'public', label: 'Everyone', icon: 'fa-globe' },
    { key: 'members', label: 'Logged-in members', icon: 'fa-users' },
    { key: 'captains', label: 'Captains and admins', icon: 'fa-star' },
    { key: 'admin', label: 'Admins only', icon: 'fa-lock' }
];

export function formatSize(bytes?: number): string {
    if (!bytes) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

// "2027 Team Handbook": "2027-team-handbook"
export const slugify = (text: string): string =>
    text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

// From the file's own <title>, or else its name
export function titleOf(html: string, filename: string): string {
    const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    return match ? match[1].replace(/\s+/g, ' ').trim() : filename.replace(/\.html?$/i, '');
}
