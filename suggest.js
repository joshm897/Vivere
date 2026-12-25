// Graph Walkthrough. decide.js relies on: main, tasks, tabs, open.
const main=$('main'), tasks=document.createElement('div');
tasks.id='tasks-view';tasks.hidden=true;main.append(tasks);
const views=[...main.children].filter(e=>e!==tasks), tabs=document.querySelectorAll('nav p');
tabs[2].textContent='Graph Walkthrough';
document.head.insertAdjacentHTML('beforeend',`<style>
body.walk #graph-panel{width:48vw}
body.walk .tree-node{opacity:.35}body.walk .tree-node.near{opacity:1}
body.walk .tree-node.focus{stroke:#fff;stroke-width:4}
body.walk .tree-node.ghost{opacity:1;fill:#14192b;stroke:#c9d2ff;stroke-dasharray:6 4}
body.walk .tree-node.ghost.picked{fill:#3d4eaa;stroke-dasharray:none}
.w-log p{padding:8px 11px;border-radius:10px;background:#ffffff0d;margin:6px 0}.w-log p.me{background:#3d4eaa;margin-left:40px}
.w-line{display:flex;gap:8px;margin:8px 0}
@media(max-width:680px){body.walk #graph-panel{width:100%}}
</style>`);
let walking=false,queue=[],pos=0,memo={},oldZoom=1;
const current=()=>walking?get(queue[pos]):null;
const stateOf=id=>memo[id]??={ideas:null,picked:new Set(),chat:[],seen:[],busy:false,error:''};
const eligible=g=>g.kind!=='avoid'&&!g.is_end&&!g.is_action;
function buildQueue(){
 const d={},depth=g=>d[g.id]??=Math.max(-1,...helps().filter(l=>l.source===g.id).map(l=>depth(get(l.target))))+1;
 return data.goals.filter(eligible).sort((a,b)=>depth(a)-depth(b)).map(g=>g.id);
}
function open(on,id){
 if(on&&!walking){oldZoom=zoom;queue=buildQueue();pos=0}
 if(!on&&walking)zoom=oldZoom;
 walking=on;document.body.classList.toggle('walk',on);
 views.forEach(v=>v.style.display=on?'none':'');tasks.hidden=!on;
 tabs[0].classList.toggle('on',!on);tabs[2].classList.toggle('on',on);
 if(on){if(queue.includes(id))pos=queue.indexOf(id);visit()}else draw();
}
function visit(){
 while(queue.length&&!get(queue[pos])){queue.splice(pos,1);pos=Math.min(pos,queue.length-1)}
 panel();draw();
 const g=current();if(g&&!stateOf(g.id).ideas)ask(g.id,'');
}
function panel(){
 const g=current();
 if(!g){tasks.innerHTML='<h2>Graph Walkthrough</h2><p>No goals to walk through. Add goals that aren’t marked “Just for me” or “I know”.</p>';return}
 const s=stateOf(g.id),typed=tasks.querySelector('#w-chat')?.value||'';
 tasks.innerHTML=`<h2>Graph Walkthrough</h2><div class="guided-progress">Goal ${pos+1} of ${queue.length}</div>
 <div class="guided-controls"><button data-a="prev"${pos?'':' disabled'}>← Previous</button><button data-a="next"${pos<queue.length-1?'':' disabled'}>Next goal →</button></div>
 <section class="suggestion-card"><b>${esc(g.name)}</b>${g.skip_how?' <small>(Not sure yet)</small>':''}
 <p class="relation-help">Current steps: ${kids(g.id).map(k=>esc(k.name)).join(', ')||'none yet'}</p>
 ${(s.ideas||[]).map((t,i)=>`<label class="suggested-goal"><input type="checkbox" data-pick="${i}" style="width:auto"${s.picked.has(t)?' checked':''}> ${esc(t)}</label>`).join('')}
 ${s.busy?'<p role="status">Thinking…</p>':''}${s.error?`<p role="alert">${esc(s.error)}</p>`:''}
 <div class="w-line"><button data-a="add">Add selected</button><button data-a="more"${s.busy?' disabled':''}>New ideas</button></div>
 <div class="w-line"><input id="w-own" placeholder="Or write your own step"><button data-a="own">Add</button></div></section>
 <section class="suggestion-card"><b>Chat about this goal</b><div class="w-log" aria-live="polite">${s.chat.map(m=>`<p class="${m.role==='user'?'me':''}">${esc(m.text)}</p>`).join('')}</div>
 <div class="w-line"><input id="w-chat" placeholder="Ask or tell me something"><button data-a="send"${s.busy?' disabled':''}>Send</button></div></section>`;
 tasks.querySelector('#w-chat').value=typed;
}
async function askAI(body){
 let r;
 try{r=await fetch('/api/walk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)})}
 catch(e){throw Error(e.name==='TimeoutError'?'The AI took more than 60 seconds.':'Can’t reach the server. Is server.py running?')}
 if(r.status===404)throw Error('The server is out of date. Stop it and run server.py again.');
 const out=await r.json();if(!r.ok)throw Error('AI error: '+out.error);
 return out;
}
async function ask(id,message){
 const s=stateOf(id);if(s.busy)return;
 s.busy=true;s.error='';if(message)s.chat.push({role:'user',text:message});panel();
 try{
  const out=await askAI({goal_id:id,chat:s.chat.slice(-10),already_suggested:s.seen,links:data.links,
   goals:data.goals.map(g=>({id:g.id,name:g.name,kind:g.kind,not_sure:!!g.skip_how,is_action:!!g.is_action,is_end:!!g.is_end}))});
  if(message||!out.subgoals.length)s.chat.push({role:'ai',text:out.reply});
  if(out.subgoals.length){s.ideas=out.subgoals;s.picked.clear();s.seen.push(...out.subgoals)}
  s.ideas??=[];
 }catch(e){s.error=e.message+' Press New ideas or Send to try again.'}
 s.busy=false;if(current()?.id===id){panel();draw()}
}
function addSteps(g,names){
 let failed='';
 names.forEach(n=>{snap();g.skip_how=g.is_action=false;const c=add(n),err=c?link(c,g):'No goal has that number.';
  if(err){data=JSON.parse(history.pop());g=get(g.id);failed=err}});
 const s=stateOf(g.id);s.ideas=(s.ideas||[]).filter(t=>!names.includes(t));s.picked.clear();s.error=failed;
 render();panel();
}
tasks.onclick=e=>{
 const a=e.target.closest('button')?.dataset.a,g=current();if(!a||!g)return;
 const s=stateOf(g.id),own=tasks.querySelector('#w-own').value.trim(),text=tasks.querySelector('#w-chat').value.trim();
 if(a==='prev'||a==='next'){pos+=a==='next'?1:-1;tasks.querySelector('#w-chat').value='';visit()}
 else if(a==='add'&&s.picked.size)addSteps(g,[...s.picked]);
 else if(a==='own'&&own)addSteps(g,[own]);
 else if(a==='more')ask(g.id,'');
 else if(a==='send'&&text&&!s.busy){tasks.querySelector('#w-chat').value='';ask(g.id,text)}
};
tasks.onkeydown=e=>{if(e.key==='Enter'&&e.target.id?.startsWith('w-'))tasks.querySelector(`[data-a="${e.target.id==='w-own'?'own':'send'}"]`).click()};
function toggle(i){const s=stateOf(current().id),t=s.ideas[i];s.picked.has(t)?s.picked.delete(t):s.picked.add(t);panel();draw()}
tasks.onchange=e=>{if(e.target.dataset.pick)toggle(+e.target.dataset.pick)};

// Tree: show ideas as ghost goals, dim the rest and centre on the current goal.
const plainDraw=draw;
draw=function(){
 const g=current();if(!g)return plainDraw();
 const s=stateOf(g.id),ideas=s.ideas||[],real=data;
 data={...real,goals:[...real.goals,...ideas.map((name,i)=>({id:'ghost'+i,name}))],
  links:[...real.links,...ideas.map((_,i)=>({source:'ghost'+i,target:g.id,effect:'helps'}))]};
 zoom=1.1;plainDraw();data=real;
 const near=new Set([g.id,...parents(g.id).map(x=>x.id),...kids(g.id).map(x=>x.id)]);
 document.querySelectorAll('#graph [data-go]').forEach(n=>{
  const id=n.dataset.go,r=n.querySelector('rect'),ghost=id.startsWith('ghost');
  if(near.has(id))r.classList.add('near');
  if(ghost){r.classList.add('ghost');if(s.picked.has(ideas[+id.slice(5)]))r.classList.add('picked')}
  if(id===g.id){r.classList.add('focus');const box=$('#graph');
   box.scrollLeft=(+r.getAttribute('x')+ +r.getAttribute('width')/2)*zoom-box.clientWidth/2;
   box.scrollTop=+r.getAttribute('y')*zoom-box.clientHeight/3}
 });
};
$('#graph').onclick=e=>{const n=e.target.closest('[data-go]');if(!n)return;const id=n.dataset.go;
 if(!walking)return show(id);
 if(id.startsWith('ghost'))toggle(+id.slice(5));
 else if(queue.includes(id)){pos=queue.indexOf(id);visit()}};
$('#graph').onkeydown=e=>{const n=e.target.closest('[data-go]');if(n&&(e.key==='Enter'||e.key===' ')){e.preventDefault();n.dispatchEvent(new MouseEvent('click',{bubbles:true}))}};
tabs[0].onclick=()=>open(false);tabs[2].onclick=()=>open(true);
tabs[0].style.cursor=tabs[2].style.cursor='pointer';tabs[2].style.opacity=1;
render();