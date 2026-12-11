const paths = {
  plastic: 'M2 9 15 3l7 5-13 6zM2 14l7 5 13-6M2 18l7 5 13-6',
  platinum: 'M2 17h5V8a5 5 0 0 1 10 0v9h5M2 21h7V10m13 11h-7V10',
  oxide: 'M12 3 2 9l10 5 10-5zM2 13l10 5 10-5M2 17l10 5 10-5',
  hollow: 'M3 3v11q0 4 4 4t4-4V3zM7 18v4M14 3v11q0 4 3.5 4t3.5-4V3zM17.5 18v4M5 6h4m7 0h3',
  'uv-led': 'M6 16h12m-11 0v-6a5 5 0 0 1 10 0v6M10 17v5m4-5v4M2 8h2m16 0h2M3 4l2 2m16-2-2 2',
  glass: 'M8 21h8l1-2v-3a8 8 0 1 0-10 0v3zM8 17h8M7.5 10q0-4 4-5',
  coil: 'M2 17h3V8C5 3 9 3 9 8v8c0 5-4 5-4 0M9 8c0-5 4-5 4 0v8c0 5-4 5-4 0m4-8c0-5 4-5 4 0v8c0 5-4 5-4 0m4-8c0-5 4-5 4 0v9h2',
  vacuum: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 4v3m8 5h-3M4 12h3m5 8v-3m0-5 4-4',
  gas: 'M3 8h11a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2.5-2.5M5 16h8a3 3 0 1 1-3 3',
  carbon: 'M6 21V9a6 6 0 0 1 12 0v12M3 21h6m6 0h6M6 16l5-4m7 4-5-4',
  mercury: 'M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0C19 11 14 6 12 2ZM8.5 15q0 2 2 3',
  phosphors: 'M10 4Q9 12 3 12q6 0 7 8 1-8 7-8-6 0-7-8ZM18 2v6m-3-3h6m-2 11v5m-2.5-2.5h5',
  blue: 'M6 16h12m-11 0v-6a5 5 0 0 1 10 0v6M10 17v5m4-5v4M12 1v1M3 4l2 2m16-2-2 2',
  colors: 'M7 8a5 5 0 1 0 0-.1ZM2 15a5 5 0 1 0 0-.1ZM12 15a5 5 0 1 0 0-.1Z'
}
export const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id] || 'M3 12h18M12 3v18'}"/></svg>`

const repeat = (n, fn) => Array.from({length:n}, (_,i) => fn(i)).join('')
function gradient(id, colors, radial=false, vertical=false) {
  const tag = radial ? 'radialGradient' : 'linearGradient'
  return `<${tag} id="${id}" ${vertical ? 'x2="0" y2="1"' : ''}>${colors.map((c,i) => {
    const [color,opacity=1] = c.split('/')
    return `<stop offset="${i/(colors.length-1)}" stop-color="#${color}" stop-opacity="${opacity}"/>`
  }).join('')}</${tag}>`
}
const metal = ['252435','727186','e4dfed','888898','585767','343449','615f71','bbb9c4','353448']
const lens = ['dbeaff/.4','eefaff/.12','ffffff/.025','e0f2ff/.05','e4ecff/.15','cedbff/.04','d1e5ff/.35']
const shade = (id) => `url(#${id})`
function halo(x,y,r,color,opacity=1) {
  return `<circle class="on" cx="${x}" cy="${y}" r="${r}" opacity="${opacity}" fill="${shade(color)}"/>`
}
function stroke(path,color,width=1,extra='') {
  return `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`
}
function glow(path,color,width=2,core='#fffde9') {
  return stroke(path,'#524e5a',width)+`<g class="on">`+
  stroke(path,color,width+6,'filter="url(#soft)"')+
  stroke(path,color,width+1)+stroke(path,core,width*.64)+'</g>'
}
function bulb(){
  const shape='M64 156C63 119 33 119 33 77a57 57 0 0 1 114 0c0 42-30 42-31 79Z'
  return `
    ${halo(90,93,124,'amber',.65)}
    <path d="${shape}" stroke="#d4c4aa" fill="url(#glass-skin)" stroke-width="1.3"/>
    <path class="on" d="${shape}" fill="url(#lit-glass)"/>
    ${stroke('M38 77Q40 38 78 27M142 62q3 12-1 26','#fff9dd',2,'opacity=".75"')}
    <path fill="#fff9e7" opacity=".59" d="M46 61Q55 34 81 33Q59 41 54 61Q48 76 46 61"/>
    ${stroke('M48 94q6 12 16 23m64-6q-14 15-17 35','#ffefcd',2,'opacity=".52"')}
    <path d="M78 157l5-17v-26q-4-8 0-10h14q4 2 0 10v26l5 17z" fill="url(#glass-skin)" stroke="#fff1c5" opacity=".65"/>
    ${stroke('M77 160l-2-40-11-42m41 82v-40l11-42M90 145V65m0 7L76 99m14-27 14 27','#716050',1.5)}
    ${halo(90,87,76,'amber')}
    ${glow('M63 78l13 21 14-35 14 35 13-21','#ff9425',2.9)}
    <path fill="url(#metal)" d="M63 153h54l-5 39-13 14H81l-13-14Z"/>
    ${repeat(6,i=>`<rect x="${63+i*.8}" y="${153+i*6.4}" width="${54-i*1.6}" height="7" rx="3.5" fill="url(#metal)" stroke="#292535" transform="rotate(-4 90 ${155+i*6.4})"/>`)}
    <path d="M77 200h26l-4 7H81z" fill="#282635"/><rect x="82" y="206" width="16" height="4" rx="2" fill="url(#metal)"/>
    <path class="on" d="M63 153h54l-5 40H68Z" fill="url(#bounce)"/>`
}
function cathode(){
  return `
    ${halo(90,93,105,'orange',.75)}
    ${[53,127].map(x=>`
      <rect x="${x-4}" y="102" width="8" height="94" fill="url(#metal)"/>
      <rect x="${x-5}" y="104" width="10" height="66" class="on" fill="url(#bounce)"/>
      ${repeat(5,i=>`<rect x="${x-10}" y="${155+i*7}" width="20" height="8" rx="3" fill="url(#metal)" stroke="#262636"/>`)}
      <rect x="${x-7}" y="191" width="14" height="17" fill="url(#metal)"/>`).join('')}
    ${stroke('M53 105V90h74v15','#827466',4)}
    <g class="on">${stroke('M48 89h84','#ff5b23',22,'filter="url(#soft)"')}</g>
    ${repeat(14, i=>`<g transform="translate(${47+i*6.5} 88) skewX(-9)">
      <ellipse rx="4" ry="13" fill="none" stroke="#7e7375" stroke-width="3"/>
      <ellipse class="on" rx="4" ry="13" fill="none" stroke="#ff5c24" stroke-width="4"/>
      ${stroke('M0-13C6-13 6 13 0 13','#ffefab',2.5,'class="on"')}</g>`)}
    <rect x="32" y="195" width="116" height="14" rx="4" fill="url(#metal)" stroke="#252634"/>
    ${stroke('M35 199h110m-110 6h110','#15131c',1.4)}
  `
}
function tube(){
  const path='M66 175V62a24 24 0 0 1 48 0v113'
  return `${halo(90,108,127,'mint',.47)}
    ${stroke(path,'#878b9b',26)}
    ${stroke(path,'#424757',23)}
    ${glow(path,'#74ffed',24,'#e4ffff')}
    ${stroke(path,'#fff',9,'class="on"')}
    ${[66,114].map(x=>`
      <rect x="${x-14}" y="166" width="28" height="22" rx="2" fill="url(#metal)"/>
      <rect x="${x-13}" y="167" width="26" height="14" class="on" fill="#95fff6" opacity=".28"/>
      ${repeat(3,i=>stroke('M'+(x-13)+' '+(170+i*7)+'h26','#242e3b',1.2))}
      <rect x="${x-11}" y="188" width="22" height="5" rx="2" fill="#5f6170"/>
      ${[-8,4].map(dx=>`<rect x="${x+dx}" y="192" width="4" height="16" rx="1" fill="url(#metal)"/>`).join('')}`).join('')}`
}
function strip(){
  const path = 'M75 173V53a15 15 0 0 1 30 0v120'
  return `${halo(90,106,110,'rose',.55)}
    ${stroke('M75 180v10q0 12-15 12H41M105 180v10q0 12 15 12h19','#616578',3)}
    ${stroke('M75 180v10q0 12-15 12H41','#ca6979',2)}
    ${glow(path,'#fc82ca',10,'#fff1fc')}
    ${[75,105].map(x=>`<rect x="${x-7}" y="164" width="14" height="24" rx="2" fill="url(#metal)"/>
      <rect x="${x-6}" y="164" width="12" height="12" fill="url(#pink-bounce)" class="on"/>
      ${stroke('M'+(x-6)+' 181h12','#222435',3)}`).join('')}`
}
function led(color, lit){
  const shape='M56 137V92a34 34 0 0 1 68 0v45z'
  return `
    ${halo(90,100,108,color,.65)}
    <path d="M73 211V118h-6v-12h15v105ZM103 204v-85l-14-15h23v100Z" fill="url(#metal)" stroke="#a2a3b0"/>
    <path d="${shape}" fill="url(#glass-skin)" stroke="#c4c4d6"/>
    <path class="on" d="${shape}" fill="${lit}" opacity=".47" stroke="${lit}" stroke-width="2"/>
    ${stroke('M64 100V90a26 26 0 0 1 19-24M119 93v22','#fff',3,'opacity=".7"')}
    <rect x="50" y="134" width="80" height="11" rx="3" fill="url(#glass-skin)" stroke="#888c9e"/>
    ${stroke('M50 137h80',lit,2,'class="on"')}
    ${stroke('M74 107q6-20 22-3','#f8f4e1',1.3)}
    ${halo(90,99,58,color)}
    ${halo(90,99,32,'pearl')}
    <ellipse class="on" cx="90" cy="99" rx="11" ry="6" fill="white"/>`
}
function rgb(){
  return [['red','#ff425f',-24],['mint','#4dff9c',0],['blue-light','#368eff',24]].map(([c,lit,angle])=>
    `<g transform="rotate(${angle} 90 206) translate(90 206) scale(.66 .9) translate(-90 -206)">${led(c,lit)}</g>`).join('')
}
function lcd(){
  return `
    ${halo(90,119,119,'blue-light',.32)}
    <rect x="79" y="155" width="22" height="48" fill="url(#metal)"/>
    <path d="M77 191h26l29 11v5H48v-5z" fill="url(#metal)" stroke="#66657c"/>
    <rect x="4" y="66" width="172" height="105" rx="6" fill="#212331" stroke="#9595a5" stroke-width="1.5"/>
    <rect x="9" y="71" width="162" height="90" fill="#10121c"/>
    <g class="on">
      <rect x="9" y="71" width="162" height="90" fill="url(#sky)"/>
      <circle cx="110" cy="119" r="17" fill="#ffdcc1"/>
      ${repeat(25,i=>`<circle cx="${13+(i*37)%153}" cy="${74+(i*i*11)%31}" r="${i%3===0?.9:.45}" opacity=".8" fill="white"/>`)}
      <path d="M9 131 43 105 74 127 91 120 126 135 157 106 171 111V161H9Z" fill="#7562ae"/>
      <path d="M9 111 37 124 48 120 79 143 110 132 121 135 155 118 171 125V161H9Z" fill="#453979"/>
      <path d="M9 131 56 149 107 140 122 145 171 134V161H9Z" fill="#24244c"/>
      <path d="M63 161 106 141 113 142 99 149 116 154 128 161" fill="#af88cd"/>
      <circle cx="165" cy="166" r="1.5" fill="#95ffc4"/>
    </g>`
}
function crystals(){
  const sheet = 'M12 0 90-36 168 0 90 36Z'
  return `
    ${halo(90,136,100,'blue-light',.35)}
    ${[156,118].map(y=>`<g transform="translate(0 ${y})">
      <path d="${sheet}" fill="#39445d" stroke="#9596a6" transform="translate(0 6)"/>
      <path class="on" d="${sheet}" fill="#659fff" opacity=".72" stroke="#89ccff" stroke-width="2"/>
      <path d="${sheet}" fill="url(#glass-skin)" stroke="#d0e7fe"/>
      ${repeat(7,i=>stroke('M'+(23+9*i)+' '+(5+i*4.2)+'l78-36','#eefbff',1,'opacity=".5"'))}
      ${repeat(7,i=>stroke('M'+(23+9*i)+' '+(-5-i*4.2)+'l78 36','#eefbff',1,'opacity=".4"'))}
    </g>`).join('')}`
}
const scenes = {bulb,cathode,tube,strip,white:()=>led('amber','#ffcf69'),
  'uv-white':()=>led('violet','#c8a4ff'),rgb,crystals,lcd}
const glowColors = {amber:'ffad33',orange:'ff5524',mint:'5cffe4',rose:'ff66bc',red:'ff244b',pearl:'fffdef','blue-light':'527dff',violet:'9852ff'}
export function illustration(id){
  const defs = gradient('metal',metal)+gradient('glass-skin',lens)+
    gradient('lit-glass',['ffeab7/.03','ffa42b/.14','ffbf5a/.49'],true)+
    gradient('bounce',['ffba56/.9','ffae3d/0'],false,true)+
    gradient('pink-bounce',['ff74aa','ff89cc/0'],false,true)+
    gradient('sky',['343574','9363bc','fc9e97','f4b299'],false,true)+
    Object.entries(glowColors).map(([key,c])=>gradient(key,[c,c+'/.65',c+'/.29',c+'/.085',c+'/0'],true)).join('')
  const content = scenes[id]?.() ?? led('pearl','#ffffff')
  // A separate set of paint servers keeps each light independent in the DOM.
  return `<svg aria-hidden="true" viewBox="0 0 180 238" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <defs>${defs}<filter id="soft" x="-100%" y="-100%" width="300%" height="300%" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="6"/></filter></defs>
    ${content}</svg>`.replaceAll('id="','id="'+id+'-').replaceAll('url(#','url(#'+id+'-')
}
