import { AbstractControl, FormControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

// Form fields that follow AngularJS's rules: spaces around a text do not
// count, neither to fill a required field nor in what is sent (trimmed()).

const filled: ValidatorFn = (control: AbstractControl<string>): ValidationErrors | null =>
    control.value.trim() ? null : { required: true };

export const textField = (value = '') => new FormControl(value, { nonNullable: true, validators: filled });

export const emailField = (value = '') => new FormControl(value, { nonNullable: true, validators: [filled, Validators.email] });

// Passwords are taken as they are, spaces included
export const passwordField = () => new FormControl('', { nonNullable: true, validators: Validators.required });

export const PASSWORD_MIN = 8;
export const newPasswordField = () =>
    new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(PASSWORD_MIN)] });

export const trimmed = (field: FormControl<string>): string => field.value.trim();

export const wrong = (field: AbstractControl): boolean => field.dirty && field.invalid;
export const tooShort = (field: AbstractControl): boolean => field.dirty && field.hasError('minlength');
// Both good on their own (tooShort() says so first), and not the same
export const mismatch = (password: FormControl<string>, again: FormControl<string>): boolean =>
    password.valid && again.valid && password.value !== again.value;
