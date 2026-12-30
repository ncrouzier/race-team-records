// UltraSignup's results feed, for the result extractor
const { parseUrl, buildTable, pageInfo, fetchUltraSignup } = require('../app/ultrasignup');

const runner = (place, firstname, lastname, formattime, more) => ({ place, firstname, lastname, formattime, distance_time: '0', gender: 'F', gender_place: place, agegroup: '40-49', status: place ? 1 : 2, ...more });
const PAGE = `<title>
    2027 Oak Park Challenge 3hrs - Results
</title><span class="event-date">Saturday, May 6, 2027 @ 7:00 AM</span>
<h2 class="subtitle">Oakville<span>, MD</span> &bull; 6hrs, 3hrs</h2>`;

test.each([
    ['https://ultrasignup.com/results_event.aspx?did=99181', '99181'], ['http://www.ultrasignup.com/results_event.aspx?did=72296#id25835', '72296'],
    ['https://ultrasignup.com/m_results_event.aspx?t=1&did=81270', '81270'],
    ['https://ultrasignup.com/register.aspx?did=1', null], ['https://example.com/?u=ultrasignup.com/results_event.aspx?did=1', null], [undefined, null]
])('the event of %s', (url, id) => { expect(parseUrl(url) || null).toBe(id); });

test('a timed race: the distance of who finished, and the time of the last lap when some have one', () => {
    const { headers, data } = buildTable([runner(1, 'Ann', 'Fox', '15.39'), runner(0, 'Bea', 'Roe', '0')]);
    expect(headers).toEqual(['Place', 'Name', 'Distance', 'Gender', 'Gender Place', 'Age Group']);
    expect(data).toEqual([
        { Place: '1', Name: 'Ann Fox', Distance: '15.39', Gender: 'F', 'Gender Place': '1', 'Age Group': 'F40-49' }
    ]);
    expect(buildTable([runner(1, 'Ann', 'Fox', '15', { distance_time: '2:34:41' })]).data[0]).toMatchObject({ Distance: '15', Time: '2:34:41' });
});

test('any other race: the time', () => {
    const { headers, data } = buildTable([runner(1, 'Ann', 'Fox', '3:23:26'), runner(0, 'Bea', 'Roe', '0')]);
    expect(headers).not.toContain('Distance');
    expect(data.map(({ Time }) => Time)).toEqual(['3:23:26']);
});

test('the race\'s name, day and state; not the state of a race abroad', () => {
    expect(pageInfo(PAGE)).toEqual({ pageTitle: '2027 Oak Park Challenge 3hrs', raceDay: '2027-05-06', location: { country: 'USA', state: 'MD' } });
    expect(pageInfo(PAGE.replace('MD', 'ZZ')).location).toBeUndefined();
    expect(pageInfo('')).toEqual({ pageTitle: 'UltraSignup race' });
});

test('the feed is what matters: the page may fail', async () => {
    const get = async url => { if (url.includes('/service/')) return { data: [runner(1, 'Ann', 'Fox', '15.39')] }; throw new Error('blocked'); };
    expect(await fetchUltraSignup('https://ultrasignup.com/results_event.aspx?did=5', get, {})).toMatchObject({ pageTitle: 'UltraSignup race', resultUrl: 'https://ultrasignup.com/results_event.aspx?did=5', data: [{ Name: 'Ann Fox' }] });
    await expect(fetchUltraSignup('https://ultrasignup.com/results_event.aspx?did=5', async () => ({ data: [] }), {})).rejects.toMatchObject({ status: 400 });
});
