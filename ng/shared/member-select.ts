import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Highlight } from './highlight';
import { Member, ageOf, nameOf } from './members';
import { SearchSelect } from './search-select';

// Picks a member by name; past members are marked
//   <app-member-select [control]="form.controls.member" [members]="members()" minWidth="300px" />
@Component({
    selector: 'app-member-select',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Highlight, ReactiveFormsModule, SearchSelect],
    template: `
        <app-search-select [formControl]="control()" [options]="members()" [text]="nameOf" [key]="idOf" [style.min-width]="minWidth()" [style.width]="width()"
            [appendToBody]="appendToBody()" [clearable]="clearable()"
            label="Member" [placeholder]="placeholder()">
            <ng-template #chosen let-member>
                {{ nameOf(member) }}
                @if (!nameOnly()) {
                    @if (member.sex === 'Male') {<i class="fa fa-mars" title="Men"></i>}
                    @if (member.sex === 'Female') {<i class="fa fa-venus" title="Women"></i>}
                }
            </ng-template>
            <ng-template #row let-member let-term="term">
                <span [class.past-member]="member.memberStatus === 'past'">
                    <div><app-highlight [text]="nameOf(member)" [term]="term" /></div>
                    <small>
                        @if (!nameOnly()) {
                            age: {{ ageOf(member) }}
                            gender: @if (member.sex === 'Male') {<i class="fa fa-mars" title="Men"></i>}
                            @if (member.sex === 'Female') {<i class="fa fa-venus" title="Women"></i>}
                        }
                        @if (member.memberStatus === 'past') {<span>(past)</span>}
                    </small>
                </span>
            </ng-template>
        </app-search-select>
    `
})
export class MemberSelect {
    readonly control = input.required<FormControl<Member | null>>();
    readonly members = input.required<readonly Member[]>();
    readonly minWidth = input<string>();
    readonly width = input<string>();
    readonly appendToBody = input(false, { transform: booleanAttribute });
    readonly clearable = input(false, { transform: booleanAttribute });
    readonly placeholder = input('Select a member');
    // Without the ages and genders
    readonly nameOnly = input(false, { transform: booleanAttribute });

    protected readonly nameOf = nameOf;
    protected readonly ageOf = ageOf;
    protected readonly idOf = (member: Member) => member._id;
}
