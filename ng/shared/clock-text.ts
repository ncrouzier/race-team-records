// Times as they are typed on a stopwatch (stopwatchTimeDirective.js)

const two = (n: number) => String(n).padStart(2, '0');

// 3210 is 32:10 and 12500 is 1:25:00; a decimal is kept, for sprints: 12.55
export function typedTime(text: string): string {
    const [whole, ...decimals] = text.split('.');
    const fraction = decimals.length ? '.' + decimals.join('').replace(/\D/g, '').slice(0, 2) : '';
    const digits = whole.replace(/\D/g, '').slice(0, 6);
    if (digits.length <= 2) return digits + fraction;
    const hours = digits.slice(0, -4), minutes = digits.slice(-4, -2);
    return (hours ? hours + ':' : '') + minutes + ':' + digits.slice(-2) + fraction;
}

// Null when it is not a time. One or two digits are seconds, as typedTime fills them in.
export function secondsOf(text: string): number | null {
    const parts = text.trim().split(':');
    if (parts.length > 3 || parts.some(part => part === '' || !(Number(part) >= 0))) return null;
    const numbers = parts.map(Number);
    if (numbers.slice(1).some(n => n >= 60)) return null;
    return numbers.reduce((total, n) => total * 60 + n, 0);
}

// 20:30 or 1:02:03; hundredths only when there are some
export function clockText(seconds: number): string {
    const whole = Math.floor(seconds), fraction = seconds - whole;
    const hours = Math.floor(whole / 3600), minutes = Math.floor(whole % 3600 / 60);
    return (hours ? hours + ':' + two(minutes) : minutes) + ':' + two(whole % 60) + (fraction > 0.004 ? fraction.toFixed(2).slice(1) : '');
}
