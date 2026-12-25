// Informed Decision Aid. Loads after suggest.js and uses its data, get, esc, open and tasks.
(()=>{
const view=document.createElement('div');view.id='decide';view.style.display='none';main.append(view);
document.head.insertAdjacentHTML('beforeend',`<style>
#decide{background:radial-gradient(#aab5ff30 1px,transparent 1.5px) 0 0/97px 83px,linear-gradient(145deg,#090c18d9,#14172ac7);border:1px solid #ffffff1c;backdrop-filter:blur(16px);color:#f4f6ff;border-radius:14px;padding:16px;min-height:100%}
#decide h2{color:#fff;margin-top:0}
#decide input[type=text],#decide select,#decide button{width:auto;border:1px solid #ffffff25;border-radius:9px;padding:9px 12px;color:#f4f6ff;background:linear-gradient(145deg,#252b43,#151a2c)}
#decide input[type=text]::placeholder{color:#a5abc0}
#decide select option{background:#151a2c;color:#f4f6ff}
#decide input[type=range]{border:0;background:transparent}
#decide .d-row{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px}
#decide .d-row input{flex:1;min-width:180px}
#decide #d-go{background:linear-gradient(135deg,#586fe0,#5d43a8);color:#fff;font-weight:700}
#d-msg{color:#aebeff;min-height:20px}
#d-ans{background:linear-gradient(145deg,#382e70e8,#1d2148e8);border:1px solid #8d7de555;border-radius:12px;padding:12px;text-align:center;font-size:18px;margin:10px 0}
#d-why{font-size:14px;text-align:left}
#decide .d-tip{color:#aebeff;font-size:13px;line-height:1.5}
#d-scroll{overflow-x:auto}#d-board{display:flex;gap:8px;width:max-content;min-width:100%}
#d-ruler{width:62px;position:relative;flex:none;margin-top:68px}
#d-ruler:before{content:"";position:absolute;left:47px;top:0;bottom:0;border-left:3px solid #fff}
#d-ruler i{position:absolute;left:38px;width:21px;border-top:3px solid #fff}
#d-ruler b{position:absolute;right:29px;transform:translateY(-50%);font-size:12px}
.d-cols{display:flex;gap:13px}.d-col{width:272px;flex:none}
.d-head{height:58px;border:1px solid #7080d477;border-radius:12px;background:linear-gradient(145deg,#242c50d9,#151a31d9);color:#f4f6ff;text-align:center;padding:7px;overflow:hidden}
#d-track{position:relative;margin-top:10px}.d-line{position:absolute;display:flex;gap:13px}
.d-block{background:linear-gradient(145deg,#262b43e8,#171b2ce8);border:1px solid #ffffff20;border-radius:12px;padding:5px 11px;height:96px}
.d-name{cursor:grab;touch-action:none;font-weight:700;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d-name:before{content:"⠿ "}.d-name:hover{background:#8998ff24;border-radius:6px}
#decide .d-block input{width:100%;padding:0;margin:3px 0 0}
.d-zero{position:relative}.d-zero:before{content:"";position:absolute;left:50%;top:0;height:21px;border-left:2px solid #fff;pointer-events:none}
.d-ends{display:flex;justify-content:space-between;font-size:13px;color:#aeb6cf}
</style>`);
view.innerHTML=`<h2>Informed Decision Aid</h2>
<div class="d-row"><input type="text" id="d-q" placeholder="Insert question" aria-label="Question"></div>
<div class="d-row" id="d-choices"></div>
<div class="d-row"><button id="d-go">Help Decide</button></div>
<div id="d-msg" role="status"></div><div id="d-ans" hidden></div>
<div id="d-scroll"><div id="d-board"></div></div>
<p class="d-tip">Slide to set a choice’s impact: negative is a con, positive a pro. A slider released at 0 is removed. Drag a goal’s name (⠿) up or down to set its importance.</p>`;

const q=s=>view.querySelector(s),H=480,ROW=106;
let choices=[{t:'',e:null},{t:'',e:null}],imp={},showWhy=false,busy=false,graphKey='';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,+x||0));
const gname=id=>{const g=get(id);return g?(g.kind==='avoid'?'Avoid: ':'')+g.name:id};
const fmt=v=>(v>0?'+':'')+(+v).toFixed(2).replace(/0$/,'');
const say=t=>q('#d-msg').textContent=t;
const graph=()=>({goals:data.goals.map(g=>({id:g.id,name:g.name,kind:g.kind,is_end:!!g.is_end})),
  links:data.links.map(l=>({source:l.source,target:l.target,effect:l.effect,weight:l.weight}))});
const clearPlaced=()=>choices.forEach(c=>c.e=null);

function inputs(){q('#d-choices').innerHTML=choices.map((c,i)=>`<input type="text" data-c="${i}" value="${esc(c.t)}" placeholder="Choice ${'ABCD'[i]}" aria-label="Choice ${'ABCD'[i]}">`).join('')+`<button id="d-add"${choices.length>3?' disabled':''}>+ Add Choice</button>`}

async function decide(){
  if(busy)return;
  if(!data.goals.length)return say('Add some goals in the Goal graph first.');
  if(choices.some(c=>!c.t.trim()))return say('Fill in every choice first.');
  const todo=choices.filter(c=>!c.e);
  if(!todo.length)return say('Goals are already placed. Edit a choice to place it again.');
  busy=true;q('#d-go').disabled=true;say('Finding the goals each choice affects…');
  const sent=todo.map(c=>c.t),question=q('#d-q').value,key=graphKey;
  try{
    const r=await fetch('/api/decide',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...graph(),question,all_choices:choices.map(c=>c.t),choices_to_rate:sent})});
    const out=await r.json();if(!r.ok)throw Error(out.error);
    if(key!==graphKey||question!==q('#d-q').value||todo.some((c,i)=>c.t!==sent[i]))say('Something changed while I was working. Press Help Decide again.');
    else{
      todo.forEach((c,i)=>{c.e={};out.choices[i].goals.filter(g=>get(g.id)).slice(0,3).forEach(g=>{
        const v=clamp(g.effect,-1,1);if(!v)return;
        c.e[g.id]={v,r:g.reason};imp[g.id]??=clamp(g.importance,1,100)/100})});
      say('Placed. Adjust anything that looks wrong.');
    }
  }catch(e){say('Request failed: '+e.message)}
  busy=false;q('#d-go').disabled=false;render();
}

const shown=()=>[...new Set(choices.flatMap(c=>Object.keys(c.e||{})))].sort((a,b)=>imp[b]-imp[a]);
const score=(c,ids,w,v)=>{const t=ids.reduce((s,id)=>s+w[id],0)||1;return ids.reduce((s,id)=>s+w[id]*(c.e[id]?v(c,id):0),0)/t};
function confidence(ids,best){
  let seed=7,win=0;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let n=0;n<5000;n++){
    const w={};ids.forEach(id=>w[id]=clamp(imp[id]+(rnd()*.4-.2),0,1));
    const s=choices.map(c=>score(c,ids,w,(c,id)=>clamp(c.e[id].v+rnd()*.4-.2,-1,1))),m=Math.max(...s);
    if(s[best]===m)win+=1/s.filter(x=>x===m).length;
  }
  return win/5000;
}

function render(){
  const ids=shown(),done=choices.every(c=>c.e),S=choices.map(c=>c.e?score(c,ids,imp,(c,id)=>c.e[id].v):null);
  let last=-ROW;const tops=ids.map(id=>last=Math.max((1-imp[id])*H,last+ROW));
  q('#d-board').innerHTML=!choices.some(c=>c.e)?'':`<div id="d-ruler" style="height:${H}px"><b style="top:0">1</b><b style="top:${H}px">0</b>${ids.map(id=>`<i style="top:${(1-imp[id])*H}px" title="${esc(gname(id))}"></i>${imp[id]>.03&&imp[id]<.97?`<b style="top:${(1-imp[id])*H}px">${imp[id].toFixed(2)}</b>`:''}`).join('')}</div>
  <div><div class="d-cols">${choices.map((c,i)=>`<div class="d-col"><div class="d-head">${esc(c.t||'Choice '+'ABCD'[i])}<br>${S[i]===null?'Not placed yet':'Score: '+S[i].toFixed(2)}</div>${c.e?`<select data-new="${i}" aria-label="Include another goal" style="width:100%;margin-top:6px"><option value="">Include another goal…</option>${data.goals.filter(g=>!c.e[g.id]).map(g=>`<option value="${esc(g.id)}">${esc(gname(g.id))}</option>`).join('')}</select>`:''}</div>`).join('')}</div>
  <div id="d-track" style="height:${Math.max(H,last+ROW)}px">${ids.map((id,k)=>`<div class="d-line" style="top:${tops[k]}px">${choices.map((c,i)=>`<div class="d-col">${c.e&&c.e[id]?`<div class="d-block"><div class="d-name" tabindex="0" data-g="${esc(id)}" title="${esc(gname(id))}">${esc(gname(id))}: <span>${fmt(c.e[id].v)}</span></div><div class="d-zero"><input type="range" min="-1" max="1" step="0.05" value="${c.e[id].v}" data-i="${i}" data-id="${esc(id)}" style="accent-color:${c.e[id].v<0?'#9675ff':'#607cff'}" aria-label="Effect on ${esc(gname(id))}"></div><div class="d-ends"><span>−1</span><span>0</span><span>1</span></div></div>`:''}</div>`).join('')}</div>`).join('')}</div></div>`;
  q('#d-ans').hidden=!done;if(!done)return;
  if(!ids.length){q('#d-ans').textContent='No goals are affected yet. Include a goal to compare.';return}
  const order=S.map((s,i)=>i).sort((a,b)=>S[b]-S[a]),a=order[0],b=order[1],tie=S[a]-S[b]<.005;
  const total=ids.reduce((s,id)=>s+imp[id],0)||1;
  const diff=ids.map(id=>[id,imp[id]/total*((choices[a].e[id]?.v||0)-(choices[b].e[id]?.v||0))]).filter(x=>Math.abs(x[1])>.001).sort((x,y)=>Math.abs(y[1])-Math.abs(x[1]));
  q('#d-ans').innerHTML=`${tie?'Answer: It’s a tie':`Answer: Select ${esc(choices[a].t)}<br>Calculated confidence: ${confidence(ids,a).toFixed(2)}`}<br><button id="d-wb" aria-expanded="${showWhy}">Why?</button>${showWhy?`<div id="d-why"><p>${esc(choices[a].t)} compared with ${esc(choices[b].t)}:</p>${diff.map(([id,d])=>`<p><b>${esc(gname(id))}</b>: ${d>0?'+':''}${d.toFixed(2)}. ${[a,b].map(i=>choices[i].e[id]?.r?esc(choices[i].t+': '+choices[i].e[id].r):'').filter(Boolean).join(' ')}</p>`).join('')}<p>Confidence is the share of 5,000 trials in which this choice still wins when importance and sliders shift by up to 0.2. Reasons describe the AI’s first placement.</p></div>`:''}`;
}

view.addEventListener('input',e=>{const t=e.target;
  if(t.id==='d-q'){clearPlaced();render()}
  else if(t.dataset.c!==undefined){const c=choices[t.dataset.c];c.t=t.value;c.e=null;render()}
  else if(t.dataset.id){if(Math.abs(t.value)<.075)t.value=0;t.closest('.d-block').querySelector('.d-name span').textContent=fmt(t.value)}});
view.addEventListener('change',e=>{const t=e.target,d=t.dataset;
  if(d.new!==undefined&&t.value){choices[d.new].e[t.value]={v:0,r:''};imp[t.value]??=.5;render()}
  else if(d.id){const c=choices[d.i];c.e[d.id].v=+t.value;if(!c.e[d.id].v)delete c.e[d.id];render()}});
view.addEventListener('click',e=>{
  if(e.target.id==='d-add'&&choices.length<4){choices.push({t:'',e:null});inputs();render()}
  else if(e.target.id==='d-go')decide();
  else if(e.target.id==='d-wb'){showWhy=!showWhy;render()}});
view.addEventListener('pointerdown',e=>{const el=e.target.closest('[data-g]');if(!el)return;e.preventDefault();
  const id=el.dataset.g,y=e.clientY,start=imp[id];
  const move=m=>{imp[id]=clamp(start-(m.clientY-y)/H,0,1);render()},up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};
  addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up)});
view.addEventListener('keydown',e=>{const id=e.target.dataset.g,d={ArrowUp:.05,ArrowDown:-.05}[e.key];if(!id||!d)return;
  e.preventDefault();imp[id]=clamp(imp[id]+d,0,1);render();q(`[data-g="${CSS.escape(id)}"]`).focus()});

// Sidebar tabs
const hide=()=>{view.style.display='none';tasks.style.display='';tabs[3].classList.remove('on')};
tabs[0].onclick=()=>{hide();open(false)};
tabs[2].onclick=()=>{hide();open(true)};
tabs[3].onclick=()=>{
  open(false);[...main.children].forEach(el=>el.style.display=el===view?'':'none');
  tabs[0].classList.remove('on');tabs[3].classList.add('on');
  const key=JSON.stringify(graph());if(key!==graphKey){graphKey=key;clearPlaced();say('')}
  render();
};
tabs[3].style.cursor='pointer';tabs[3].style.opacity=1;
inputs();
})();
