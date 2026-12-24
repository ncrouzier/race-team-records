import { ChangeDetectionStrategy, Component, OnInit, input } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { RichText } from '../../shared/rich-text';
import { Answers, BIO_FIELDS, answersOf, bioOf } from './bio-fields';

// The bio, one editor for each question. Gives back the new one.
@Component({
    selector: 'app-bio-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RichText],
    template: `
        <div class="bio-edit-modal">
            <div class="modal-header">
                <h3 class="modal-title">Edit your bio</h3>
                <p class="bio-edit-subtitle">Shown on your public bio page. Leave a question blank to hide it.</p>
            </div>
            <div class="modal-body bio-edit-form">
                @for (field of fields; track field.key) {
                    <div class="bio-field">
                        <label>{{ field.label }}</label>
                        <textarea [appRichText]="answers[field.key]" [height]="field.height" [logs]="!!field.logs" [attr.aria-label]="field.label"
                            (changed)="answers[field.key] = $event"></textarea>
                    </div>
                }
            </div>
            <div class="modal-footer">
                <button type="button" class="mcrrc-btn" (click)="close()">Cancel</button>
                <button type="button" class="mcrrc-btn member-primary-btn" (click)="save()"><i class="fa fa-check"></i> Save</button>
            </div>
        </div>
    `,
    styleUrl: './bio-dialog.scss'
})
export class BioDialog implements DialogContent<{ bio: string }>, OnInit {
    readonly bio = input<string>();
    close!: (changed?: { bio: string }) => void;

    protected readonly fields = BIO_FIELDS;
    protected answers: Answers = {};

    ngOnInit(): void { this.answers = answersOf(this.bio()); }

    // (an object: an empty bio is not a cancelled one)
    protected save(): void { this.close({ bio: bioOf(this.answers) }); }
}
