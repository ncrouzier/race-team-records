import { ErrorHandler, Injectable, Injector, effect, inject } from '@angular/core';
import returnPath from '../../config/returnPath.js';
import * as analytics from './analytics';
import { Banner } from './banner';
import { Lists, Row } from './data/lists';
import { ResultDetail } from './data/result-detail';
import { SeriesData } from './data/series';
import { Navigation } from './navigation';
import { Notices } from './notices';
import { Requests } from './requests';
import { SignedIn } from './signed-in';
import { HeaderBanner, KeptList, RequestOptions, SiteServices, User } from './site';
import { Titles } from './titles';
import { Waiting } from './waiting';

// SITE: what site.ts promises the pages, from the parts next to this file
@Injectable({ providedIn: 'root' })
export class TheSite implements SiteServices {
    private readonly requests = inject(Requests);
    private readonly navigation = inject(Navigation);
    private readonly lists = inject(Lists);
    private readonly details = inject(ResultDetail);
    private readonly seriesData = inject(SeriesData);
    private readonly waiting = inject(Waiting);
    private readonly titles = inject(Titles);
    private readonly notices = inject(Notices);
    private readonly banner = inject(Banner);
    private readonly signedIn = inject(SignedIn);
    private readonly injector = inject(Injector);

    private readonly kept: Record<KeptList, () => Promise<Row[]>> = {
        members: () => this.copies(this.lists.members()),
        membersWithAwards: () => this.copies(this.lists.members({ select: 'firstname lastname username achievements sex pictureLink' })),
        membersWithPhotos: () => this.copies(this.lists.membersWithPhotos()),
        volunteerJobs: () => this.copies(this.lists.volunteerJobs()),
        races: () => this.lists.allRaces(),
        latestRaces: () => this.lists.latestRaces()
    };

    request(method: string, url: string, options: RequestOptions) { return this.requests.send(method, url, options); }

    param(name: string) { return this.navigation.param(name); }
    returnTo() {
        const path = this.navigation.param('returnTo');
        return returnPath.isSafe(path) ? path : null;
    }
    go(path: string) { this.navigation.go(path); }
    replaceWith(path: string) { this.navigation.replaceWith(path); }
    setParams(params: Record<string, string | null>, replace?: boolean) { this.navigation.setParams(params, replace); }
    watchParams(callback: () => void) { return this.navigation.watchParams(callback); }
    beforeLeaving(ask: () => Promise<boolean> | null) { return this.navigation.beforeLeaving(ask); }

    cached(list: KeptList) { return this.kept[list](); }
    race(id: string, fresh?: boolean) { return this.lists.race(id, fresh); }
    resultDetail(id: string) { return this.details.of(id); }
    seriesOfRace(id: string) { return this.seriesData.ofRace(id); }
    series() { return this.seriesData.all(); }
    oneSeries(id: string) { return this.seriesData.one(id); }
    teamSeriesStats(noParkruns: boolean) { return this.seriesData.teamStats(noParkruns); }
    clubRaces(year: number | null) { return this.seriesData.clubRaces(year); }
    photoOf(memberId: string) { return this.lists.photoOf(memberId); }

    watchUnseen(callback: (count: number) => void) {
        callback(this.waiting.activity());
        const watching = effect(() => callback(this.waiting.activity()), { injector: this.injector });
        return () => watching.destroy();
    }
    setUnseen(count: number) { this.waiting.activity.set(count); }

    setTitle(title: string) { this.titles.set(title); }
    showBanner(banner: HeaderBanner) { this.banner.shown.set(banner); }
    loggedIn(user: User, method: string, returnTo: string | null) {
        this.signedIn.user.set(user);
        analytics.eventThen('login', { method }, () => { location.href = returnTo || '/'; });
    }
    track(name: string, params?: Record<string, string | number | boolean>) { analytics.event(name, params); }
    notify(successful: boolean, text: string) { this.notices.show(successful, text); }
    reportError(error: unknown) { this.injector.get(ErrorHandler).handleError(error); }

    private async copies(rows: Promise<Row[]>): Promise<Row[]> { return (await rows).map(row => ({ ...row })); }
}
