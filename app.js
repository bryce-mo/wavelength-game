/* Wavelength, VERSION='1.0.0' */
const VERSION='1.0.0',KEY='wavelength-game',$=id=>document.getElementById(id),main=$('main'),dlg=$('dlg');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rnd=n=>Math.floor(Math.random()*n),still=matchMedia('(prefers-reduced-motion:reduce)');
const PLUM='#24123f',W='#ffffff';
/* player colours: [background, text on it] */
const COL=[['#ff6b4a',PLUM],['#3d4fe0',W],['#ffbe2e',PLUM],['#0f7f6b',W],['#ff8fc0',PLUM],['#7a3fd6',W],['#8ed14f',PLUM],['#5cc0f5',PLUM]];
/* colours for the two ends of a theme, as indexes into COL */
const PAIR=[[7,0],[2,5],[3,4],[6,1],[4,2],[1,0],[2,3],[5,7]];
const MODES={open:{name:'Just play',about:'No points. Take turns and see how close you get'},coop:{name:'All together',about:'One team, one score. How in tune are you?'},teams:{name:'Two teams',about:'Classic scoring. Steal points, first to 10 wins'}};

let S={page:'home',mode:'open',names:[],teams:{},people:[],rounds:7,to:10,tn:['Coral team','Blue team'],on:Object.fromEntries(Object.entries(DECKS).map(([k,d])=>[k,!!d.on])),mine:[],mineOn:true,seen:[],best:{},sound:true,g:null};
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const G=()=>S.g,live=()=>S.g&&!S.g.done;

/* ---------- sound: tiny synthesised blips, silent when the phone is on silent ---------- */
let ac=null;
function tone(f,t=0,len=.12,vol=.12,type='sine'){if(!S.sound)return;try{ac??=new(window.AudioContext||webkitAudioContext)();if(ac.state!=='running')ac.resume();const o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime+t;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,n);g.gain.linearRampToValueAtTime(vol,n+.005);g.gain.exponentialRampToValueAtTime(.0001,n+len);o.connect(g).connect(ac.destination);o.start(n);o.stop(n+len+.02)}catch(e){}}
const tick=()=>tone(1500,0,.025,.05,'triangle');
const chime=p=>({4:[523,659,784,1047,1319],3:[523,659,784],2:[523,587],0:[220,196]}[p]).forEach((f,i)=>tone(f,i*.1,.35,.13,p?'triangle':'sine'));

/* ---------- drawing ---------- */
const pt=(v,r)=>{const a=v*Math.PI/180;return `${(200-r*Math.cos(a)).toFixed(2)} ${(200-r*Math.sin(a)).toFixed(2)}`};
const wedge=(a,b,r)=>{a=Math.max(0,a);b=Math.min(180,b);return b<=a?'':`M200 200L${pt(a,r)}A${r} ${r} 0 0 1 ${pt(b,r)}Z`};
const R=190,N=30;
const fan=(p,r=R)=>Array.from({length:N},(_,i)=>`<path d="${wedge(i*180/N-(i?.3:0),(i+1)*180/N,r)}" style="fill:color-mix(in oklch,${COL[p[0]][0]},${COL[p[1]][0]} ${(i/(N-1)*100).toFixed(1)}%)"/>`).join('');
function bands(t,nums){
  return [[-20,-12,2],[12,20,2],[-12,-4,3],[4,12,3],[-4,4,4]].map(([a,b,n])=>{const d=wedge(t+a,t+b,R),m=t+(a+b)/2;
    return d?`<g class="band"><path d="${d}" fill="${n===4?PLUM:n===3?'#fff':'#e4dcfa'}" stroke="${PLUM}" stroke-width="2.5" stroke-linejoin="round"/>${nums&&m>3&&m<177?`<text x="0" y="0" font-size="15" fill="${n===4?'#fff':PLUM}" transform="translate(${pt(m,168)}) rotate(${m-90})">${n}</text>`:''}</g>`:''}).join('');
}
const needle=v=>`<g id="needle" transform="rotate(${v-90} 200 200)"><path d="M196 200 199 12h2L204 200Z" fill="${PLUM}" stroke="#fff" stroke-width="5" paint-order="stroke" stroke-linejoin="round"/><circle cx="200" cy="112" r="17" fill="#fff" stroke="${PLUM}" stroke-width="6"/></g>`;
function dial(g,{target=false,shut=false,hand=true,drag=false}={}){
  const lab=drag?`role="slider" tabindex="0" aria-label="Dial, from ${esc(g.card[0])} to ${esc(g.card[1])}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(g.needle/1.8)}"`:`role="img" aria-label="${target?`Target is ${Math.round(g.target/1.8)} out of 100 from ${esc(g.card[0])} to ${esc(g.card[1])}`:'Dial'}"`;
  return `<svg class="dial ${shut?'shut':''} ${drag?'live':''}" id="dial" viewBox="6 6 388 220" ${lab}><path d="${wedge(0,180,R)}" fill="#fff"/><g class="fan" ${target&&!shut?'opacity=".45"':''}>${fan(g.pair)}</g>${target?bands(g.target,g.mode!=='open'):''}${hand?needle(g.needle):''}<circle cx="200" cy="200" r="24" fill="${PLUM}" stroke="#fff" stroke-width="3"/></svg>`;
}
const ARR=l=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${l?'M20 12H4M10 6l-6 6 6 6':'M4 12h16M14 6l6 6-6 6'}"/></svg>`;
const ends=g=>`<div class="ends">${[0,1].map(i=>{const[c,o]=COL[g.pair[i]];return `<div style="background:${c};color:${o}">${i?'':ARR(1)}<span>${esc(g.card[i])}</span>${i?ARR(0):''}</div>`}).join('')}</div>`;
/* two waves: the closer the guess, the more they line up */
const wavePath=(w,h,ph,k=3)=>{let d='';for(let x=-4;x<=w+4;x+=4)d+=(d?'L':'M')+x+' '+(h/2+Math.sin(x/w*k*2*Math.PI+ph)*(h/2-7)).toFixed(1);return d};
const waves=(id,w,h,a,b,ph,k)=>`<svg class="wv" id="${id}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke-width="9"><path d="${wavePath(w,h,0,k)}" stroke="${a}"/><path class="w2" d="${wavePath(w,h,ph,k)}" stroke="${b}"/></g></svg>`;
const mini=(p,v)=>`<svg viewBox="6 6 388 194" aria-hidden="true">${fan(p)}<g transform="rotate(${v-90} 200 200)"><path d="M194 200 199 12h2L206 200Z" fill="${PLUM}" stroke="#fff" stroke-width="7" paint-order="stroke" stroke-linejoin="round"/></g><circle cx="200" cy="200" r="34" fill="${PLUM}" stroke="#fff" stroke-width="4"/></svg>`;
const ICON={back:'M15 5l-7 7 7 7',home:'M4 11l8-7 8 7v9h-5v-6H9v6H4Z',x:'M6 6l12 12M18 6 6 18'},ic=k=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;

/* ---------- pages ---------- */
function homeView(){
  const M=(k,c,p,v)=>`<button class="mode ${COL[c][1]===W?'wh':''}" style="background:${COL[c][0]}" data-a="mode" data-v="${k}"><span><span class="d">${MODES[k].name}</span><small>${MODES[k].about}</small></span>${mini(p,v)}</button>`;
  const n=pool().length;
  return `<div class="in"><div class="top"><h1>Wavelength</h1>${syncBtn()}</div>
  <div class="hero">${waves('hero',400,110,COL[0][0],COL[1][0],1.9,2)}</div>
  ${live()?`<div class="resume"><button class="go" data-a="resume">Carry on: ${MODES[G().mode].name.toLowerCase()}, round ${G().log.length+(G().phase==='reveal'?0:1)}</button></div>`:''}
  ${M('open',2,[4,7],62)}${M('coop',7,[2,0],96)}${M('teams',1,[0,2],128)}
  <div class="links"><button data-a="page" data-v="themes">Themes <span>${n} in play</span></button><button data-a="page" data-v="rules">How to play</button><button data-a="sound" role="switch" aria-checked="${S.sound}">Sound <i class="sw"></i></button></div>
  <p class="soft" style="margin-top:16px"><small>Version ${VERSION}. A home-made version for friends, not connected with the board game's publisher.</small></p></div>`;
}
const head=(t,to='home')=>`<div class="bar"><button class="round" data-a="page" data-v="${to}" aria-label="Back">${ic('back')}</button></div><h1>${t}</h1>`;
const teamOf=n=>S.teams[n]??0;
function setupErr(){
  if(!pool().length)return 'Turn on at least one theme pack first';
  if(S.mode!=='teams')return S.names.length===1?'Add one more player, or remove the name to play without names':'';
  return [0,1].some(t=>S.names.filter(n=>teamOf(n)===t).length<2)?'Each team needs at least two players':'';
}
function setupView(){
  const t=S.mode==='teams',err=setupErr(),spare=S.people.filter(n=>!S.names.some(m=>m.toLowerCase()===n.toLowerCase())).slice(0,8);
  return `<div class="in page">${head(MODES[S.mode].name)}<p class="lead soft">${t?'Clue givers take turns within each team. Tap a team to swap someone over.':'The phone goes around in this order. Names are optional.'}</p>
  <h2>Players</h2>
  ${S.names.map((n,i)=>{const c=t?teamOf(n):i%8;return `<div class="who"><i style="background:${COL[c][0]}"></i><b class="grow" style="overflow-wrap:anywhere">${esc(n)}</b>${t?`<button data-a="swapteam" data-v="${i}" style="background:${COL[c][0]};color:${COL[c][1]};border-color:transparent;max-width:46%">${esc(S.tn[c])}</button>`:''}<button class="x txt" data-a="drop" data-v="${i}" aria-label="Remove ${esc(n)}">${ic('x')}</button></div>`}).join('')}
  <div class="add"><input id="nm" maxlength="18" placeholder="Add a name" aria-label="Add a name" autocomplete="off" autocapitalize="words" enterkeyhint="done"><button data-a="add">Add</button></div>
  ${spare.length?`<div class="chips">${spare.map(n=>`<button data-a="again" data-v="${esc(n)}" aria-label="Add ${esc(n)}">+ ${esc(n)}</button>`).join('')}</div>`:''}
  ${S.names.length>2?`<div class="chips"><button data-a="shuffle">${t?'Shuffle the teams':'Shuffle the order'}</button></div>`:''}
  ${t?`<h2>Team names</h2><div class="two">${[0,1].map(i=>`<input class="tn" data-i="${i}" maxlength="16" value="${esc(S.tn[i])}" aria-label="Team ${i+1} name" autocomplete="off">`).join('')}</div><h2>First to</h2>${seg('to',[5,10,15],S.to,'points')}`:''}
  ${S.mode==='coop'?`<h2>Rounds</h2>${seg('rounds',[5,7,10,14],S.rounds,'rounds')}`:''}
  <h2>Themes</h2><button data-a="page" data-v="themes" style="width:100%;text-align:left">${pool().length} themes in play. Change</button>
  <div class="foot">${err||live()?`<p><small>${err||'Starting replaces the game you have going'}</small></p>`:''}<button class="go" data-a="start" ${err?'disabled':''}>Start</button></div></div>`;
}
const seg=(k,a,v,u)=>`<div class="seg">${a.map(n=>`<button data-a="num" data-k="${k}" data-v="${n}" aria-pressed="${n===v}" aria-label="${n} ${u}">${n}</button>`).join('')}</div>`;
let from='home';
function themesView(){
  const T=(k,on,name,about,n)=>`<button class="opt" role="switch" aria-checked="${on}" data-a="deck" data-v="${k}"><span><b>${name}</b><small>${about}. ${n} themes</small></span><i class="sw"></i></button>`;
  return `<div class="in page">${head('Themes',from)}<p class="lead soft">Themes you've already had stay out until the rest are used up.</p><div style="margin-top:14px">
  ${Object.entries(DECKS).map(([k,d])=>T(k,S.on[k],d.name,d.about,d.cards.length)).join('')}${S.mine.length?T('mine',S.mineOn,'Your own','Added on this phone',S.mine.length):''}</div>
  <h2>Add your own</h2><div class="two"><input id="ml" maxlength="32" placeholder="Left end" aria-label="Left end" autocomplete="off"><input id="mr" maxlength="32" placeholder="Right end" aria-label="Right end" autocomplete="off"></div><button data-a="addmine" style="width:100%;margin-top:8px">Add theme</button>
  ${S.mine.map((c,i)=>`<div class="who" style="margin:8px 0 0"><span class="grow" style="overflow-wrap:anywhere">${esc(c[0])} to ${esc(c[1])}</span><button class="x txt" data-a="dropmine" data-v="${i}" aria-label="Remove ${esc(c[0])} to ${esc(c[1])}">${ic('x')}</button></div>`).join('')}</div>`;
}
function rulesView(){
  return `<div class="in page rules">${head('How to play')}<p class="lead">One person knows where the target is. Everyone else has to read their mind.</p>
  <h2>Each round</h2><ol><li>Pass the phone to the person named on screen. They hold the button to see the theme and the secret target.</li><li>They think of one clue that sits exactly where the target is. If the theme is Cold to Hot and the target is a bit right of the middle, “a cup of tea you forgot about” might do it.</li><li>They hide the target, then show everyone the dial and give the clue.</li><li>Everyone else talks it over and drags the dial. The clue giver keeps a straight face.</li><li>Lock it in and see how close you got.</li></ol>
  <h2>Good clues</h2><ul><li>One idea only. No “hot, but not that hot”.</li><li>No numbers or percentages, and don't use the words in the theme.</li><li>Stuck? Swap the theme before you show the others.</li></ul>
  <h2>Points</h2><p>In Just play there are none. In the other two, the dial scores 4 in the centre of the target, then 3, then 2 at the edges. Miss it and you get nothing.</p>
  <h2>All together</h2><p>Add up everyone's points over a set number of rounds and try to beat your best.</p>
  <h2>Two teams</h2><ul><li>The clue giver's own team moves the dial.</li><li>The other team then guesses whether the target is left or right of it. Right answer: 1 point, unless the first team scored 4.</li><li>The team that goes second starts with 1 point.</li><li>Score 4 and still behind? Your team goes again.</li><li>First to the target score wins.</li></ul></div>`;
}

/* ---------- the game ---------- */
const pool=()=>[...Object.entries(DECKS).flatMap(([k,d])=>S.on[k]?d.cards:[]),...(S.mineOn?S.mine:[])];
function draw(){
  const all=pool().length?pool():DECKS.everyday.cards,id=c=>c.join('|');let left=all.filter(c=>!S.seen.includes(id(c)));
  if(!left.length){const ids=new Set(all.map(id)),now=G()?.card&&id(G().card);S.seen=S.seen.filter(x=>!ids.has(x));left=all.filter(c=>id(c)!==now);if(!left.length)left=all}
  const c=left[rnd(left.length)];S.seen.push(id(c));return c;
}
const squad=(g,t=g.team)=>g.mode==='teams'?g.players.filter(p=>p.t===t):g.players;
const giver=g=>{const a=squad(g),i=g.at[g.mode==='teams'?g.team:0];return a.length?a[i%a.length]:null};
const passCol=g=>COL[g.mode==='teams'?g.team:giver(g)?giver(g).c:g.log.length%8];
function deal(g){g.phase='pass';g.shown=false;g.clue='';g.side=null;g.needle=90;g.target=8+Math.random()*164;g.card=draw();const last=g.pair;do g.pair=PAIR[rnd(PAIR.length)];while(last&&g.pair[0]===last[0]&&g.pair[1]===last[1])}
function start(){
  const m=S.mode;S.g=null;
  S.g={mode:m,players:S.names.map((n,i)=>({n,c:i%8,t:teamOf(n)})),at:[0,0],team:0,score:m==='teams'?[0,1]:[0],to:S.to,rounds:S.rounds,tn:S.tn.map((n,i)=>n.trim()||['Coral team','Blue team'][i]),log:[],done:false};
  deal(S.g);S.page='game';wake();
}
const pts=g=>{const d=Math.abs(g.needle-g.target);return d<=4?4:d<=12?3:d<=20?2:0};
function score(){
  const g=G(),p=pts(g),was=g.mode==='teams'?g.team:0;let steal=0;
  if(g.mode==='teams'&&p<4&&g.side===(g.target<g.needle?'left':'right'))steal=1;
  g.score[was]+=p;if(steal)g.score[1-was]+=1;
  g.log.push({by:giver(g)?.n||'',t:g.team,card:g.card,pair:g.pair,clue:g.clue.trim(),needle:g.needle,target:g.target,p,steal});
  g.phase='reveal';g.again=g.mode==='teams'&&p===4&&g.score[was]<g.score[1-was];
  g.last=g.mode==='coop'?g.log.length>=g.rounds:g.mode==='teams'&&Math.max(...g.score)>=g.to&&g.score[0]!==g.score[1];
}
function advance(){const g=G();g.at[g.mode==='teams'?g.team:0]++;if(g.mode==='teams'&&!g.again)g.team=1-g.team;deal(g)}
/* who's up next, without changing anything */
const nextUp=g=>{const x={...g,at:[...g.at]};x.at[g.mode==='teams'?g.team:0]++;if(g.mode==='teams'&&!g.again)x.team=1-g.team;return giver(x)?.n};
function finish(){
  const g=G();g.done=true;S.page='end';
  if(g.mode==='coop'&&g.last){const b=S.best[g.rounds];g.record=b!=null&&g.score[0]>b;S.best[g.rounds]=Math.max(b??0,g.score[0])}
}
const status=g=>g.mode==='coop'?`<span>Round ${g.log.length+(g.phase==='reveal'?0:1)} of ${g.rounds}</span><span>${g.score[0]} point${g.score[0]===1?'':'s'}</span>`:`<span>Round ${g.log.length+(g.phase==='reveal'?0:1)}</span><span></span>`;
const bar=g=>`<div class="bar"><button class="round" data-a="page" data-v="home" aria-label="Home. The game is saved">${ic('home')}</button>${status(g)}</div>`;
const board=(g,on)=>g.mode!=='teams'?'':`<div class="score">${[0,1].map(t=>`<div class="${on!=null&&on!==t?'idle':''}" style="background:${COL[t][0]};color:${COL[t][1]}"><span>${esc(g.tn[t])}</span><span class="d">${g.score[t]}</span></div>`).join('')}</div>`;
function passView(g){
  const p=giver(g),[c,o]=passCol(g),n=p?p.n:'the next clue giver',longest=Math.max(...n.split(/\s+/).map(w=>w.length));
  return `<div class="pass full" style="--c:${c};--on:${o};--fs:clamp(26px,${Math.min(17,98/longest).toFixed(1)}vw,92px)"><div class="in full grow" style="width:100%">${bar(g)}${board(g,g.team)}
  <div class="mid"><p class="say">${g.shown?'One more peek. Pass the phone to':g.mode==='teams'?`${esc(g.tn[g.team])}, you're up. Pass the phone to`:'Pass the phone to'}</p><p class="d name">${esc(n)}</p><p>Everyone else, no peeking.</p></div>
  <button class="hold" id="hold"><svg viewBox="0 0 202 202" aria-hidden="true"><circle cx="101" cy="101" r="96" pathLength="100"/></svg>${p?`I'm ${esc(p.n)}.<br>`:''}Hold to open</button>
  <div style="height:22px"></div>${p&&!g.shown?`<button class="txt" data-a="who">Someone else's turn</button>`:''}</div></div>`;
}
function peekView(g){
  return `<div class="in full rnd">${bar(g)}<div class="mid face">${dial(g,{target:true,hand:false})}${ends(g)}</div>
  <div><p class="say1">Your eyes only${giver(g)?', '+esc(giver(g).n):''}</p><p class="soft">Think of a clue that sits right on the target.</p>
  <label class="lbl" for="clue">Your clue, if you'd like it on screen</label><input id="clue" maxlength="60" value="${esc(g.clue)}" placeholder="Or just say it out loud" autocomplete="off" enterkeyhint="done"></div>
  <div class="acts"><button class="go" data-a="hide">Hide target and show everyone</button>${g.shown?'':'<button class="txt" data-a="swap">Swap the theme</button>'}</div></div>`;
}
const guessers=g=>g.mode==='teams'?esc(g.tn[g.team]):giver(g)?`Everyone but ${esc(giver(g).n)}`:'Everyone else';
function guessView(g){
  return `<div class="in full rnd">${bar(g)}${board(g,g.team)}
  <div><p class="say1">${g.clue.trim()?`“${esc(g.clue.trim())}”`:`${giver(g)?esc(giver(g).n):'Clue giver'}, what's your clue?`}</p><p class="soft">${guessers(g)}: drag the dial to where the clue fits.</p></div>
  <div class="mid face">${dial(g,{drag:true})}${ends(g)}</div>
  <div class="acts"><button class="go" data-a="lock">Lock it in</button><button class="txt" data-a="repeek">${giver(g)?esc(giver(g).n)+' needs':'Clue giver needs'} another peek</button></div></div>`;
}
function sideView(g){
  return `<div class="in full rnd">${bar(g)}${board(g,1-g.team)}
  <div><p class="say1">${esc(g.tn[1-g.team])}, is the target left or right of the dial?</p><p class="soft">${g.clue.trim()?`The clue was “${esc(g.clue.trim())}”. `:''}Get it right for 1 point.</p></div>
  <div class="mid face">${dial(g)}${ends(g)}</div>
  <div class="acts"><div class="two"><button class="big" data-a="side" data-v="left">${ARR(1)}Left</button><button class="big" data-a="side" data-v="right">Right${ARR(0)}</button></div><button class="txt" data-a="unlock">Go back and move the dial</button></div></div>`;
}
const VERDICT={4:['Same wavelength!','You read that perfectly.'],3:['So close','A whisker off the middle.'],2:['In the area','You caught the edge of it.']};
const verdict=(p,d)=>VERDICT[p]||(d<45?['Bit of static','You were in the right neighbourhood.']:d<90?['Crossed wires','Someone has some explaining to do.']:['Different planets','Wow. Talk that one through.']);
function revealView(g,wait){
  const r=g.log.at(-1),d=Math.abs(r.needle-r.target),[a,b]=verdict(r.p,d),who=nextUp(g);
  let how=b;
  if(g.mode==='coop')how=r.p?`${r.p} points for the team.`:'No points this time.';
  if(g.mode==='teams')how=`${esc(g.tn[r.t])} ${r.p?`get ${r.p}`:'get nothing'}. ${r.p===4?'':r.steal?`${esc(g.tn[1-r.t])} called ${g.side} and steal 1.`:`${esc(g.tn[1-r.t])} called ${g.side} and miss out.`}${g.again&&!g.last?' Still behind, so they go again.':''}`;
  const w=wait?'wait':'',c=passCol(g)[0],c2=COL[(COL.findIndex(x=>x[0]===c)+(g.mode==='teams'?1:3))%8][0];
  return `<div class="in full rnd">${bar(g)}${g.mode==='teams'?`<div class="late ${w}">${board(g)}</div>`:''}
  <div class="res late ${w}" role="status"><p class="d">${a}</p><p style="margin-top:4px">${how}</p></div>
  <div class="mid face">${dial(g,{target:true,shut:wait})}${ends(g)}<div style="margin-top:12px">${waves('rw',360,56,c,c2,wait?Math.PI:near(d),3)}</div></div>
  <div class="acts late ${w}">${g.last?`<button class="go" data-a="finish">See how it ended</button>`:`<button class="go" data-a="next">${who?`Next up: ${esc(who)}`:'Next round'}</button><button class="txt" data-a="finish">Finish here</button>`}</div></div>`;
}
const near=d=>d<=4?0:Math.min(1,d/90)*Math.PI;
function endView(g){
  const L=g.log,dist=r=>Math.abs(r.needle-r.target);let title='That was fun',sub=`${L.length} round${L.length===1?'':'s'} played.`;
  if(g.mode==='coop'){const f=L.length?g.score[0]/(L.length*4):0;title=f>=.85?'Practically telepathic':f>=.65?'Nicely in tune':f>=.45?'Getting a signal':f>=.25?'Patchy reception':'Total static';sub=`${g.score[0]} out of ${L.length*4} points.${g.record?' That beats your best!':g.last&&S.best[g.rounds]>g.score[0]?` Your best over ${g.rounds} rounds is ${S.best[g.rounds]}.`:''}`}
  if(g.mode==='teams'){const[a,b]=g.score,w=a>b?0:1;title=a===b?"It's a draw":`${esc(g.tn[w])} win${g.last?'':' it'}!`;sub=''}
  const by={};for(const r of L)if(r.by)(by[r.by]??=[]).push(dist(r));
  const rank=Object.entries(by).map(([n,a])=>[n,a.reduce((x,y)=>x+y,0)/a.length]).sort((a,b)=>a[1]-b[1]),best=[...L].sort((a,b)=>dist(a)-dist(b));
  const line=r=>`${esc(r.card[0])} to ${esc(r.card[1])}${r.clue?`, “${esc(r.clue)}”`:''}`;
  const aw=[];if(rank.length>1&&L.length>2)aw.push(['Easiest mind to read',esc(rank[0][0])],['Most mysterious',esc(rank.at(-1)[0])]);if(best.length>2)aw.push(['Closest guess',line(best[0])],['Furthest off',line(best.at(-1))]);
  return `<div class="in page"><div class="bar"><button class="round" data-a="page" data-v="home" aria-label="Home">${ic('home')}</button></div><h1>${title}</h1>${sub?`<p class="lead">${sub}</p>`:''}${g.mode==='teams'?`<div style="margin-top:14px">${board(g)}</div>`:''}
  <div style="margin-top:14px">${aw.map(([a,b])=>`<div class="aw"><small class="soft">${a}</small><b>${b}</b></div>`).join('')}</div>
  ${L.length?`<h2>Every round</h2><ul class="log">${L.map(r=>`<li><svg viewBox="6 6 388 200" aria-hidden="true">${fan(r.pair)}${bands(r.target,false)}<g transform="rotate(${r.needle-90} 200 200)"><path d="M192 200 197 12h6L208 200Z" fill="${PLUM}" stroke="#fff" stroke-width="9" paint-order="stroke"/></g></svg><span><b>${esc(r.card[0])} to ${esc(r.card[1])}</b><small>${r.clue?`“${esc(r.clue)}”`:''}${r.clue&&r.by?' from ':''}${esc(r.by)}</small><small class="soft">${g.mode==='open'?verdict(r.p,dist(r))[0]:`${r.p} point${r.p===1?'':'s'}`}</small></span></li>`).join('')}</ul>`:''}
  <div class="foot"><button class="go" data-a="rematch">Play again</button></div></div>`;
}

const PHASE={pass:passView,peek:peekView,guess:guessView,side:sideView,reveal:revealView};
function render(top,wait){
  const g=G();if(S.page==='game'&&!live())S.page=g?'end':'home';if(S.page==='end'&&!g)S.page='home';
  const y=main.scrollTop;
  main.innerHTML=S.page==='game'?PHASE[g.phase](g,wait):({home:homeView,setup:setupView,themes:themesView,rules:rulesView,end:()=>endView(g)}[S.page]||homeView)();
  main.scrollTop=top?0:y;store();
  const c=S.page==='game'&&g.phase==='pass'?passCol(g)[0]:'';document.body.style.background=c;$('tc').content=c||(matchMedia('(prefers-color-scheme:dark)').matches?'#1e1338':'#ece8fb');
}
const go=(p)=>{S.page=p;render(true)};
let toastT=0;const toast=m=>{const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2600)};
const wakeUp=()=>{if(S.page==='game'&&live())wake()};
async function wake(){try{await navigator.wakeLock?.request('screen')}catch(e){}}

/* hiding: shrink the target away before the next screen appears, so nobody catches it */
let busy=false;const pause=ms=>new Promise(r=>setTimeout(r,still.matches?0:ms));
async function hide(){if(busy)return;busy=true;const g=G();g.clue=$('clue').value;document.activeElement?.blur();$('dial').classList.add('shut');tone(330,0,.1,.08);await pause(330);busy=false;if(G()!==g||g.phase!=='peek')return;g.phase='guess';g.shown=true;render(true)}
async function reveal(){
  if(busy)return;busy=true;score();const g=G(),r=g.log.at(-1),end=near(Math.abs(r.needle-r.target));render(true,true);
  if(!still.matches)for(let i=0;i<7;i++)tone(196+i*18,i*.12,.1,.06,'triangle');
  await pause(900);const dl=$('dial');if(dl)dl.classList.remove('shut'),dl.querySelector('.fan').setAttribute('opacity','.45');chime(r.p);
  const w=document.querySelector('#rw .w2'),t0=performance.now();
  const slide=t=>{const k=still.matches?1:Math.min(1,Math.max(0,(t-t0)/900)),e=1-(1-k)**3;w?.setAttribute('d',wavePath(360,56,Math.PI+(end-Math.PI)*e,3));if(k<1&&w?.isConnected)requestAnimationFrame(slide)};requestAnimationFrame(slide);
  await pause(500);busy=false;for(const e of document.querySelectorAll('.late'))e.classList.remove('wait');
}
/* home waves drift in and out of tune */
let heroT=0;setInterval(()=>{if(S.page!=='home'||still.matches||document.hidden)return;heroT+=.02;document.querySelector('#hero .w2')?.setAttribute('d',wavePath(400,110,1.9*Math.cos(heroT),2))},50);

/* ---------- players ---------- */
const remember=n=>{S.people=[n,...S.people.filter(p=>p.toLowerCase()!==n.toLowerCase())].slice(0,24)};
function addName(n){n=n.trim().replace(/\s+/g,' ');if(!n)return false;if(S.names.some(m=>m.toLowerCase()===n.toLowerCase())){toast(`${n} is already in`);return false}
  if(S.names.length>=20){toast('20 players is the limit');return false}
  const c=[0,1].map(t=>S.names.filter(m=>teamOf(m)===t).length);S.teams[n]=c[1]<c[0]?1:0;S.names.push(n);remember(n);return true}
function whoBox(){
  const g=G(),a=squad(g),now=giver(g),min=g.mode==='teams'?2:1;
  dlg.innerHTML=`<h2>Whose turn is it?</h2>${a.map((p,i)=>`<div class="who"><button class="grow" data-a="pick" data-v="${i}" aria-pressed="${p===now}" style="text-align:left;overflow-wrap:anywhere">${esc(p.n)}</button>${a.length>min?`<button class="x txt" data-a="gone" data-v="${i}" aria-label="${esc(p.n)} has left the game">${ic('x')}</button>`:''}</div>`).join('')}
  <div class="add"><input id="late" maxlength="18" placeholder="Someone's joined" aria-label="Add a player" autocomplete="off" autocapitalize="words" enterkeyhint="done"><button data-a="join">Add</button></div><button class="txt" data-a="shut" style="width:100%;margin-top:8px">Close</button>`;
  if(!dlg.open)dlg.showModal();
}

/* ---------- taps ---------- */
const ACT={
  page(v){if(v==='themes')from=S.page==='setup'?'setup':'home';go(v)},
  mode(v){S.mode=v;go('setup')},resume(){go('game');wake()},sound(){S.sound=!S.sound;render();tone(660)},sync:()=>tapSync(),
  add(){if(addName($('nm').value))render();else $('nm').value='';$('nm').focus()},again(v){addName(v);render()},drop(v){S.names.splice(v,1);render()},
  swapteam(v){const n=S.names[v];S.teams[n]=1-teamOf(n);render()},
  shuffle(){const a=S.names;for(let i=a.length;i>1;){const j=rnd(i--);[a[i],a[j]]=[a[j],a[i]]}if(S.mode==='teams'){const o=rnd(2);a.forEach((n,i)=>S.teams[n]=(i+o)%2)}render()},
  num(v,k){S[k]=+v;render()},
  deck(v){if(v==='mine')S.mineOn=!S.mineOn;else S.on[v]=!S.on[v];render()},
  addmine(){const l=$('ml').value.trim(),r=$('mr').value.trim();if(!l||!r)return toast('Fill in both ends');S.mine.unshift([l.replaceAll('|','/'),r.replaceAll('|','/')]);S.mineOn=true;render()},dropmine(v){S.mine.splice(v,1);render()},
  start(){const n=$('nm')?.value;if(n?.trim()&&!addName(n))return;if(setupErr())return render();start();render(true)},
  who:whoBox,shut:()=>dlg.close(),
  pick(v){const g=G();g.at[g.mode==='teams'?g.team:0]=+v;dlg.close();render(true)},
  gone(v){const g=G(),t=g.mode==='teams'?g.team:0,a=squad(g),i=g.at[t]%a.length;g.players=g.players.filter(p=>p!==a[v]);g.at[t]=+v<i?i-1:i;whoBox();render()},
  join(){const g=G(),n=$('late').value.trim();if(!n)return;if(g.players.some(p=>p.n.toLowerCase()===n.toLowerCase()))return toast(`${n} is already in`);const t=g.mode==='teams'?g.team:0,a=squad(g);g.at[t]%=a.length||1;g.players.push({n,c:g.players.length%8,t:g.team});remember(n);if(S.names.length<20&&!S.names.some(m=>m.toLowerCase()===n.toLowerCase())){S.names.push(n);S.teams[n]=g.team}whoBox();render()},
  hide,swap(){const g=G();g.clue=$('clue').value;g.card=draw();render()},
  repeek(){G().phase='pass';render(true)},
  lock(){const g=G();if(g.mode==='teams'){g.phase='side';tone(440);render(true)}else reveal()},unlock(){G().phase='guess';render(true)},
  side(v){if(busy)return;G().side=v;reveal()},
  next(){if(busy)return;advance();render(true)},finish(){if(busy)return;finish();render(true)},
  rematch(){const g=G();S.mode=g.mode;if(setupErr())return go('setup');start();render(true)}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)ACT[b.dataset.a]?.(b.dataset.v,b.dataset.k);else if(e.target===dlg)dlg.close();else if(e.target.closest('#hold')&&e.detail===0)open_()});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='clue'){G().clue=t.value;store()}if(t.matches('.tn')){S.tn[t.dataset.i]=t.value;store()}});
document.addEventListener('change',e=>{const t=e.target;if(t.matches('.tn')&&!t.value.trim()){t.value=S.tn[t.dataset.i]=['Coral team','Blue team'][t.dataset.i];store()}});
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing){const a={nm:'add',late:'join',mr:'addmine'}[e.target.id];if(a){e.preventDefault();ACT[a]()}else if(e.target.id==='ml')$('mr').focus();else if(e.target.matches('input'))e.target.blur()}
  if(e.target.id==='dial'&&G()?.phase==='guess'){const k={ArrowLeft:-2,ArrowDown:-2,ArrowRight:2,ArrowUp:2}[e.key];if(k){e.preventDefault();turn(G().needle+k);store()}}
});

/* hold to open, so a stray tap while passing the phone shows nothing */
let holdT=0;
const open_=()=>{const g=G();if(g?.phase!=='pass'||S.page!=='game')return;g.phase='peek';tone(523,0,.15,.1);render(true)};
const letGo=()=>{clearTimeout(holdT);$('hold')?.classList.remove('on')};
/* turning the dial */
let turning=false,lastTick=0;
function turn(v){const g=G();g.needle=Math.max(0,Math.min(180,v));$('needle').setAttribute('transform',`rotate(${g.needle-90} 200 200)`);$('dial').setAttribute('aria-valuenow',Math.round(g.needle/1.8));const s=Math.floor(g.needle/6);if(s!==lastTick){lastTick=s;tick()}}
function aim(e){const m=$('dial').getScreenCTM();if(!m)return;const x=(e.clientX-m.e)/m.a-200,y=200-(e.clientY-m.f)/m.d;if(Math.hypot(x,y)<26)return;const a=y<0?(x<0?0:180):180-Math.atan2(y,x)*180/Math.PI;turn(a)}
document.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button)return;
  if(e.target.closest('#hold')){$('hold').classList.add('on');holdT=setTimeout(open_,620);return}
  if(e.target.closest('#dial.live')){turning=true;aim(e)}
});
document.addEventListener('pointermove',e=>{if(turning&&e.isPrimary&&$('dial')?.classList.contains('live'))aim(e)});
for(const n of['pointerup','pointercancel'])document.addEventListener(n,()=>{letGo();if(turning){turning=false;store()}});
document.addEventListener('contextmenu',e=>{if(!e.target.matches('input'))e.preventDefault()});
/* if the phone locks or the app is switched while the target is showing, cover it again */
const cover=()=>{const g=G();if(g?.phase==='peek'&&!busy){g.phase='pass';render(true)}};
document.addEventListener('visibilitychange',()=>{if(document.hidden){letGo();cover()}else wakeUp()});

/* ---------- offline and updates ----------
   sw.js keeps a copy of the app on the phone. When there is a connection it looks for a newer VERSION,
   stores it, and the page reloads itself when it's sitting on the home screen. Games are already saved. */
let pending='',running=null,syncOpen=false,syncNote='',syncT=0;
let net=navigator.onLine===false?'offline':'setup';
const NET={ok:['Up to date, works offline','Check for updates','M6 12.5l4 4 8-9'],offline:['Offline, using the saved copy','Try again','M7 12h10'],setup:['Getting ready to work offline','Check for updates','M12 7v6M12 17v.01'],ready:['New version found','Refresh now','M12 17V7M7.5 11.5 12 7l4.5 4.5']};
const syncIn=()=>{const[a,b,d]=NET[net],t=running&&syncOpen?['Checking for updates','One moment…']:syncNote?syncNote.split('|'):[a,b];return `<span aria-live="polite"><small>${t[0]}</small><b>${t[1]}</b></span><i><svg class="spin" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.5-3.8L4 9M4 4.500V9h4.500M4 13a8 8 0 0 0 14.5 3.8L20 15M20 19.500V15h-4.500"/></svg><svg class="dot ${net}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></i>`};
const syncBtn=()=>`<button class="sync ${running?'busy':''}" id="sync" data-a="sync" aria-expanded="${syncOpen}" ${syncOpen?'':`aria-label="App updates. ${NET[net][0]}"`}>${syncIn()}</button>`;
/* patch in place so the circle can animate open and shut */
const paintSync=()=>{const b=$('sync');if(!b)return;b.setAttribute('aria-expanded',syncOpen);b.classList.toggle('busy',!!running);if(syncOpen)b.removeAttribute('aria-label');else b.setAttribute('aria-label','App updates. '+NET[net][0]);
  if(syncOpen)b.innerHTML=syncIn();else{b.querySelector('.dot').setAttribute('class','dot '+net);b.querySelector('.dot path').setAttribute('d',NET[net][2])}};
const closeSync=(ms=0)=>{clearTimeout(syncT);syncT=setTimeout(()=>{syncOpen=false;syncNote='';paintSync()},ms)};
async function tapSync(){
  if(running&&syncOpen)return;
  if(!syncOpen){syncOpen=true;syncNote='';paintSync();if(!running)closeSync(5000);return}
  clearTimeout(syncT);if(pending){store();return location.reload()}
  const t=Date.now(),p=checkUpdate();paintSync();const r=await p;await new Promise(ok=>setTimeout(ok,Math.max(0,700-(Date.now()-t))));
  if(pending)return;syncNote=r==='ok'?`Version ${VERSION}|You're up to date`:r==='offline'?'No connection|Still works offline':'Still getting ready|Try again soon';paintSync();closeSync(2600);
}
const swapIn=()=>{if(!pending||S.page!=='home'||dlg.open)return;try{if(sessionStorage.getItem('wl-tried')===pending)return;sessionStorage.setItem('wl-tried',pending)}catch(e){return}store();location.reload()};
const checkUpdate=()=>running??=ask().then(r=>{running=null;net=pending?'ready':r;paintSync();swapIn();return r});
async function ask(){
  await 0;paintSync();const w=(await navigator.serviceWorker?.getRegistration().catch(()=>null))?.active;if(!w)return navigator.onLine===false?'offline':'setup';
  const m=await new Promise(ok=>{const c=new MessageChannel();c.port1.onmessage=e=>ok(e.data);setTimeout(()=>ok({cached:1}),12000);w.postMessage('check',[c.port2])});
  if(typeof m.cached==='string'&&newer(m.cached,VERSION))pending=m.cached;
  return m.online?'ok':m.cached?'offline':'setup';
}
const newer=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false};

try{const o=JSON.parse(localStorage.getItem(KEY));if(o)S={...S,...o,on:{...S.on,...o.on}}}catch(e){}
if(G()?.phase==='peek')G().phase='pass';if(S.page==='themes'||S.page==='rules')S.page='home';
render(true);wakeUp();
try{if(sessionStorage.getItem('wl-tried')===VERSION){sessionStorage.removeItem('wl-tried');toast('Updated to version '+VERSION)}}catch(e){}
if('serviceWorker'in navigator&&location.protocol.startsWith('http')){
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>checkUpdate()).catch(()=>{});
  navigator.storage?.persist?.().catch(()=>{});
  addEventListener('online',()=>checkUpdate());addEventListener('offline',()=>{if(!pending)net='offline';paintSync()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});setInterval(swapIn,1500);
}
