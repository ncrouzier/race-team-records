import { Score } from './head-to-head';

// Colours and names of the two compared
export interface Side { name: string; color: string }

interface Bar { y: number; x: number; height: number }
interface Drawn {
    ctx: CanvasRenderingContext2D;
    scales: { y: { getPixelForValue(value: number): number } };
    chartArea: { left: number; right: number };
    data: { datasets: { counts: number[] }[] };
    getDatasetMeta(index: number): { data: Bar[] };
}

// The share of the races each won, year by year
export function winsByYear(years: readonly (Score & { year: number })[], first: Side, second: Side, tieColor: string): object {
    const bars = (label: string, color: string, countOf: (score: Score) => number) => ({
        label, backgroundColor: color, counts: years.map(countOf),
        data: years.map(year => countOf(year) / (year.wins + year.losses + year.ties) * 100)
    });
    return {
        type: 'bar',
        data: {
            labels: years.map(({ year }) => String(year)),
            datasets: [
                bars(first.name + ' Wins', first.color, ({ wins }) => wins), bars(second.name + ' Wins', second.color, ({ losses }) => losses),
                ...years.some(({ ties }) => ties) ? [bars('Ties', tieColor, ({ ties }) => ties)] : []
            ]
        },
        plugins: [{ id: 'h2hBarLabels', afterDraw: drawCounts }],
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top' },
                tooltip: { callbacks: {
                    label: ({ dataset, dataIndex, parsed }: { dataset: { label: string; counts: number[] }; dataIndex: number; parsed: { y: number } }) =>
                        dataset.label + ': ' + dataset.counts[dataIndex] + ' (' + parsed.y.toFixed(0) + '%)'
                } }
            },
            scales: { x: { stacked: true }, y: { stacked: true, min: 0, max: 100, ticks: { callback: (value: number) => value + '%' } } }
        }
    };
}

// How many races, in each bar tall enough for it, and a line at half
function drawCounts(chart: Drawn): void {
    const { ctx, scales, chartArea, data } = chart;
    const half = scales.y.getPixelForValue(50), clear = 10;
    ctx.save();
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    data.datasets.forEach(({ counts }, index) => chart.getDatasetMeta(index).data.forEach((bar, i) => {
        if (!counts[i] || bar.height <= 16) return;
        const middle = bar.y + bar.height / 2;
        // (never on the line)
        const y = Math.abs(middle - half) >= clear ? middle : bar.y < half ? half - clear : half + clear;
        ctx.fillText(String(counts[i]), bar.x, y);
    }));
    ctx.beginPath();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.moveTo(chartArea.left, half);
    ctx.lineTo(chartArea.right, half);
    ctx.stroke();
    ctx.restore();
}
