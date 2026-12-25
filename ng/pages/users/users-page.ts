import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { Member, membersToPick } from '../../shared/members';
import { SearchBox } from '../../shared/search-box';
import { Api, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { Account, Column, ROLES, Role, matches, memberName, sorted } from './account';
import { AddUserDialog, NewAccount } from './add-user-dialog';
import { AccountChanges, EditUserDialog } from './edit-user-dialog';

// As wide as _dialogs.scss says, and a click outside does not lose the form
const DIALOG = { size: null, className: 'user-modal-window', keepOpen: true };

@Component({
    selector: 'app-users-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, SearchBox, SiteLink],
    templateUrl: './users-page.html',
    styleUrl: './users-page.scss'
})
export class UsersPage {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);

    protected readonly accounts = signal<Account[] | null>(null);
    // For the dialogs
    protected readonly members = signal<Member[] | null>(null);

    // A link can fill the search in (/users?q=...)
    protected readonly search = signal(this.site.param('q') ?? '');
    private readonly role = signal<Role | null>(null);
    protected readonly sortBy = signal<Column>('username');
    protected readonly reverse = signal(false);
    protected readonly shown = computed(() =>
        sorted((this.accounts() ?? []).filter(account => matches(account, this.role(), this.search())), this.sortBy(), this.reverse()));

    protected readonly roles = ROLES;
    protected readonly memberName = memberName;
    protected readonly columns: { key: Column; title: string }[] = [
        { key: 'username', title: 'Name' }, { key: 'email', title: 'Email' }, { key: 'role', title: 'Role' }, { key: 'member', title: 'Member' },
        { key: 'enabled', title: 'Status' }, { key: 'createdAt', title: 'Created' }, { key: 'lastLogin', title: 'Last Login' }, { key: 'lastActive', title: 'Last Active' }
    ];

    constructor() {
        onlyFor(['admin'], () => {
            void this.load();
            membersToPick(this.site).then(members => this.members.set(members), () => {
                this.site.notify(false, 'Error while loading members.');
            });
        });
    }

    protected async load(): Promise<void> {
        try {
            this.accounts.set(await this.api.get<Account[]>('users'));
        } catch {
            this.site.notify(false, 'Error while loading users.');
        }
    }

    protected showRole(role: string): void {
        this.role.set(role as Role || null);
    }

    protected sort(column: Column): void {
        this.reverse.update(reverse => column === this.sortBy() && !reverse);
        this.sortBy.set(column);
    }

    protected async add(): Promise<void> {
        const account = await this.dialogs.open<NewAccount, AddUserDialog>(AddUserDialog, { members: this.members() }, DIALOG);
        if (account) await this.save(this.api.post('users', account), 'Error while creating user.');
    }

    protected async edit(account: Account): Promise<void> {
        const changes = await this.dialogs.open<AccountChanges, EditUserDialog>(EditUserDialog, { account, members: this.members() }, DIALOG);
        if (changes) await this.save(this.api.put('users/' + account._id, changes), 'Error while saving user.');
    }

    protected async remove({ _id, username }: Account): Promise<void> {
        if (!await this.dialogs.confirm('Remove User?', ['Are you sure you want to delete user ', username, '? This action cannot be undone.'])) return;
        try {
            await this.api.delete('users/' + _id);
            this.accounts.update(accounts => (accounts ?? []).filter(account => account._id !== _id));
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Error while removing user.'));
        }
    }

    private async save(saving: Promise<unknown>, otherwise: string): Promise<void> {
        try {
            await saving;
        } catch (failure) {
            return this.site.notify(false, reason(failure, otherwise));
        }
        await this.load();
    }
}
