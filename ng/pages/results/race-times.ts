import { paceText, timeText } from '../../shared/format';
import { isTimed, lengthRun, milesText, resultText } from '../../shared/timed';
import { Dot, Entry, RaceWithResults, dotsOf, namesOf, sexOf, topOf } from './race';

// The chart of a race's finish times, or distances at a timed race (Chart.js): a dot for each runner, with
// their photo or initials

const GROUPS = [
    { sex: 'Female', label: 'Women', color: '#8E3163' }, { sex: 'Male', label: 'Men', color: '#31708f' }, { sex: 'Unknown', label: 'Unspecified', color: '#6f6f6f' }
];

// What it uses of Chart.js
interface Drawing {
    ctx: CanvasRenderingContext2D;
    data: { datasets: { data: Dot[]; backgroundColor: string }[] };
    getDatasetMeta(index: number): { hidden: boolean | null; data: { x: number; y: number; options?: { radius?: number } }[] };
    draw(): void;
}
interface Hovered { raw: Dot }

const initialsOf = ({ members: [member] }: Entry): string => ((member?.firstname || '').charAt(0) + (member?.lastname || '').charAt(0)).toUpperCase();

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.closePath();
}

// photoOf: where a member's small photo is, if they have one
export function raceTimesChart(race: RaceWithResults, photoOf: (memberId: string) => PromiseLike<string | null>, open: (result: Entry) => void): object | null {
    const dots = dotsOf(race.results, race.racetype), timed = isTimed(race.racetype);
    if (!dots.length) return null;

    let drawing: Drawing | null = null;
    const photos = new Map<string, HTMLImageElement>();
    new Set(dots.flatMap(({ result }) => result.members[0]?._id ?? [])).forEach(id => {
        photoOf(id).then(url => {
            if (!url) return;
            const photo = new Image();
            photo.onload = () => {
                photos.set(id, photo);
                drawing?.draw();
            };
            photo.src = url;
        }, () => {});
    });

    // Ends at the times run, on whole tens of seconds, or the team would be in
    // the middle of a mostly empty line
    // (or on whole miles)
    const first = dots[0].x, last = dots[dots.length - 1].x, unit = timed ? 1 : 1000, pad = Math.max((last - first) * 0.04, unit);
    const groups = GROUPS.map(({ sex, label, color }) => ({
        label, data: dots.filter(({ result }) => sexOf(result) === sex), backgroundColor: color, borderColor: '#fff', borderWidth: 1.5, pointRadius: 10, pointHoverRadius: 12
    })).filter(({ data }) => data.length);

    return {
        type: 'scatter',
        data: { datasets: groups },
        plugins: [{
            id: 'pointInitials',
            afterDestroy: () => { drawing = null; },
            afterDatasetsDraw: (chart: Drawing) => {
                drawing = chart;
                const { ctx } = chart;
                chart.data.datasets.forEach((group, i) => {
                    const { hidden, data } = chart.getDatasetMeta(i);
                    if (hidden) return;
                    data.forEach(({ x, y, options }, at) => {
                        const { result } = group.data[at], photo = photos.get(result.members[0]?._id);
                        ctx.save();
                        if (photo) {
                            // (ringed, to still tell men from women)
                            const radius = options?.radius || 10;
                            circle(ctx, x, y, radius);
                            ctx.save();
                            ctx.clip();
                            ctx.drawImage(photo, x - radius, y - radius, radius * 2, radius * 2);
                            ctx.restore();
                            circle(ctx, x, y, radius);
                            ctx.lineWidth = 2.5;
                            ctx.strokeStyle = group.backgroundColor;
                            ctx.stroke();
                        } else {
                            ctx.font = 'bold 9px sans-serif';
                            ctx.fillStyle = '#fff';
                            ctx.textAlign = 'center';
                            ctx.textBaseline = 'middle';
                            ctx.fillText(initialsOf(result), x, y + 0.5);
                        }
                        ctx.restore();
                    });
                });
            }
        }],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            onHover: (event: { native: Event }, found: unknown[]) => { (event.native.target as HTMLElement).style.cursor = found.length ? 'pointer' : 'default'; },
            onClick: (_: unknown, [found]: { datasetIndex: number; index: number }[]) => { if (found) open(groups[found.datasetIndex].data[found.index].result); },
            plugins: {
                legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'circle' } },
                tooltip: {
                    displayColors: false,
                    callbacks: {
                        title: ([{ raw }]: Hovered[]) => namesOf(raw.result.members),
                        label: ({ raw: { result } }: Hovered) => [
                            resultText(result, race.racetype),
                            ...race.isMultisport ? [] : [paceText(result.time, lengthRun(result, race.racetype)) + ' min/mi'],
                            ...result.agegrade ? ['Age grade ' + result.agegrade + '%'] : [],
                            ...result.ranking?.overallrank ? [result.ranking.overallrank + ' of ' + result.ranking.overalltotal + ' overall'] : []
                        ]
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear', min: Math.max(0, Math.floor((first - pad) / unit) * unit), max: Math.ceil((last + pad) / unit) * unit,
                    title: { display: true, text: timed ? 'Distance' : 'Finish time' },
                    ticks: { autoSkip: true, maxTicksLimit: 10, includeBounds: !timed, callback: (value: number) => timed ? milesText(value) : timeText(Math.round(value / 100) * 100) },
                    grid: { color: '#f0f0f0' }, border: { color: '#f0f0f0' }
                },
                y: { display: false, min: -0.6, max: topOf(dots) + 0.6 }
            }
        }
    };
}
