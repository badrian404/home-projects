// What stands in each room of the house on the front page, keyed by project folder.
// wall: the wall color. art: SVG shapes in a 240 x 200 box, with the floor at y = 200.
// Moving parts use the classes at the end of home/house.css. A project without an entry gets its icon on a plain wall.
const flakes = (n, w, h) => Array.from({ length: n }, (_, i) => `<circle class="drop" style="--t:${2.4 + (i % 4) * .5}s;--d:${-i * .7}s;--y:${h}px" cx="${(i * 37) % w}" cy="0" r="${1.6 + (i % 3) * .5}" fill="#fff"/>`).join('');
const cable = Array.from({ length: 9 }, (_, i) => `<path class="pluck" style="--d:${i * .16}s" d="M${78 + i * 10} ${62 + i * 9}V${168 - i * 1.5}" stroke="#7a3f1d" stroke-width="2"/>`).join('');

export const rooms = {
  'tools/blipscope': { wall: '#1f5c63', art: `
    <path d="M30 200v-46h180v46h-10v-36H40v36z" fill="#a8693a"/><path d="M24 148h192v10H24z" fill="#c98549"/>
    <rect x="52" y="52" width="122" height="96" rx="9" fill="#e9dfc8"/><rect x="60" y="60" width="82" height="66" rx="6" fill="#0c2226"/>
    <g stroke="#1d4a4f" stroke-width="1"><path d="M60 82h82M60 104h82M87 60v66M115 60v66"/></g>
    <path class="trace" d="M62 106l8-2 7 3 8-26 7 24 9 2 8-4 7 5 8-36 7 33 9-1" fill="none" stroke="#4ff0c4" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="158" cy="72" r="8" fill="#d9562f"/><circle cx="158" cy="95" r="6" fill="#3a5a5c"/><circle cx="158" cy="114" r="6" fill="#3a5a5c"/>
    <path d="M62 134h50M62 140h34" stroke="#b9ab8c" stroke-width="3"/>
    <rect x="182" y="124" width="26" height="24" rx="3" fill="#22383b"/><path d="M188 124V96M202 124V96" stroke="#22383b" stroke-width="3"/><circle class="blink" cx="189" cy="136" r="2.6" fill="#ffc83d"/><circle class="blink" style="--d:.4s" cx="198" cy="136" r="2.6" fill="#4ff0c4"/>` },

  'tools/blipscope-drive': { wall: '#38407c', art: `
    <rect x="42" y="34" width="156" height="92" rx="4" fill="#15162e"/><path d="M42 98l40-18 50 10 66-26M96 34l-8 92M150 34l10 92" stroke="#3a3d6e" stroke-width="3" fill="none"/>
    <path d="M60 112V84l22-10v26z" fill="#12d3e8"/><path d="M82 100V74l24-14v32z" fill="#2be07c"/><path d="M106 92V60l22 20v18z" fill="#ffc81a"/><path d="M128 98V80l20 6v8z" fill="#ff3b4e"/><path d="M148 94v-8l32-32v28z" fill="#12d3e8"/>
    <path d="M10 200v-26h220v26z" fill="#24284f"/><path d="M10 174h220v7H10z" fill="#5a62a8"/><path d="M20 190h200" stroke="#ffd98a" stroke-width="3" stroke-dasharray="14 12"/>
    <g class="cruise"><path d="M84 160q2-10 14-11l10-13q3-4 9-4h20q6 0 10 5l9 12q14 1 15 11v7H84z" fill="#e8402f"/><path d="M106 149l8-10q2-2 5-2h7v12zM131 137h6q4 0 6 3l7 9h-19z" fill="#cfeef5"/><circle cx="104" cy="167" r="9" fill="#10122a"/><circle cx="152" cy="167" r="9" fill="#10122a"/><circle cx="104" cy="167" r="4" fill="#c9cde8"/><circle cx="152" cy="167" r="4" fill="#c9cde8"/>
    <g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path class="blink" d="M122 126q7-6 14 0"/><path class="blink" style="--d:.3s" d="M116 119q13-11 26 0"/></g></g>` },

  'music/keyboard-harp': { wall: '#8aa37b', art: `
    <ellipse cx="122" cy="197" rx="86" ry="7" fill="#5f7a55"/>
    <path d="M66 184q-14-70 2-132 34 2 48 26t52 22q10 2 10 14l-12 70z" fill="none" stroke="#f0b23c" stroke-width="11" stroke-linejoin="round"/>
    ${cable}
    <rect x="48" y="180" width="140" height="16" rx="5" fill="#f0b23c"/>
    <g fill="#fff8e8"><rect x="58" y="172" width="120" height="13" rx="2"/></g><path d="M70 172v13M82 172v13M94 172v13M106 172v13M118 172v13M130 172v13M142 172v13M154 172v13M166 172v13" stroke="#8c7c5c" stroke-width="1.5"/><path d="M79 172h6v7h-6zM91 172h6v7h-6zM115 172h6v7h-6zM127 172h6v7h-6zM139 172h6v7h-6zM163 172h6v7h-6z" fill="#3a2a1c"/>
    <g class="float"><circle cx="196" cy="86" r="6" fill="#fff8e8"/><path d="M201 86V62l12 5" fill="none" stroke="#fff8e8" stroke-width="3"/></g><g class="float" style="--d:-1.4s"><circle cx="34" cy="98" r="5" fill="#fff8e8"/><path d="M38 98V78" stroke="#fff8e8" stroke-width="3"/></g>` },

  'music/loudlight': { wall: '#2b1748', art: `
    <g style="mix-blend-mode:screen"><path class="sweep" d="M40 20L-6 196h84z" fill="#ff3f8e" opacity=".6"/><path class="sweep" style="--d:-1.1s" d="M120 14L72 196h96z" fill="#38c8ff" opacity=".55"/><path class="sweep" style="--d:-2.1s" d="M200 20l-38 176h84z" fill="#ffc53a" opacity=".5"/></g>
    <path d="M10 14h220v7H10z" fill="#0f071d"/><path d="M32 14h16v14H32zM112 14h16v14h-16zM192 14h16v14h-16z" fill="#0f071d"/>
    <g>${[34, 62, 88, 50, 104, 74, 118, 80, 98, 56, 84, 44].map((h, i) => `<rect class="bar" style="--d:${-(i * .23) % 1.3}s" x="${32 + i * 15}" y="${186 - h}" width="11" height="${h}" rx="3" fill="${['#ff3f8e', '#ff6f61', '#ffc53a', '#5df2a0', '#38c8ff', '#9a7bff'][i % 6]}"/>`).join('')}</g>
    <path d="M14 186h212v14H14z" fill="#0f071d"/>` },

  'music/twinplate': { wall: '#d4622b', art: `
    <path d="M34 200l6-46h160l6 46h-12l-5-34H51l-5 34z" fill="#5a2410"/><rect x="18" y="118" width="204" height="40" rx="7" fill="#231a1c"/>
    <g><ellipse cx="66" cy="120" rx="40" ry="17" fill="#0e0a0b"/><ellipse cx="66" cy="120" rx="28" ry="11.5" fill="none" stroke="#4b3b3e"/><ellipse cx="66" cy="120" rx="13" ry="5.6" fill="#ffd25a"/><path class="orbit" d="M66 120l24-7" stroke="#fff" stroke-width="2" opacity=".8"/>
    <ellipse cx="174" cy="120" rx="40" ry="17" fill="#0e0a0b"/><ellipse cx="174" cy="120" rx="28" ry="11.5" fill="none" stroke="#4b3b3e"/><ellipse cx="174" cy="120" rx="13" ry="5.6" fill="#5fd9e8"/><path class="orbit" d="M174 120l24-7" stroke="#fff" stroke-width="2" opacity=".8"/></g>
    <path d="M110 126h20M120 118v30" stroke="#6c585c" stroke-width="3"/><rect class="slide" x="113" y="122" width="14" height="8" rx="2" fill="#fff"/>
    <rect x="18" y="146" width="204" height="12" rx="6" fill="#3a2b2e"/><path d="M36 152h18M186 152h18" stroke="#ffd25a" stroke-width="3"/>
    <path d="M84 84q0-40 36-40t36 40" fill="none" stroke="#fff1dc" stroke-width="8"/><rect x="74" y="72" width="20" height="32" rx="9" fill="#fff1dc"/><rect x="146" y="72" width="20" height="32" rx="9" fill="#fff1dc"/>` },

  'music/boots-and-cats': { wall: '#ffcc1f', art: `
    <path d="M52 92c18-20 34-34 50-34q10 0 18 9 8-9 18-9c16 0 32 14 50 34-16 34-40 52-68 52s-52-18-68-52z" fill="#ff4f7b" stroke="#1d1457" stroke-width="5" stroke-linejoin="round"/>
    <path d="M66 92c18-10 38-14 54-10 16-4 36 0 54 10-14 22-32 32-54 32s-40-10-54-32z" fill="#1d1457"/><path d="M84 87q36-9 72 0l-4 12q-32-5-64 0z" fill="#fff"/><path d="M96 83v14M108 81v14M120 81v14M132 81v14M144 83v14" stroke="#1d1457" stroke-width="1.5"/><ellipse cx="120" cy="117" rx="22" ry="7" fill="#ff8fae"/>
    <g font-family="Bricolage Grotesque,sans-serif" font-weight="800" font-size="34" stroke="#1d1457" stroke-width="5" paint-order="stroke" stroke-linejoin="round"><text class="float" x="22" y="62" fill="#ff4f7b">B</text><text class="float" style="--d:-.8s" x="108" y="42" fill="#fff">T</text><text class="float" style="--d:-1.6s" x="194" y="62" fill="#43dcec">K</text></g>
    <path d="M150 200v-10h22v-34h6v34h22v10z" fill="#1d1457"/><path d="M175 160l-9-20" stroke="#1d1457" stroke-width="6" stroke-linecap="round"/><rect x="146" y="118" width="22" height="30" rx="11" fill="#493cb0" stroke="#1d1457" stroke-width="4" transform="rotate(-24 157 133)"/>` },

  'pellet-stove': { wall: '#a13d36', art: `
    <path d="M132 0h18v62h-18z" fill="#2a2524"/><path d="M127 54h28v10h-28z" fill="#3b3433"/>
    <path d="M40 200h160v-10H40z" fill="#5b2320"/><rect x="66" y="62" width="112" height="120" rx="8" fill="#2f2928"/><path d="M58 60h128v10H58z" fill="#463d3b"/><path d="M76 182h12v9H76zM156 182h12v9h-12z" fill="#1d1918"/>
    <rect x="80" y="84" width="84" height="70" rx="6" fill="#190d08"/>
    <g class="flame"><path d="M94 150q-6-24 10-38 2 12 8 14 0-24 16-34-2 20 10 28 4-6 3-12 14 20 7 42z" fill="#ff8a1f"/><path d="M106 150q-3-16 8-24 3 9 8 9 1-9 7-14 9 14 5 29z" fill="#ffd84a"/></g>
    <path d="M90 150h64v5H90z" fill="#6b5a50"/><rect x="80" y="84" width="84" height="70" rx="6" fill="none" stroke="#c79b4b" stroke-width="4"/>
    <path d="M92 165h60M92 172h60" stroke="#524745" stroke-width="3"/>
    <path d="M196 190q-4-34 4-42h22q8 8 4 42z" fill="#e2cfa8"/><path d="M200 148h22l-4-9h-14z" fill="#cbb58a"/><path d="M203 164h16v14h-16z" fill="#a13d36"/>` },

  'snow-blower': { wall: '#6fa3c4', art: `
    ${flakes(9, 240, 170)}
    <path d="M0 200v-14q60-10 120-4t120-26v44z" fill="#fff"/>
    <g class="shake"><path d="M118 128l-62-46h-14" fill="none" stroke="#26313c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M94 116h50q8 0 10 8l6 32h-74z" fill="#e8642a"/><path d="M98 104h30v14H98z" fill="#26313c"/><path d="M136 118l4-46q1-10 14-14l12-3 3 13-12 4q-4 2-4 6l-2 40z" fill="#e8642a"/>
    <path d="M156 134h34q8 0 8 8v40h-42z" fill="#c94c18"/><path d="M164 144h30v32h-30z" fill="#4a1c0a"/><path d="M166 176l26-32M166 160l14-16M178 176l14-16" stroke="#ffb08a" stroke-width="4"/>
    <circle cx="112" cy="168" r="23" fill="#1c242c"/><circle cx="112" cy="168" r="11" fill="#e8642a"/><circle cx="112" cy="168" r="23" fill="none" stroke="#3b4854" stroke-width="5" stroke-dasharray="6 6"/></g>
    <g fill="#fff">${[0, 1, 2, 3, 4].map(i => `<circle class="throw" style="--d:${-i * .24}s" cx="172" cy="60" r="${4 + i % 3}"/>`).join('')}</g>` },

  'generator': { wall: '#c99a2e', art: `
    <path d="M24 24h56v44H24z" fill="#8a6717"/><path d="M34 34v22M46 34v16M58 34v24M70 34v14" stroke="#e9c46a" stroke-width="5" stroke-linecap="round"/>
    <path d="M190 0v26" stroke="#463407" stroke-width="3"/><path class="blink" style="--s:.8" d="M178 30a12 12 0 0 1 24 0q0 8-6 13h-12q-6-5-6-13z" fill="#fff6c9"/><path d="M184 26h12v6h-12z" fill="#463407"/>
    <g class="shake"><path d="M56 176V88q0-8 8-8h112q8 0 8 8v88" fill="none" stroke="#2b2f36" stroke-width="8"/><path d="M48 140h144" stroke="#2b2f36" stroke-width="6"/>
    <rect x="70" y="86" width="100" height="32" rx="9" fill="#d23a2c"/><rect x="108" y="79" width="22" height="9" rx="3" fill="#23262c"/>
    <rect x="68" y="122" width="54" height="48" rx="6" fill="#4b525d"/><circle cx="95" cy="146" r="17" fill="#2b2f36"/><g class="spin" style="transform-origin:95px 146px"><path d="M95 131v30M80 146h30" stroke="#aab3c0" stroke-width="5"/></g>
    <rect x="128" y="124" width="46" height="44" rx="5" fill="#e4e7ec"/><circle cx="141" cy="138" r="6" fill="#2b2f36"/><circle cx="160" cy="138" r="6" fill="#2b2f36"/><path d="M136 156h30" stroke="#2b2f36" stroke-width="4"/><circle class="blink" cx="151" cy="149" r="2.5" fill="#2dbd5a"/></g>
    <circle cx="66" cy="184" r="16" fill="#23262c"/><circle cx="66" cy="184" r="6" fill="#aab3c0"/><path d="M172 176h12v24h-12z" fill="#2b2f36"/>` },

  'oil-boiler': { wall: '#59717a', art: `
    <g fill="none" stroke-width="7" stroke-linejoin="round"><path d="M92 74V28h148M112 74V44h128" stroke="#e0603a"/><path d="M72 74V14h168" stroke="#4aa8d8"/></g>
    <g fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="8 16" opacity=".85"><path class="flow" d="M92 74V28h148M112 74V44h128"/><path class="flow back" d="M72 74V14h168"/></g>
    <rect x="48" y="72" width="84" height="116" rx="7" fill="#2b5fa3"/><path d="M48 98h84" stroke="#1d4478" stroke-width="4"/><circle cx="70" cy="85" r="7" fill="#fff"/><path d="M70 85l3-5" stroke="#d23a2c" stroke-width="2"/><rect x="86" y="80" width="36" height="10" rx="2" fill="#0f2a4d"/><path class="blink" style="--s:.6" d="M91 85h12" stroke="#5df2a0" stroke-width="4"/>
    <rect x="66" y="118" width="48" height="36" rx="18" fill="#160c08"/><g class="flame"><path d="M76 146q-2-12 8-20 2 6 6 7 1-9 8-12 9 12 5 25z" fill="#ffa22b"/></g><rect x="66" y="118" width="48" height="36" rx="18" fill="none" stroke="#a9c4e6" stroke-width="4"/>
    <path d="M54 188h14v12H54zM112 188h14v12h-14z" fill="#1d4478"/>
    <rect x="154" y="104" width="38" height="78" rx="19" fill="#8c3b2c"/><rect x="198" y="112" width="34" height="70" rx="17" fill="#a54a38"/><path d="M162 182v18M184 182v18M206 182v18M224 182v18" stroke="#40302b" stroke-width="5"/><path d="M173 182v10h-41" fill="none" stroke="#d6a94a" stroke-width="3"/>` }
};
