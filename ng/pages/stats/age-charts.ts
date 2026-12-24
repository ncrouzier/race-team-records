import type { AgeGroup } from './ages';

// The two charts of the members' ages, for Chart.js

const LABEL_BAND = 32, LABEL_ROW = 16, CLOSE = 55;

interface Drawn {
    ctx: CanvasRenderingContext2D;
    chartArea: { top: number; bottom: number; right: number };
    getDatasetMeta(index: number): { data: { x: number; width: number }[] };
}
type Summary = { mean: number; median: number } | null;

const bars = (groups: readonly AgeGroup[], label: string, data: (number | null)[], color: string) => ({
    labels: groups.map(group => group.label), datasets: [{ label, data, backgroundColor: color, borderColor: color, borderWidth: 1 }]
});
const membersText = (n: number) => n + ' member' + (n === 1 ? '' : 's');

export function agesChart(groups: readonly AgeGroup[], size: number, summary: Summary): object {
    return {
        type: 'bar',
        data: bars(groups, 'Members', groups.map(({ count }) => count), '#3498db'),
        plugins: summary ? [averages(groups, size, summary)] : [],
        options: {
            responsive: true, maintainAspectRatio: false,
            layout: { padding: { top: LABEL_BAND } },
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: ({ parsed }: { parsed: { y: number } }) => membersText(parsed.y) } } },
            scales: { x: { title: { display: true, text: 'Age' } }, y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 }, title: { display: true, text: 'Members' } } }
        }
    };
}

// A dashed line at the average and at the median, named in the band kept free
// above the bars
function averages(groups: readonly AgeGroup[], size: number, { mean, median }: NonNullable<Summary>): object {
    // Where an age falls within its bar
    const xOf = (chart: Drawn, age: number): number | null => {
        const index = Math.max(0, Math.min(groups.length - 1, Math.floor((age - groups[0].from) / size)));
        const bar = chart.getDatasetMeta(0).data[index], share = Math.max(0, Math.min(1, (age - groups[index].from) / size));
        return bar ? bar.x - bar.width / 2 + share * bar.width : null;
    };
    const line = ({ ctx, chartArea: { top, bottom, right } }: Drawn, x: number, color: string, text: string, row: number) => {
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = 'bold 11px Arial';
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(text, Math.min(Math.max(x, 30), right - 30), top - 4 - row * LABEL_ROW);
        ctx.restore();
    };
    return {
        id: 'ageReferenceLines',
        afterDraw: (chart: Drawn) => {
            const meanX = xOf(chart, mean), medianX = xOf(chart, median);
            if (meanX === null || medianX === null) return;
            // One above the other when the names would overlap
            line(chart, meanX, '#e74c3c', 'Avg ' + mean, Math.abs(meanX - medianX) < CLOSE ? 1 : 0);
            line(chart, medianX, '#8e44ad', 'Median ' + median, 0);
        }
    };
}

export function ageGradesChart(groups: readonly AgeGroup[], values: (number | null)[], label: string, zoomed: boolean): object {
    const known = values.filter(value => value !== null), low = Math.min(...known), high = Math.max(...known);
    // Around what is shown, where 0 to 100 would make all the bars look alike
    const margin = (high - low) * 0.15 || 5;
    const range = zoomed && known.length ? { beginAtZero: false, min: Math.max(0, Math.floor(low - margin)), max: Math.ceil(high + margin) } : { beginAtZero: true };
    return {
        type: 'bar',
        data: bars(groups, label, values, '#f39c12'),
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: ({ parsed: { y }, dataIndex }: { parsed: { y: number | null }; dataIndex: number }) =>
                    y === null ? 'No personal bests on file' : label + ': ' + y + '% (' + membersText(groups[dataIndex].graded) + ')' } }
            },
            scales: { x: { title: { display: true, text: 'Age' } }, y: { ...range, title: { display: true, text: label + ' (%)' } } }
        }
    };
}
