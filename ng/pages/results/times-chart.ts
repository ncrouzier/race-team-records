import { timeText } from '../../shared/format';
import { Distribution } from './standing';

// The chart of every time at a distance (Chart.js): how many in each bar, with
// the bar of the result shown in orange. A click opens a bar's results.
export function timesChart({ buckets, markIndex, markTime, total }: Distribution, axis: string, open: (bar: number) => void): object {
    return {
        type: 'bar',
        data: {
            // The last bar has everyone slower
            labels: buckets.map(({ start, overflow }) => (overflow ? '≥ ' : '') + timeText(start)),
            datasets: [{
                label: axis, data: buckets.map(({ count }) => count), backgroundColor: buckets.map((_, i) => i === markIndex ? '#E99002' : '#BFD9E2'),
                borderWidth: 0, categoryPercentage: 1, barPercentage: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            onClick: (_: unknown, [bar]: { index: number }[]) => { if (bar) open(bar.index); },
            onHover: (event: { native?: Event }, found: unknown[]) => {
                const target = event.native?.target as HTMLElement | undefined;
                if (target) target.style.cursor = found.length ? 'pointer' : 'default';
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        footer: () => 'Click to see these results',
                        title: ([{ dataIndex }]: { dataIndex: number }[]) => {
                            const { start, end, overflow } = buckets[dataIndex];
                            return overflow ? 'Slower than ' + timeText(start) : timeText(start) + ' – ' + timeText(end!);
                        },
                        label: ({ dataIndex }: { dataIndex: number }) => {
                            const { count } = buckets[dataIndex];
                            const text = count + ' result' + (count === 1 ? '' : 's') + ' (' + (total ? count / total * 100 : 0).toFixed(1) + '%)';
                            return dataIndex === markIndex ? [text, 'This result: ' + timeText(markTime)] : text;
                        }
                    }
                }
            },
            scales: {
                x: { title: { display: true, text: 'Finish time' }, ticks: { autoSkip: true, maxTicksLimit: 14, maxRotation: 45 }, grid: { display: false } },
                y: { beginAtZero: true, title: { display: true, text: axis }, ticks: { precision: 0 } }
            }
        }
    };
}
