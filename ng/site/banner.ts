import { Injectable, inject, signal } from '@angular/core';
import { Requests } from './requests';
import { HeaderBanner } from './site';

const twoDigits = (n: number) => String(n).padStart(2, '0');

// The picture at the top of the site
@Injectable({ providedIn: 'root' })
export class Banner {
    readonly shown = signal<HeaderBanner | null>(null);

    constructor() {
        const now = new Date(), date = [now.getFullYear(), twoDigits(now.getMonth() + 1), twoDigits(now.getDate())].join('-');
        inject(Requests).get<HeaderBanner[] | null>('/api/banners', { date }).then(banners => { if (banners?.length) this.shown.set(banners[0]); }, () => {});
    }
}
