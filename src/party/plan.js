// Rides planned for later: which trains there are, what the invitation says, and the calendar file.
// Times are the clock in India, because the train is there; a reader elsewhere also sees their own.
import { clockText } from '../core/timetable.js';
import { scheduleOf } from './engine.js';
import { stationName } from './content.js';
import { showCode, tidyCode } from './id.js';
const IST = 19800, HALF = 10800;
export const DOORS = 1080;                        // s before the departure from which that train can be boarded (the last one has left the platform)
export const everyone = dep => (dep + IST) % 86400 === 75600; // the 9 pm from Sabarmati: the one train a day strangers agree on, so that coaches fill up
export const departures = (now, n = 8) => { const first = Math.ceil((now + 60 + IST) / HALF) * HALF - IST; return Array.from({ length: n }, (_, i) => ride(first + i * HALF, now)); };
const day = (sec, tz) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).format(sec * 1000), dayNo = sec => Math.floor((sec + IST) / 86400);
export function ride(dep, now) {
  const tr = scheduleOf(dep), a = tr.stops[0].id, z = tr.stops.at(-1).id, d = dayNo(dep) - dayNo(now), here = -new Date(dep * 1000).getTimezoneOffset() * 60;
  return { dep, arr: tr.arr ?? tr.stops.at(-1).arr, time: clockText(dep), from: stationName(a), to: stationName(z), day: d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : day(dep, 'Asia/Kolkata'), date: day(dep, 'Asia/Kolkata'),
    yours: here === IST ? '' : new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(dep * 1000), everyone: everyone(dep), doors: clockText(dep - DOORS) };
}
export const linkOf = (code, dep) => `${location.origin}${location.pathname}#party${code ? `=${showCode(code)}` : ''}${dep ? `${code ? '&' : '='}dep=${dep}` : ''}`;
// what stands behind #party : a code, a whole link, or a planned train. Only whole trains up to eight days ahead count
export function readLink(text, now) { const t = String(text || ''), code = tidyCode(t.split('&')[0]) || tidyCode((t.match(/party=([A-Za-z0-9-]+)/) || [])[1]) || null, dep = +(t.match(/dep=(\d{10})\b/) || [])[1] || 0; return { code, dep: dep && (dep + IST) % HALF === 0 && dep > now && dep < now + 8 * 86400 ? dep : 0 }; }
export const invite = (r, code) => `${code ? 'Ride with me' : 'Ride with everyone'}: the ${r.time} from ${r.from}, ${r.date} (India time). Board from ${r.doors}. It is a simulated bullet train; the company is real.`;
const esc = t => t.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n'), stamp = sec => new Date(sec * 1000).toISOString().replace(/[-:]|\.\d+/g, '');
const fold = l => { const out = []; let b = ''; for (const ch of l) { if (new TextEncoder().encode(b + ch).length > 73) { out.push(b); b = ' '; } b += ch; } out.push(b); return out.join('\r\n'); };
export function calendar(r, code, now) { // RFC 5545: lines end in CRLF and are at most 75 bytes long
  const url = linkOf(code, r.dep); return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Line 508//Party train//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:line508-${r.dep}-${code || 'everyone'}@line508`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(r.dep)}`, `DTEND:${stamp(r.arr)}`,
    `SUMMARY:${esc(`Line 508: the ${r.time} from ${r.from}`)}`, `DESCRIPTION:${esc(`${invite(r, code)}\n${url}`)}`, `URL:${url}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT15M', `DESCRIPTION:${esc(`Your train boards now: ${r.from}, ${r.time}`)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
export function saveCalendar(r, code, now) { const u = URL.createObjectURL(new Blob([calendar(r, code, now)], { type: 'text/calendar;charset=utf-8' })), a = document.createElement('a'); a.href = u; a.download = `line-508-${r.time.replace(/\W+/g, '-')}.ics`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
