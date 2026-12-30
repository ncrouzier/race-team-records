import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CorrectionRequest, rules as corrections } from '../../corrections/correction';
import { ResultSubmission, SameDayRace, rules as submissions } from '../../result-submissions/result-submission';

// What a form was opened from, above it: nothing in it changes the form. Its
// tick box writes in the object given, for the page that opened the form.

export interface OpenRequest extends CorrectionRequest { keepOpen: boolean }
export interface OpenSubmission { submission: ResultSubmission; race: SameDayRace | null; addPhotoLink: boolean }

// A member's correction request
@Component({
    selector: 'app-request-above',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe],
    template: `
        <div class="crq-reference">
            <div class="crq-reference-title">
                Correction request from {{ request().sender.member?.firstname }} {{ request().sender.member?.lastname }},
                {{ request().createdAt | date:'MMM d, y' }}
            </div>
            @if (request().changes.length) {
                <ul class="crq-reference-changes">
                    @for (change of request().changes; track $index) {
                        <li>{{ rules.describeChange(change) }}@if (change.raceWide) {<span class="crq-race-wide"> race-wide</span>}</li>
                    }
                </ul>
            }
            @if (request().note) {<div class="crq-reference-note">"{{ request().note }}"</div>}
            <label class="crq-keep-open">
                <input #box type="checkbox" [checked]="request().keepOpen" (change)="request().keepOpen = box.checked"> Keep this request open
                <span class="text-muted">(after saving; for a request that needs another edit)</span>
            </label>
        </div>
    `,
    styleUrl: './shown-above.scss'
})
export class RequestAbove {
    readonly request = input.required<OpenRequest>();
    protected readonly rules = corrections;
}

// A result a runner submitted, which the form starts from
@Component({
    selector: 'app-submission-above',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe],
    template: `
        @let one = from().submission;
        <div class="crq-reference rsb-reference">
            <div class="crq-reference-title">
                Submitted by {{ rules.runnerName(one) }}@if (!one.member?._id) {<span class="rsb-not-roster"> (not on the roster: pick the member)</span>},
                {{ one.createdAt | date:'MMM d, y' }}
            </div>
            <div class="rsb-reference-line">
                {{ one.racename }} · {{ one.racedate | date:'MMM d, y':'UTC' }} · {{ rules.distanceLabel(one) }}{{ one.miles ? '' : ' · ' }}<strong>{{ one.miles ? rules.ranText(one, one.racetype) : rules.formatTime(one.time) }}</strong>
                @if (one.splits) {<span> · splits: {{ one.splits }}</span>}
            </div>
            @if (from().race; as race) {
                <div class="rsb-reference-line"><i class="fa fa-flag-checkered"></i> Adding to the race already on the site: <strong>{{ race.racename }}</strong></div>
            } @else if (!one.racetype?._id) {
                <div class="rsb-reference-line"><i class="fa fa-exclamation-circle"></i> Distance given as "{{ one.distanceText }}": pick the race type.</div>
            }
            @if (one.highlight) {<div class="crq-reference-note">Ins &amp; Outs: "{{ one.highlight }}"</div>}
            @if (one.photoLink) {
                <label class="crq-keep-open">
                    <input #box type="checkbox" [checked]="from().addPhotoLink" (change)="from().addPhotoLink = box.checked"> Add the photo gallery link to the race
                    <a [href]="one.photoLink" target="_blank" rel="noopener noreferrer" class="rsb-link">{{ one.photoLink }}</a>
                </label>
            }
        </div>
    `,
    styleUrl: './shown-above-submission-above.scss'
})
export class SubmissionAbove {
    readonly from = input.required<OpenSubmission>();
    protected readonly rules = submissions;
}
