// The mouth: one drawing with a few numbers for its shape. Each sound pulls it into the real mouth position.
export const SHAPES = {
  rest: { w: 132, o: 0, g: 0, tg: 0 }, press: { w: 92, o: 0, g: 0, tg: 0 },
  b: { w: 74, o: 26, g: 40, tg: 0 }, t: { w: 142, o: 24, g: 0, tg: 0 }, k: { w: 116, o: 58, g: 34, tg: 1 },
};
let n = 0;
export function mouth(svg) {
  const id = 'm' + n++, cur = { ...SHAPES.rest }; let goal = SHAPES.rest, back = 0;
  svg.innerHTML = `<defs><clipPath id="${id}"><path class="in"/></clipPath></defs><path class="up" fill="#ff4f7b" stroke="#1d1457" stroke-width="7" stroke-linejoin="round"/>
    <path class="in" fill="#1d1457"/><g clip-path="url(#${id})"><ellipse class="to" fill="#ff8fae" rx="62" ry="40"/><g class="tu"></g><g class="tl"></g></g><path class="in" fill="none" stroke="#1d1457" stroke-width="6" stroke-linejoin="round"/>
    <path class="sh" fill="none" stroke="#ffd0dc" stroke-width="9" stroke-linecap="round"/>`;
  const teeth = (h, r) => Array.from({ length: 8 }, (_, i) => `<rect x="${(i - 4) * 27 + 1}" y="0" width="25" height="${h}" rx="${r}" fill="#fff"/>`).join('');
  const $ = c => svg.querySelectorAll(c); $('.tu')[0].innerHTML = teeth(46, 7); $('.tl')[0].innerHTML = teeth(46, 7);
  const draw = () => {
    const { w, o, g, tg } = cur, iw = w * 0.84, u = o * 1.15, d = o * 1.25;
    $('.up')[0].setAttribute('d', `M${-w} 0C${-w * .74} ${-26 - u * .8} ${-w * .42} ${-62 - u * .85} ${-w * .17} ${-58 - u * .85}Q0 ${-40 - u * .85} ${w * .17} ${-58 - u * .85}C${w * .42} ${-62 - u * .85} ${w * .74} ${-26 - u * .8} ${w} 0C${w * .74} ${50 + d} ${w * .36} ${70 + d * .9} 0 ${70 + d * .9}C${-w * .36} ${70 + d * .9} ${-w * .74} ${50 + d} ${-w} 0Z`);
    const inn = `M${-iw} 0C${-iw * .5} ${6 - u * 1.25} ${-iw * .2} ${2 - u * 1.25} 0 ${7 - u * 1.2}C${iw * .2} ${2 - u * 1.25} ${iw * .5} ${6 - u * 1.25} ${iw} 0C${iw * .5} ${12 + d * 1.25} ${-iw * .5} ${12 + d * 1.25} ${-iw} 0Z`;
    $('.in').forEach(p => p.setAttribute('d', inn));
    $('.tu')[0].setAttribute('transform', `translate(0 ${5 - 46 - g * .55 + 3})`); $('.tl')[0].setAttribute('transform', `translate(0 ${8 + g * 1.05})`);
    const t = $('.to')[0]; t.setAttribute('cy', 62 + d * .5 - tg * 42); t.setAttribute('rx', 46 + w * .14);
    $('.sh')[0].setAttribute('d', `M${-w * .3} ${48 + d * .98}Q0 ${58 + d * .98} ${w * .3} ${48 + d * .98}`);
  };
  draw();
  return {
    hit(type) { goal = SHAPES[type] || SHAPES.k; back = type === 't' ? 0.09 : 0.14; if (type === 'b') Object.assign(cur, SHAPES.press); },
    // v opens the mouth for held sounds such as singing
    step(dt, v = 0) {
      if (back > 0) { back -= dt; if (back <= 0) goal = null; }
      const to = back > 0 && goal ? goal : { w: SHAPES.rest.w - v * 24, o: v * 52, g: v * 40, tg: 0 }, k = 1 - Math.exp(-dt * (back > 0 ? 55 : 16)); let moved = 0;
      for (const q in cur) { const m = (to[q] - cur[q]) * k; cur[q] += m; moved += Math.abs(m); }
      if (moved > 0.02) draw();
    },
    set(s) { Object.assign(cur, SHAPES[s]); draw(); },
  };
}
