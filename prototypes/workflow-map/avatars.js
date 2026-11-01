// Original inline SVG portraits; no external image service or personal photo upload.
export const avatarChoices = [
  {name:'Moss',bg:'#a8c7ad',skin:'#e6af85',hair:'#302721',style:0,shirt:'#394d3e'},
  {name:'Orbit',bg:'#d9bf9e',skin:'#b77958',hair:'#292623',style:1,shirt:'#5d5144'},
  {name:'Ember',bg:'#d4ad99',skin:'#f0c2a3',hair:'#724331',style:2,shirt:'#725240'},
  {name:'Tide',bg:'#9cbfc8',skin:'#a06d4e',hair:'#232c36',style:3,shirt:'#345265'},
  {name:'Sol',bg:'#d3c58e',skin:'#d49c75',hair:'#393026',style:4,shirt:'#706336'},
  {name:'Bloom',bg:'#d3b4a4',skin:'#f3c5ad',hair:'#4b342b',style:5,shirt:'#74594d'},
  {name:'Cloud',bg:'#b3c0bd',skin:'#c78b65',hair:'#373430',style:6,shirt:'#4d605b'},
  {name:'Fern',bg:'#b4c3a2',skin:'#744f3d',hair:'#242522',style:7,shirt:'#46563f'},
];
export function avatarSvg(index=0){const a=avatarChoices[Math.abs(Number(index)||0)%avatarChoices.length];const styles=[
'<path d="M16 29C13 10 47 8 48 29L40 22 28 25 22 21Z"/>',
'<path d="M15 32C5 20 18 10 25 13c5-9 21-3 19 2 11 1 11 14 4 18l-7-12-18 2Z"/>',
'<path d="M15 39V22C15 4 49 6 49 24v17l-8-6 1-14-15 4-5-2v16Z"/>',
'<path d="M15 29C10 13 26 10 34 12c16-2 18 12 15 20l-7-10-21 2Z"/>',
'<path d="M15 29c-4-14 7-22 17-18 13-9 23 7 16 19l-8-9-9 3-10-3Z"/>',
'<path d="M13 44V26C10 8 35 4 44 14c10 6 7 19 7 30l-11-6 3-14-16-6-5 10 2 10Z"/>',
'<path d="M15 30V21c2-14 30-13 34 1v11l-9-11-9-4-10 8Z"/>',
'<path d="M14 31c-8-8-4-21 7-19 0-7 13-7 17-3 11-3 18 10 11 17l-7-5-20 2Z"/>'
];return `<svg viewBox="0 0 64 64" aria-hidden="true" class="portrait"><rect width="64" height="64" rx="32" fill="${a.bg}"/><path d="M8 64c0-18 12-22 24-22s24 4 24 22" fill="${a.shirt}"/><path d="M26 40h12v10c-4 5-9 5-12 0" fill="${a.skin}"/><g fill="${a.hair}">${styles[a.style]}</g><ellipse cx="32" cy="31" rx="14" ry="17" fill="${a.skin}"/><g fill="${a.hair}">${a.style===2?'<path d="m17 26 1-9 13-3 13 4 3 10-10-8-20 6"/>':'<path d="m18 26-1-7 14-5 15 7-1 5-13-6-14 6"/>'}</g><path d="M25 31v2m14-2v2" stroke="#382b2a" stroke-width="2.4" stroke-linecap="round"/><path d="M29 40q3 2 6 0" fill="none" stroke="#744c42" stroke-width="1.5" stroke-linecap="round"/>${a.style===3||a.style===6?'<g fill="none" stroke="#35303e" stroke-width="1.2"><rect x="20" y="28" width="10" height="8" rx="3"/><rect x="34" y="28" width="10" height="8" rx="3"/><path d="M30 31h4"/></g>':''}</svg>`}
