import {
    BarController, BarElement, CategoryScale, Chart, Legend, LineController, LineElement, LinearScale, PointElement, ScatterController, Title, Tooltip
} from 'chart.js';

// Loaded by chart.ts only. A chart of another type, or with a filled line,
// needs its parts added here: Chart.js names the missing one in the console.
Chart.register(BarController, BarElement, CategoryScale, Legend, LineController, LineElement, LinearScale, PointElement, ScatterController, Title, Tooltip);

// (asked of the device: "reduce motion")
if (matchMedia('(prefers-reduced-motion: reduce)').matches) Chart.defaults.animation = false;

export { Chart as ChartJs };
