export interface Address {
    name?: string;
    address: string;
}

// An email the site sent, as the list shows it...
export interface EmailSummary {
    _id: string;
    kind: string;
    from: Address;
    to: Address[];
    cc?: Address[];
    bcc?: Address[];
    replyTo?: Address;
    subject?: string;
    // off: the site was told not to send any
    status: 'sent' | 'failed' | 'off';
    error?: string;
    sentBy?: { username?: string };
    about?: About;
    createdAt: string;
}

// ...and in full
export interface Email extends EmailSummary {
    html?: string;
    text?: string;
    // Its login link or code was taken out
    redacted?: boolean;
    providerMessageId?: string;
}

interface About {
    type?: string;
    id?: string;
    name?: string;
}

export const addresses = (list: Address[] = []): string =>
    list.map(({ name, address }) => name ? name + ' <' + address + '>' : address).join(', ');

// The page an email is about: the application itself, the comp race form, the
// user (searched by name), or the list a submission or request waits in
export function aboutHref(about?: About): string | null {
    switch (about?.type) {
        case 'teamapplication': return '/applications?id=' + encodeURIComponent(about.id ?? '');
        case 'compraceform': return '/comp-race-forms/detail?formId=' + encodeURIComponent(about.id ?? '');
        case 'user': return '/users?q=' + encodeURIComponent(about.name ?? '');
        case 'resultsubmission': return '/result-submissions';
        case 'volunteersubmission': return '/volunteer-submissions';
        case 'correctionrequest': return '/corrections';
        default: return null;
    }
}
