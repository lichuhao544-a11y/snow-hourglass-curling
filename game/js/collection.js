/* Local trophy cabinet. An eight-end tour visits each venue. Match wins
   permanently open starting venues in order, independently of tournament seeding. */
(function(root){
  const key='snow-hourglass.cabinet.v1';
  const levels=root.SNOW_CONFIG.LEVELS;
  let unlocked=1;
  try {
    unlocked=Math.max(1,Math.min(levels.length,parseInt(localStorage.getItem(key),10)||1));
  } catch {}
  function award(){
    if(unlocked>=levels.length)return '';
    unlocked++;
    try{localStorage.setItem(key,String(unlocked));}catch{}
    return levels[unlocked-1].shortName;
  }
  function miniature(lv,open){
    const i=lv.index,id='globe'+i;
    const sky='#'+lv.palette.skyBottom.toString(16).padStart(6,'0');
    const gold='#'+lv.palette.warmLightColor.toString(16).padStart(6,'0');
    const silhouette=[
      '<path d="M32 55V40L47 26 61 40V55Z"/><path d="M28 41L47 23 65 41L60 41 47 30 33 42" fill="#eee"/><path fill="#ffbf56" d="M38 42h7v8h-7zM51 42h6v8h-6z"/>',
      '<path d="M23 44L71 44 63 54H31ZM45 20v23H28Z"/><path fill="#ebd8b3" d="M48 19v21h16Z"/>',
      '<circle cx="48" cy="35" r="19" fill="none" stroke="#edbd65" stroke-width="3"/><path stroke="#fff2c0" d="M29 35h38M48 16v38M35 22l26 26M35 48l26-26"/>',
      '<path d="M39 55L44 23h10l5 32Z"/><path d="M42 32h14v7H42M43 20h12v7H43" fill="#ffc053"/><path d="M40 20l9-8 9 8Z"/>',
      '<path d="M23 48V32h13v7h15V26h15v23ZM40 39v-9h5v9"/><circle cx="32" cy="49" r="6"/><circle cx="57" cy="49" r="6"/><path d="M55 30h7v7h-7Z" fill="#ffd685"/>',
      '<path fill="#5eafaa" d="M24 15q25 31 50 0Q55 55 24 15"/><path fill="#e6a254" d="M28 53L46 30 63 53Z"/><path d="M40 53l6-13 6 13Z"/>',
      '<path d="M39 55V26l10-14 10 14v29Z"/><circle cx="49" cy="34" r="7" fill="#edcb80"/><path d="M49 29v5l4 2" stroke="#312018" fill="none"/>',
      '<path fill="#b3e2f7" d="M26 55V29l11 9 10-24 11 24 10-9v26Z"/><path d="M43 55V44l4-5 4 5v11Z"/>'
    ][i];
    return `<svg aria-hidden="true" viewBox="0 0 96 148"><defs>
      <radialGradient id="${id}"><stop stop-color="${gold}" stop-opacity=".39"/><stop offset="1" stop-color="${sky}"/></radialGradient>
      <linearGradient id="w${id}"><stop stop-color="#764020"/><stop offset=".53" stop-color="#f0c788"/><stop offset="1" stop-color="#71411d"/></linearGradient></defs>
      <path d="M15 9H81V139H15Z" stroke="url(#w${id})" stroke-width="4" fill="none"/>
      <path d="M29 10C-4 63 45 60 45 74S0 91 29 138H67C96 91 51 88 51 74S100 63 67 10Z" stroke="#ebd3af" stroke-width="1.3" fill="url(#${id})"/>
      <g fill="#39251d">${silhouette}</g><path fill="#dde7e9" d="M23 53Q48 48 74 53L55 64H41ZM25 123Q38 122 48 108Q64 124 72 124L66 137H30Z"/>
      <path d="M11 9H85M11 138H85" stroke="url(#w${id})" stroke-width="8" stroke-linecap="round"/>
      <path d="M30 18Q23 28 25 40M64 94Q72 105 69 114" fill="none" stroke="white" opacity=".66" stroke-width="2"/>
      <path d="M48 66V110" stroke="#fff" stroke-dasharray="2 3" stroke-width="2">${open?'<animate attributeName="stroke-dashoffset" from="10" to="0" dur="1s" repeatCount="indefinite"/>':''}</path>
      ${open?'':'<rect x="20" y="14" width="56" height="120" rx="24" fill="#adc1ce" opacity=".21"/><path d="M43 78v-7a5 5 0 0 1 10 0v7" stroke="#f6e4bc" stroke-width="3" fill="none"/><rect x="39" y="75" width="18" height="13" rx="2" fill="#f6e4bc"/>'}</svg>`;
  }
  function refresh(){
    const select=document.getElementById('select-level');
    const cabinet=document.getElementById('cabinet');
    if(Number(select.value)>=unlocked)select.value='0';
    cabinet.replaceChildren();
    levels.forEach((lv,i)=>{
      const open=i<unlocked;
      select.options[i].disabled=!open;
      const button=document.createElement('button');
      button.type='button';button.disabled=!open;button.title=lv.mechanic;
      button.innerHTML=miniature(lv,open)+'<span>'+lv.shortName+'</span><small>'+(open?'OPEN':'LOCKED')+'</small>';
      button.onclick=()=>{select.value=String(i);sync();};
      cabinet.append(button);
    });
    function sync(){
      Array.from(cabinet.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(select.value))));
      document.getElementById('cabinet-note').textContent='Open '+unlocked+'/8 · '+(unlocked<8?'Win a match to unlock the next starting venue.':'All venues unlocked.')+' '+levels[Number(select.value)].mechanic;
    }
    select.onchange=sync; sync();
  }
  root.WinterCollection={refresh,award,canStart:index=>Number.isInteger(index)&&index>=0&&index<unlocked};
})(window);
