// The account dialog and its button. Playing needs an account, so on a game's page the dialog opens by itself without one, and stays.
// Shared by every game on the site.
import * as account from './account.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const MIN = 8, box = document.querySelector('#account'), opener = document.querySelector('#account-open');
const WHY = {
  'name-taken': 'That username is taken. Try another.', 'name-bad': 'Usernames are 2 to 14 letters, numbers, - or _.',
  'auth/email-already-in-use': 'That email already has an account. Sign in instead, or reset the password.',
  'auth/invalid-email': 'That doesn’t look like an email address.', 'auth/weak-password': 'Choose a longer password.', 'auth/password-does-not-meet-requirements': 'Choose a stronger password.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.', 'auth/user-disabled': 'This account has been turned off.',
  'auth/network-request-failed': 'Can’t reach the account service. Check your connection and try again.',
};
for (const c of ['invalid-credential', 'wrong-password', 'user-not-found', 'invalid-login-credentials']) WHY['auth/' + c] = 'That email and password don’t match.';
const why = e => WHY[e.code] || 'Something went wrong. Check your connection and try again.';
const field = (label, name, attrs, hint = '') => `<label>${label}<input name="${name}" required ${attrs}>${hint && `<small>${hint}</small>`}</label>`;
const email = field('Email', 'email', 'type="email" autocomplete="username"');
const now = (label = 'Password') => field(label, 'password', 'type="password" autocomplete="current-password"');
const fresh = (label = 'Password') => field(label, 'next', `type="password" autocomplete="new-password" minlength="${MIN}"`, `At least ${MIN} characters.`);
const username = field('Username', 'name', 'minlength="2" maxlength="14" pattern="[A-Za-z0-9_\\-]+" autocomplete="nickname" autocapitalize="none" spellcheck="false"', 'Other players see this. 2 to 14 letters, numbers, - or _.');
const to = (view, text) => `<button type="button" class="btn small quiet" data-view="${view}">${text}</button>`;

let view = '', hooks = {};
const FORMS = {
  signin: { title: 'Sign in', body: () => email + now(), go: 'Sign in', links: to('signup', 'Create an account') + to('forgot', 'Forgot password'), run: d => account.signIn(d.email, d.password) },
  signup: { title: 'Create an account', body: () => `<p>${hooks.invited() ? '<b>A friend invited you to a game.</b> Create a free account to join it.' : 'You need a free account to play. It starts you with 1,000,000 Quantabucks and keeps your finished games on every device you use.'}</p>${username}${email}${fresh()}<p><small>We store your username, email, Quantabucks and finished games, including the names of people you played with, using Google’s Firebase service. Other players can see when you were last here, unless you hide it under “Who’s online”. You can delete them here at any time.</small></p>`,
    go: 'Create account', links: to('signin', 'I already have an account'), run: d => account.signUp(d.name, d.email, d.next) },
  forgot: { title: 'Reset your password', body: () => email, go: 'Send reset link', links: to('signin', 'Back'), run: async d => { await account.forgot(d.email); show('signin', 'If that email has an account, a reset link is on its way. Check your spam folder too.'); return true; } },
  name: { title: 'Choose a username', body: () => username, go: 'Save username', links: '<button type="button" class="btn small quiet" data-out>Sign out</button>', run: d => account.chooseName(d.name) },
  password: { title: 'Change password', body: () => now('Current password') + fresh('New password'), go: 'Change password', links: to('home', 'Back'), run: async d => { await account.changePassword(d.password, d.next); show('home', 'Your password is changed.'); return true; } },
  remove: { title: 'Delete your account', body: () => `<p>This deletes your username, email, Quantabucks and past games for good. Games other people finished with you stay in their own lists.</p>${now()}`, go: 'Delete account for good', links: to('home', 'Back'), run: async d => { await account.deleteAccount(d.password); hooks.forget(); show('signup', 'Your account is deleted.'); return true; } },
};
const needed = () => !account.current()?.name, held = () => needed() && hooks.required; // held: the card can't be closed
const back = document.querySelector('a.back'); // only game pages have one
const top = title => `${held() && back ? `<a class="btn small back" href="${esc(back.href)}">All games</a>` : ''}<div class="rules-top"><h2>${title}</h2>${held() ? '' : '<button type="button" class="btn small" data-close>Close</button>'}</div>`;
function show(next, note = '') {
  view = next; const me = account.current(), f = FORMS[view], said = `<p class="said" role="status">${esc(note)}</p>`;
  if (f) {
    box.innerHTML = `${top(f.title)}${said}<form>${f.body()}<p class="alert" role="alert"></p><button class="btn main" type="submit">${f.go}</button><div class="links">${f.links}</div></form>`;
    if (box.open) box.querySelector('input').focus();
    return;
  }
  box.innerHTML = `${top(esc(me.name))}${said}<p id="account-email">&nbsp;</p>${hooks.extra()}<p class="alert" role="alert"></p>
    <p><button type="button" class="btn main" data-out>Sign out</button></p><div class="links">${to('password', 'Change password')}${to('remove', 'Delete account')}</div>`;
  account.details().then(d => {
    const el = box.querySelector('#account-email'); if (!d || !el || view !== 'home') return;
    el.innerHTML = `${esc(d.email)}${d.verified ? '' : '<br><small>Not confirmed yet. Password resets go to this address, so make sure it’s right.</small> <button type="button" class="btn small" data-link>Send a confirmation link</button>'}`;
  }).catch(e => { const el = box.querySelector('#account-email'); if (el) el.textContent = why(e); });
}
const start = () => { const me = account.current(); return !me ? 'signup' : me.name ? 'home' : 'name'; };
function open() { show(start()); box.showModal(); box.querySelector('input')?.focus(); account.load().catch(() => {}); } // the first field, not the link above it
export function refresh(note) { if (box.open && view === 'home') show(start(), note); }
// Asks for an account whenever there is none, but never interrupts a game: that waits until the player is back home.
export function requireAccount() {
  if (!held() || box.open || hooks.playing()) return;
  open();
}
// For anything played with other people: whether someone is signed in. If not, asks them to.
export function signedInFirst() { if (needed() && !box.open) open(); return !needed(); }
const signedInNow = () => { if (hooks.extra()) show('home'); else box.close(); }; // stays only if there are games to add
const label = () => { opener.textContent = account.current()?.name ? `Account: ${account.current().name}` : account.current() ? 'Finish signing up' : 'Sign in'; };

// extra(): HTML for the signed-in view. flush(): sends unsent games, giving how many are left. forget(): drops this device's copy.
// required: false on a page where nothing is played, so the card only opens when asked for.
// playing(): whether a game is on screen. invited(): whether the page was opened from an invite link.
export function initAccount(h) {
  hooks = { required: true, ...h }; label();
  account.watch(() => { label(); if (!box.open) requireAccount(); else if (!box.querySelector('[data-busy]')) needed() ? show(start()) : signedInNow(); });
  if (account.current()) account.load().catch(console.error);
  requireAccount();
}
opener.addEventListener('click', open);
box.addEventListener('cancel', e => { if (held()) e.preventDefault(); });
box.addEventListener('close', requireAccount); // browsers let a second Escape through
box.addEventListener('submit', async e => {
  e.preventDefault(); const f = FORMS[view], b = e.target.querySelector('[type=submit]'), alert = box.querySelector('.alert'); if (b.disabled) return;
  const d = Object.fromEntries(new FormData(e.target)); for (const k of ['name', 'email']) if (d[k]) d[k] = d[k].trim();
  b.disabled = true; b.dataset.busy = ''; b.textContent = 'One moment…'; alert.textContent = '';
  try { if (!await f.run(d)) needed() ? show(start()) : signedInNow(); }
  catch (err) {
    if (!err.code) console.error(err);
    if (view !== 'name' && account.current() && !account.current().name) { show('name'); box.querySelector('.alert').textContent = why(err); return; }
    alert.textContent = why(err); b.disabled = false; delete b.dataset.busy; b.textContent = f.go;
  }
});
box.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if ('close' in b.dataset) return box.close(); // here, because not every page has its own handler for these buttons
  if (b.dataset.view) return show(b.dataset.view);
  const alert = box.querySelector('.alert');
  if ('link' in b.dataset) { b.disabled = true; try { await account.sendLink(); b.textContent = 'Sent. Check your spam folder too'; } catch (err) { b.disabled = false; alert.textContent = why(err); } }
  if ('out' in b.dataset) {
    b.disabled = true; const left = b.dataset.out === 'sure' ? 0 : await hooks.flush();
    if (left) { b.disabled = false; b.dataset.out = 'sure'; b.textContent = 'Sign out anyway'; alert.textContent = `${left} ${left === 1 ? 'change to your past games hasn’t' : 'changes to your past games haven’t'} uploaded yet. Signing out now loses ${left === 1 ? 'it' : 'them'}.`; return; }
    try { b.dataset.busy = ''; await account.signOut(); hooks.forget(); show('signin', 'You’re signed out.'); } catch (err) { b.disabled = false; alert.textContent = why(err); }
  }
});
