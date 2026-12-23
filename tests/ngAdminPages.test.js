// What the admin pages moved to Angular work out, without a browser
const load = require('./support/ng');

describe('activity log', () => {
    const { htmlDiff, wordDiff } = load('pages/activity-log/diff.ts');
    const { actionLabel, detailsOf, targetHref } = load('pages/activity-log/log-entry.ts');

    test('marks the words that changed', () => {
        expect(wordDiff('Aiming for a PB', 'Aiming for a big PB')).toEqual([
            { type: 'equal', text: 'Aiming for a ' }, { type: 'add', text: 'big ' }, { type: 'equal', text: 'PB' }
        ]);
        expect(wordDiff('', '')).toEqual([]);
        expect(wordDiff(undefined, 'new')).toEqual([{ type: 'add', text: 'new' }]);
    });

    test('keeps the tags of a bio whole', () => {
        expect(htmlDiff('<b>Runs</b> slowly', '<b>Runs</b> fast')).toBe('<b>Runs</b> <span class="diff-remove">slowly</span><span class="diff-add">fast</span>');
        expect(htmlDiff(null, '<i>Hi</i>')).toBe('<span class="diff-add"><i>Hi</i></span>');
        expect(htmlDiff(null, null)).toBe('');
    });

    test('does not compare very long texts word by word', () => {
        const long = 'a '.repeat(600);
        expect(wordDiff(long, long + 'b')).toEqual([{ type: 'remove', text: long }, { type: 'add', text: long + 'b' }]);
    });

    test('links to what an entry is about, if it has a page', () => {
        const to = (targetType, more) => targetHref({ targetType, targetName: 'Pat & Co', ...more });
        expect(to('member', { metadata: { targetUsername: 'pat' } })).toBe('/members/pat/bio');
        expect(to('member')).toBeNull();
        expect(to('resultsubmission', { metadata: { targetUsername: 'pat' } })).toBe('/members/pat/bio');
        expect(to('compraceform', { targetId: 'f1' })).toBe('/comp-race-forms/detail?formId=f1');
        expect(to('compraceform_response', { targetId: 'r1', metadata: { formId: 'f1' } })).toBe('/comp-race-forms/detail?formId=f1');
        expect(to('teamapplication', { targetId: 'a1' })).toBe('/applications?id=a1');
        expect(to('user')).toBe('/users?q=Pat%20%26%20Co');
        expect(to('race')).toBeNull();
        expect(targetHref({ targetType: 'user' })).toBeNull();
    });

    test('shows only the fields that changed, or were set', () => {
        const form = { title: 'Comps', isOpen: true, race: { racename: 'Lakeside' }, numComps: 0 };
        expect(detailsOf({ action: 'comprace_form_edit', metadata: { oldValue: form, newValue: { ...form, isOpen: false, numComps: 2 } } }).changes)
            .toEqual([{ label: 'Open', before: 'Yes', after: 'No' }, { label: 'Comps offered', before: '0', after: '2' }]);
        expect(detailsOf({ action: 'comprace_response_submit', metadata: { newValue: { projectedTimeCentiseconds: 560000, recentResult: { agegrade: 77.123, time: 90000 } } } }).values)
            .toEqual([{ label: 'Recent race time', value: '15:00' }, { label: 'Recent race age grade', value: '77.1%' }, { label: 'Projected time', value: '1:33:20' }]);
        expect(detailsOf({ action: 'bio_edit' })).toEqual({});
        expect(detailsOf({ action: 'login', metadata: {} })).toEqual({});
        expect(actionLabel('user_signup')).toBe('User signup');
    });
});

describe('users', () => {
    const { matches, sorted } = load('pages/users/account.ts');
    const users = [
        { username: 'bea', email: 'x@a.com', role: 'user', enabled: true, lastLogin: '2027-01-02' },
        { username: 'Abe', email: 'y@a.com', role: 'admin', enabled: false, member: { firstname: 'Abe', lastname: 'Zed' } },
        { username: 'cy', email: 'z@a.com', role: 'user', enabled: true, lastLogin: '2027-01-01', member: { firstname: 'Cy', lastname: 'Able' } }
    ];
    const names = rows => rows.map(user => user.username).join();

    test('sorts without regard to capitals, blanks last', () => {
        expect(names(sorted(users, 'username', false))).toBe('Abe,bea,cy');
        expect(names(sorted(users, 'username', true))).toBe('cy,bea,Abe');
        expect(names(sorted(users, 'member', false))).toBe('cy,Abe,bea');
        // Those who never logged in: last both ways
        expect(names(sorted(users, 'lastLogin', false))).toBe('cy,bea,Abe');
        expect(names(sorted(users, 'lastLogin', true))).toBe('bea,cy,Abe');
        expect(names(sorted(users, 'enabled', false))).toBe('Abe,bea,cy');
    });

    test('searches names, emails, members and statuses', () => {
        const found = (role, search) => names(users.filter(user => matches(user, role, search)));
        expect(found(null, '')).toBe('bea,Abe,cy');
        expect(found('user', '')).toBe('bea,cy');
        expect(found(null, 'cy ab')).toBe('cy');
        expect(found(null, 'DISABLED')).toBe('Abe');
        expect(found('user', 'y@')).toBe('');
    });
});

test('age grading times keep their hundredths', () => {
    const { formatSeconds, toCsv } = load('pages/age-grading-tables/standards.ts');
    expect([6.93, 59.999, 60, 65.5, 782, 7098, 3600, null, undefined].map(formatSeconds))
        .toEqual(['6.93', '1:00', '1:00', '1:05.50', '13:02', '1:58:18', '1:00:00', '', '']);
    expect(toCsv([['age', 'a "b", c'], [5, null]])).toBe('age,"a ""b"", c"\n5,');
});

test('hosted pages: the address and title a file suggests', () => {
    const { formatSize, slugify, titleOf } = load('pages/hosted-pages/hosted-page.ts');
    expect(slugify('  Été 2027 &  Plan! ')).toBe('ete-2027-plan');
    expect(slugify('x'.repeat(79) + ' yz')).toBe('x'.repeat(79));
    expect(titleOf('<TITLE lang="en">\n Race   plan </title>', 'a.html')).toBe('Race plan');
    expect(titleOf('<p>none</p>', 'Plan.HTM')).toBe('Plan');
    expect([undefined, 60, 20480, 3500000].map(formatSize)).toEqual(['', '60 B', '20 KB', '3.3 MB']);
});
