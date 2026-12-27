// Builds the house from projects.json. Each "section" is a floor and each project is a room.
// Tools is the attic and "Around the house" is the ground floor; any other section adds a floor in between.
import { rooms } from './rooms.js';
const TOP = 'Tools', GROUND = 'Around the house';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const $ = id => document.getElementById(id), house = $('house'), look = $('look'), list = $('list');
const still = matchMedia('(prefers-reduced-motion: reduce)');

function show(p) {
  const img = el('img'); img.width = 800; img.height = 500; img.alt = ''; img.onerror = () => img.remove(); img.src = `home/shots/${p.folder}.webp`;
  look.replaceChildren(img, el('h3', '', p.name), el('p', '', p.description));
}
function pick(a, p) {
  house.querySelector('.on')?.classList.remove('on');
  house.classList.toggle('pick', !!a);
  if (a) { a.classList.add('on'); show(p); }
}
function room(p, i) {
  const a = el('a', 'room'), view = el('div', 'view'), r = rooms[p.folder];
  a.href = p.folder + '/'; a.style.setProperty('--i', i);
  if (r) { view.style.setProperty('--wall', r.wall); view.innerHTML = `<svg viewBox="0 0 240 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${r.art}</svg>`; }
  else { const icon = el('img'); icon.alt = ''; icon.onerror = () => icon.remove(); icon.src = `home/icons/${p.folder}.svg`; view.append(icon); }
  a.append(view, el('span', 'plate', p.label || p.name));
  a.setAttribute('aria-description', p.description);
  if (matchMedia('(hover: hover)').matches) a.onpointerenter = () => pick(a, p);
  a.onfocus = () => { if (a.matches(':focus-visible')) pick(a, p); };
  a.onblur = () => pick();
  return a;
}
function build(all) {
  const by = new Map([[TOP, []]]);
  for (const p of all) { const s = p.section || GROUND; if (!by.has(s)) by.set(s, []); by.get(s).push(p); }
  const ground = by.get(GROUND); if (ground) { by.delete(GROUND); by.set(GROUND, ground); }
  let i = 0;
  house.insertAdjacentHTML('beforeend', `<div class="chimney" aria-hidden="true"><i class="puff"></i><i class="puff" style="animation-delay:-1.7s"></i><i class="puff" style="animation-delay:-3.4s"></i></div>
    <svg class="mast" viewBox="0 0 70 130" aria-hidden="true"><path d="M35 14v116M20 34h30M25 48h20" stroke="#c9cde8" stroke-width="4"/><circle cx="35" cy="14" r="5" fill="#ff5a4e"/><g fill="none" stroke="#ffd98a" stroke-width="2.5"><circle class="ring" cx="35" cy="14" r="26"/><circle class="ring" style="--d:-1.2s" cx="35" cy="14" r="26"/></g></svg>`);
  for (const [name, items] of by) {
    if (!items.length) continue;
    const floor = el('section', 'floor' + (name === TOP ? ' top' : '')), h = el('h2', '', name), row = el('div', 'rooms' + (items.length > 3 ? ' even' : ''));
    floor.id = name.toLowerCase().replace(/\W+/g, '-'); row.style.setProperty('--n', items.length);
    row.append(...items.map(p => room(p, i++))); floor.append(h, row); house.append(floor);
    const ul = el('ul');
    for (const p of items) { const li = el('li'), a = el('a'); a.href = p.folder + '/'; a.append(el('b', '', p.name), el('span', '', p.description)); li.append(a); ul.append(li); }
    list.append(el('h2', '', name), ul);
  }
  house.append(el('div', 'foot'));
  house.onpointerleave = () => pick();
  show(all[0]);
  setTimeout(() => house.classList.add('lit'), 250);
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
fetch('projects.json').then(r => r.json()).then(build).catch(() => house.append(el('p', '', 'The project list could not load. Try refreshing.')));

// Snow outside
const cv = $('snow'), g = cv.getContext('2d'); let flakes = [], last = 0;
function size() {
  cv.width = innerWidth; cv.height = innerHeight;
  flakes = Array.from({ length: Math.min(110, innerWidth / 11) }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: .8 + Math.random() * 1.8, s: Math.random() * 6 }));
}
function snow(t) {
  if (still.matches) return;
  requestAnimationFrame(snow);
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = '#ffffffb8'; g.beginPath();
  for (const f of flakes) {
    f.y += f.r * 22 * dt; f.x += Math.sin(t / 1400 + f.s) * 9 * dt;
    if (f.y > cv.height) { f.y = -4; f.x = Math.random() * cv.width; }
    g.moveTo(f.x + f.r, f.y); g.arc(f.x, f.y, f.r, 0, 7);
  }
  g.fill();
}
addEventListener('resize', size); size(); requestAnimationFrame(snow);
