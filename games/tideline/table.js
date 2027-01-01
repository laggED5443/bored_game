// The four seats on the home screen, drawn the same way for the host and for friends who open the link.
import { art } from './art.js';

const PEOPLE = [['octopus', '#b5476b', '#f6c9b0'], ['seahorse', '#e08a1e', '#7a3f10'], ['jelly', '#6a62b5', '#d9d3ff'], ['star', '#d9622b', '#ffd7a8']];
const COMPUTERS = [['crab', '#c2512f', '#ffd7a8'], ['fish', '#2f7fa3', '#f0c43c'], ['urchin', '#5b3a78', '#b79ad0'], ['snail', '#8d5a3b', '#f0d9ad']];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const btn = (act, i, text, cls = '') => `<button class="btn ${cls}" id="seat-${i}-${act}" data-seat="${act}:${i}">${text}</button>`;

// seats: checkTable() seats. you: your seat, or null while only looking.
// mode: 'edit' (host, new game), 'resume' (host, saved game), 'guest'. name: what a guest would sit down as.
export function tableHTML(seats, you, mode, name) {
  const mine = mode === 'guest' && you === null ? seats.findIndex(s => s?.kind === 'open') : -1;
  return seats.map((s, i) => {
    if (i === mine) return `<li class="tile empty"><b>Your seat</b>${btn('sit', i, `Sit here as ${esc(name)}`)}</li>`;
    if (!s) return `<li class="tile empty"><b>Empty seat</b>${mode === 'edit' ? btn('invite', i, 'Invite a friend') + btn('bot', i, 'Add computer') : ''}</li>`;
    if (s.kind === 'open') return `<li class="tile empty"><b>Waiting for a friend</b>${mode === 'edit' ? btn('bot', i, 'Use a computer') + btn('clear', i, 'Remove', 'quiet') : ''}</li>`;
    const [kind, c1, c2] = (s.kind === 'bot' ? COMPUTERS : PEOPLE)[i];
    const about = i === you ? 'You' : { host: 'Host', friend: 'Here', away: 'Not connected', bot: `Computer, ${s.level}` }[s.kind];
    return `<li class="tile ${i === you ? 'you' : ''} ${s.kind}">${art({ art: kind, c1, c2 })}<div><b>${esc(s.name)}</b><small>${about}</small></div>
      ${mode === 'edit' && s.kind === 'bot' ? btn('level', i, 'Change difficulty', 'small') : ''}${mode !== 'guest' && s.kind === 'away' ? btn('bot', i, 'Use a computer', 'small') : ''}${mode === 'edit' && i ? btn('clear', i, 'Remove', 'small quiet') : ''}</li>`;
  }).join('');
}
