import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

// An email as it will arrive, with the colours that [innerHTML] alone would
// take away. For these only: an email the server has cleaned (sanitizeEmailBody
// in app/routes.js: before it is sent, stored or previewed), or the text that
// the captain is typing, shown to nobody else.
@Pipe({ name: 'emailHtml' })
export class EmailHtml implements PipeTransform {
    private readonly sanitizer = inject(DomSanitizer);

    transform(html: string | undefined): SafeHtml {
        return this.sanitizer.bypassSecurityTrustHtml(html ?? '');
    }
}
