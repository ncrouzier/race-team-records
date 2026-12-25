import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Look } from './runner';

// The runner, their feet at 0,0: arms thrown up, or in the powering-up stance
// of the top step. With the club's kit once earned.
//   <svg><g appRunner [look]="look" [female]="true" [teamKit]="false"></g></svg>
@Component({
    selector: '[appRunner]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<svg:g class="ag-runner-figure">
        <!-- Spread wide and lifted a little past the shoulder, sagging at the elbow: held straight they read as a scarecrow's -->
        @if (power()) {
            <g>
                <path class="ag-runner-limb" [attr.stroke]="look().skin" d="M -8.6 -55 Q -18.2 -52.6 -25 -61" />
                <path class="ag-runner-limb" [attr.stroke]="look().skin" d="M 8.6 -55 Q 18.2 -52.6 25 -61" />
                <circle class="ag-runner-fist" [attr.fill]="look().skin" cx="-25.7" cy="-62" r="3.5" />
                <circle class="ag-runner-fist" [attr.fill]="look().skin" cx="25.7" cy="-62" r="3.5" />
            </g>
        } @else {
            <g>
                <path class="ag-runner-limb" [attr.stroke]="look().skin" d="M -9 -54 L -21 -70" />
                <path class="ag-runner-limb" [attr.stroke]="look().skin" d="M 9 -54 L 21 -70" />
                <circle class="ag-runner-fist" [attr.fill]="look().skin" cx="-21.5" cy="-71" r="3.2" />
                <circle class="ag-runner-fist" [attr.fill]="look().skin" cx="21.5" cy="-71" r="3.2" />
            </g>
        }
        <path class="ag-runner-leg" [attr.stroke]="look().skin" d="M -4 -25 L -5.2 -6" />
        <path class="ag-runner-leg" [attr.stroke]="look().skin" d="M 4 -25 L 5.2 -6" />
        <rect [attr.fill]="look().shoes" x="-10.6" y="-6" width="10" height="6" rx="2.6" />
        <rect [attr.fill]="look().shoes" x="0.6" y="-6" width="10" height="6" rx="2.6" />
        <rect class="ag-runner-sole" x="-10.6" y="-2.2" width="10" height="2.2" rx="1.1" />
        <rect class="ag-runner-sole" x="0.6" y="-2.2" width="10" height="2.2" rx="1.1" />

        <!-- The bare torso under the kit shows at the midriff, or at the armholes and the neck -->
        @if (female()) {
            <rect [attr.fill]="look().skin" x="-2.4" y="-61" width="4.8" height="6" />
            <path [attr.fill]="look().skin" d="M -8.2 -56 C -8.6 -50 -6.9 -46.5 -6.9 -42 C -6.9 -38 -9.7 -36 -9.7 -33 L 9.7 -33 C 9.7 -36 6.9 -38 6.9 -42 C 6.9 -46.5 8.6 -50 8.2 -56 Z" />
            <path class="ag-runner-navel" d="M -0.75 -40.2 Q 0 -39.1 0.75 -40.2" />
            <path [attr.fill]="look().shorts" d="M -9.4 -37 Q -10.7 -30.5 -10.4 -24 L -1.2 -24 L 0 -28.5 L 1.2 -24 L 10.4 -24 Q 10.7 -30.5 9.4 -37 Z" />
            <path class="ag-runner-singlet" d="M -8.8 -57 Q -10.2 -50 -7.5 -44.6 L 7.5 -44.6 Q 10.2 -50 8.8 -57 Q 4.6 -59.2 3.2 -55.8 Q 0 -52.4 -3.2 -55.8 Q -4.6 -59.2 -8.8 -57 Z" />
        } @else {
            <rect [attr.fill]="look().skin" x="-2.7" y="-61" width="5.4" height="6" />
            <path [attr.fill]="look().skin" d="M -8.5 -58 Q -9.6 -46 -8.7 -34 L 8.7 -34 Q 9.6 -46 8.5 -58 Z" />
            <path [attr.fill]="look().shorts" d="M -9 -37 L 9 -37 L 9.5 -24 L 1.2 -24 L 0 -29 L -1.2 -24 L -9.5 -24 Z" />
            <path class="ag-runner-singlet" d="M -9.1 -35 Q -10.3 -45 -8.8 -48 Q -5.15 -52.5 -7.5 -58 L -5 -58 Q -4.2 -53 -1.65 -51.5 Q 0 -50.8 1.65 -51.5 Q 4.2 -53 5 -58 L 7.5 -58 Q 5.15 -52.5 8.8 -48 Q 10.3 -45 9.1 -35 Z" />
        }

        @if (teamKit()) {
            <g>
                @if (!female()) {
                    <path class="ag-kit-accent" d="M -8.7 -47.5 Q -9.8 -41.5 -8.9 -36" />
                    <path class="ag-kit-accent" d="M 8.7 -47.5 Q 9.8 -41.5 8.9 -36" />
                }
                <circle class="ag-kit-badge-ring" cx="0" [attr.cy]="badge().y" [attr.r]="badge().r" />
                <circle class="ag-kit-badge-face" cx="0" [attr.cy]="badge().y" [attr.r]="badge().face" />
                <path class="ag-kit-badge-mark" [attr.d]="badge().mark" />
                @if (female()) {
                    <rect class="ag-runner-bib" x="-3.8" y="-48.3" width="7.6" height="3.2" rx="0.8" />
                } @else {
                    <rect class="ag-runner-bib" x="-4.6" y="-44.6" width="9.2" height="6.6" rx="1.1" />
                    <path class="ag-runner-bib-line" d="M -2.7 -41.5 L 2.7 -41.5" />
                }
            </g>
        } @else if (female()) {
            <g>
                <rect class="ag-runner-bib" x="-4.1" y="-52" width="8.2" height="5.8" rx="1" />
                <path class="ag-runner-bib-line" d="M -2.4 -49.2 L 2.4 -49.2" />
            </g>
        } @else {
            <g>
                <rect class="ag-runner-bib" x="-4.8" y="-48" width="9.6" height="7.4" rx="1.2" />
                <path class="ag-runner-bib-line" d="M -2.8 -44.6 L 2.8 -44.6" />
            </g>
        }

        @if (look().style.back) {
            <path class="ag-runner-hair" [attr.fill]="look().hair" [attr.d]="look().style.back" />
        }
        <ellipse [attr.fill]="look().skin" cx="0" cy="-66.5" [attr.rx]="female() ? 6.8 : 7" ry="7.6" />
        <!-- Shouting, the brows read as intensity; at rest they would look cross -->
        @if (power()) {
            <g>
                <ellipse class="ag-runner-eye" cx="-2.9" cy="-67.9" rx="1.35" ry="1" />
                <ellipse class="ag-runner-eye" cx="2.9" cy="-67.9" rx="1.35" ry="1" />
                <path class="ag-runner-brow" d="M -4.5 -70.2 L -1.5 -69.1" />
                <path class="ag-runner-brow" d="M 4.5 -70.2 L 1.5 -69.1" />
                <ellipse class="ag-runner-shout" cx="0" cy="-63.4" rx="1.7" ry="2.2" />
            </g>
        } @else {
            <g>
                <ellipse class="ag-runner-eye" cx="-2.7" cy="-67.6" [attr.rx]="female() ? 1.3 : 1.15" [attr.ry]="female() ? 1.5 : 1.35" />
                <ellipse class="ag-runner-eye" cx="2.7" cy="-67.6" [attr.rx]="female() ? 1.3 : 1.15" [attr.ry]="female() ? 1.5 : 1.35" />
                <path class="ag-runner-smile" d="M -2.2 -63.8 Q 0 -62.1 2.2 -63.8" />
            </g>
        }
        <path class="ag-runner-hair" [attr.fill]="look().hair" [attr.d]="look().style.front" />
    </svg:g>`,
    styleUrl: './runner-figure.scss'
})
export class RunnerFigure {
    readonly look = input.required<Look>();
    readonly female = input.required<boolean>();
    readonly teamKit = input(false);
    readonly power = input(false);

    protected readonly badge = computed(() => {
        const [y, r] = this.female() ? [-50.4, 1.9] : [-48.2, 2.4];
        return {
            y, r, face: (r * 0.62).toFixed(2),
            mark: 'M ' + (-r * 0.38).toFixed(2) + ' ' + (y + r * 0.12).toFixed(2) +
                ' q ' + (r * 0.38).toFixed(2) + ' ' + (-r * 0.5).toFixed(2) + ' ' + (r * 0.76).toFixed(2) + ' 0'
        };
    });
}
