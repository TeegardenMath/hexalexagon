#!/usr/bin/env node
// Simulates a player over weeks or months of puzzles against the real achievement code (pulled from hexalexagon.html),
// and reports errors (duplicate ids and names count as errors) and what unlocks when. Run it after any achievement change: "errors: 0" is the bar.
//   node tools/achsim.js [days=60] [puzzlesPerDay=3] [--locked] [--json] [--seed N]
//     --locked  also list what never unlocked     --json  write tools/.cache/unlocks-<seed>.json and defs.json
// The sim plays classic boards only, during waking hours, and never touches Style, Modes or most of the interface,
// so achievements about those never fire here (that's expected).
// It plays 240 sample puzzles made by the game's generator, cached in tools/.cache (rebuilt when the generator changes).
const fs=require('fs'), path=require('path'); const { load, codes, HTML } = require('./lib/game');
const argv=process.argv.slice(2), flag=(f)=>argv.includes(f), num=argv.filter((a)=>/^\d+$/.test(a)), si=argv.indexOf('--seed');
const SEEDV=si>=0?+argv[si+1]:5, DAYS=+num[0]||60, PERDAY=+num[1]||3;
const G0=load(); const Dict=G0.dv(2).D; const VALIDSET=new Set(Dict.words); const G={CELLS:G0.cells()};
const CACHE=path.join(__dirname,'.cache'); fs.mkdirSync(CACHE,{recursive:true});
const SIMF=path.join(CACHE,'sims-'+G0.fingerprint+'.json');
if(!fs.existsSync(SIMF)){ console.error('making 240 sample puzzles (once per generator change)…'); fs.writeFileSync(SIMF, JSON.stringify(codes(240,5,4242).map((s)=>G0.gen(s)))); }
const html=G0.html;
let ae=html.slice(html.indexOf('/* ---------- achievements'), html.indexOf('\nboot();'));
if(html.includes('const fontsAsked')){const st=html.slice(html.indexOf('const RAMP = '),html.indexOf('const fontsAsked'));const cut=ae.indexOf('\napplyLook();');if(cut>0)ae=ae.slice(0,cut);ae=st+'\nlet hexPts=()=>"";\n'+ae;}
if(html.includes('/* ---------- modes:')){const md=html.slice(html.indexOf('/* ---------- modes:'),html.indexOf('/* ---------- board ----------'));ae=md+'\n'+ae;}
const sims=JSON.parse(fs.readFileSync(SIMF,'utf8'));
const el=()=>{const o={style:{setProperty(){}},classList:{toggle(){},add(){},remove(){}},append(){},setAttribute(){},addEventListener(){},focus(){},remove(){},hidden:true,textContent:'',innerHTML:''};return o;};
const documentStub={getElementById:()=>el(),createElement:el,createElementNS:el,addEventListener(){},body:{style:{}}};
const CK={t:Date.parse('2026-12-03T08:00:00')};
class FD extends Date{constructor(...a){super(...(a.length?a:[CK.t]));} static now(){return CK.t;}}
const mem={}; const storeStub={get:k=>mem[k]?JSON.parse(mem[k]):null,set:(k,v)=>{mem[k]=JSON.stringify(v);},del:(k)=>{delete mem[k];}};
const code=`
let found=new Set(), bonusFound=[], order=[], P=null, hints=0, elapsed=0, solved=false, pz=null, loadedAt=0, bring=null, bringOld=false, viaOld=false;  let syncState=''; const SITE=null, NEW_SITE='', TAKE=false, SHARE_BASE='', STORE={site:false,gap:0,who:async()=>null};
const VALID=VALIDSET, store=storeStub, CELLS=GC, CLASSIC_CELLS=GC, LAYOUT='classic', layoutOf=()=>'classic', NC=19, NBR=[], EDGES=[], EID=GC.map(()=>GC.map(()=>-1)), SQ3=Math.sqrt(3), $=()=>documentStub.getElementById(), fmt=(s)=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0'), say=()=>{}, request=()=>{}, newPuzzle=()=>{}, closeStyle=()=>{}, stOpen=false, document=documentStub, window={addEventListener(){}}, requestAnimationFrame=()=>{}, setTimeout=()=>0, clearTimeout=()=>{}, setInterval=()=>0, Date=FD, BroadcastChannel=undefined, matchMedia=undefined;
for(let a=0;a<GC.length;a++)for(let b=a+1;b<GC.length;b++){const dq=GC[a][0]-GC[b][0],dr=GC[a][1]-GC[b][1];if(Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr))===1){EID[a][b]=EID[b][a]=EDGES.length;EDGES.push([a,b]);}}   // the live board's edges, as the game keeps them (classic only here)
${ae}
return { AE, run(p, opts){ P=p; found=new Set(); bonusFound=[]; order=[]; hints=0; elapsed=0; solved=false;
  pz={opened:Date.now(),miss:0,missRun:0,run:0,chain:0,m:[],lastT:0,earned:[],legacy:false,tt:[],rules:[]}; loadedAt=Date.now(); const R=opts.rng;
  const fire=(e)=>{const ids=AE.ev(e); pz.earned.push(...ids); return ids;};
  fire({type:'load',resumed:false,wasSolved:false});
  if (opts.reroll) { fire({type:'reroll',dt:3000,fresh:true,solved:false,el:0,left:p.targets.length,n:0,since:1e9}); return; }
  const ord=p.targets.slice().sort(()=>R()-0.5); const rem=new Array(19).fill(0); for(const t of p.targets)for(const c of t.path)rem[c]++;
  const bon=p.bonus.filter(()=>R()<0.3);
  const via=R()<0.15?'key':R()<0.5?'tap':'drag';
  if (R()<0.4) { hints++; fire({type:'hint',full:false,left:ord.length,w:ord[0].w,n:1}); }
  let k=0;
  for(const t of ord){ const step=4+Math.floor(R()*14); elapsed+=step; CK.t+=step*1000;
    if(R()<0.08){ pz.miss++; pz.missRun++; pz.run=0; fire({type:'miss',kind:'invalid',w:'xxxxx',m:via}); }
    if(R()<0.03){ fire({type:'miss',kind:'short',w:'xxx',m:via}); }
    if(R()<0.05){ fire({type:'clear',n:2}); }
    if(bon.length&&R()<0.3){ const b=bon.pop(); bonusFound.push(b); fire({type:'word',w:b,tgt:false,path:null,m:via}); }
    const before=rem.slice(); for(const c of t.path)rem[c]--; const cleared=t.path.filter(c=>before[c]>0&&rem[c]===0).length;
    found.add(t.w); order.push(t.w); solved=found.size===p.targets.length; const gap=elapsed-pz.lastT, prev=order[order.length-2]; pz.lastT=elapsed; pz.tt.push(CK.t); pz.run++; pz.missRun=0; pz.chain=prev&&prev.slice(-1)===t.w[0]?pz.chain+1:1; if(!pz.m.includes(via))pz.m.push(via);
    fire({type:'word',w:t.w,tgt:true,path:t.path,cleared,gap,m:via}); if(solved) fire({type:'solve'}); }
  CK.t+=8000; fire({type:'reroll',dt:1e6,fresh:false,solved:true,el:elapsed,left:0,n:found.size,since:8000});
}, setClock(t){CK.t=t;} };`;
const H=new Function('VALIDSET','storeStub','GC','documentStub','FD','CK',code)(VALIDSET,storeStub,G.CELLS,documentStub,FD,CK);
let seed=SEEDV; const rng=()=>{seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff;};
const days=DAYS, perDay=PERDAY; let pi=0;
const start=Date.parse('2026-12-03T00:00:00');
for(let d=0; d<days; d++){
  if (rng()<0.1) continue;
  const n=Math.max(1,Math.round(perDay+(rng()-0.5)*2));
  for(let k=0;k<n;k++){ const hour=7+Math.floor(rng()*16); H.setClock(start+d*864e5+hour*3600e3+Math.floor(rng()*3600e3));
    if (rng()<0.05) H.run(sims[pi++%sims.length],{rng,reroll:true});
    H.run(sims[pi++%sims.length],{rng}); }
  if(d===0) H.AE.ev({type:'panel'});
}
const A=H.AE._A(); const D=H.AE._defs;
// two achievements may never share an id or a name: each counts as an error, so "errors: 0" catches it
for (const key of ['id','name']) { const n={}; D.forEach(d=>n[d[key]]=(n[d[key]]||0)+1); for (const [k,v] of Object.entries(n)) if (v>1) H.AE._errs.push(['duplicate '+key, k, v+' times']); }
const errs=H.AE._errs; const eg={}; errs.forEach(e=>{eg[e.join(' | ')]=(eg[e.join(' | ')]||0)+1;}); console.log('errors:',Object.keys(eg).length, Object.entries(eg).slice(0,20));
const byDay={}; for(const [id,ts] of Object.entries(A.un)){ const w=Math.floor((ts-start)/(864e5)); (byDay[w]=byDay[w]||[]).push(id); }
console.log('puzzles played',pi,'unlocked',Object.keys(A.un).length,'of',D.length, 'doc bytes', JSON.stringify(A).length);
const bucket=(d)=>d<1?'day 1':d<7?'week 1':d<14?'week 2':d<30?'month 1':d<60?'month 2':'later';
const B={}; for(const [d,l] of Object.entries(byDay)) (B[bucket(+d)]=B[bucket(+d)]||[]).push(...l);
for(const k of ['day 1','week 1','week 2','month 1','month 2','later']) if(B[k]) console.log('\n'+k, B[k].length+':', B[k].map(id=>D.find(x=>x.id===id).name).join(', '));
if (flag('--locked')) { const locked=D.filter(d=>!A.un[d.id]).map(d=>d.sec+':'+d.name); console.log('\nstill locked ('+locked.length+'):', locked.join(', ')); }
if (flag('--json')) fs.writeFileSync(path.join(CACHE,'unlocks-'+SEEDV+'.json'), JSON.stringify(Object.fromEntries(Object.entries(A.un).map(([k,v])=>[k,Math.floor((v-start)/864e5)]))));
if (flag('--json')) fs.writeFileSync(path.join(CACHE,'defs.json'), JSON.stringify(D.map(d=>({id:d.id,name:d.name,desc:d.desc,clue:d.clue,sec:d.sec,vis:d.vis,on:d.on,g:!!d.g,lad:d.lad,tier:d.tier,tiers:d.tiers,geo:d.geo}))));

if (Object.keys(eg).length) process.exitCode = 1;
