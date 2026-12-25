// Track Progress. Loads last; uses data, get, esc, helps, kids, add, link, snap, render, open.
(()=>{
const view=document.createElement('div');view.style.display='none';main.append(view);
tabs[1].textContent='Track Progress';tabs[1].style.cursor='pointer';
let chatGoal='',busy=false,error='',ideas=[];const chats={};
const today=()=>new Date();
const period=g=>{const d=today();if(g.repeat==='weekly')d.setDate(d.getDate()-(d.getDay()+6)%7);return d.toDateString()};
const isDone=g=>g.repeat?g.done===period(g):g.progress===100;
const steps=g=>kids(g.id).filter(k=>k.kind!=='avoid');
const value=g=>{const k=steps(g);return k.length?Math.round(k.reduce((s,x)=>s+value(x),0)/k.length):g.progress||0};
const leaves=(g,out=new Set())=>{const k=steps(g);k.length?k.forEach(x=>leaves(x,out)):out.add(g);return out};
const tracked=()=>data.goals.filter(g=>g.track);
const save=()=>{render();paint()};
function tree(g,depth){
 const k=steps(g);
 return `<div style="margin-left:${Math.min(depth,5)*18}px" class="suggested-goal">${esc(g.name)}: <b>${value(g)}%</b>${k.length?'':`<input type="range" min="0" max="100" step="5" value="${g.progress||0}" data-p="${esc(g.id)}" aria-label="Progress on ${esc(g.name)}">`}</div>`+k.map(x=>tree(x,depth+1)).join('');
}
function paint(){
 const list=tracked(),typed=view.querySelector('#p-chat')?.value||'';
 if(!list.some(g=>g.id===chatGoal))chatGoal=list[0]?.id||'';
 const todo=[...list.reduce((set,g)=>leaves(g,set),new Set())];
 view.innerHTML=`<h2>Track Progress</h2>
 <select id="p-add" aria-label="Track a goal" style="padding:9px;border-radius:9px;background:#0b0e19;color:#fff"><option value="">Track a goal…</option>${data.goals.filter(g=>!g.track&&g.kind!=='avoid').map(g=>`<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select>
 <section class="suggestion-card"><b>Current Tasks</b>${todo.map(g=>`<div class="suggested-goal"><label><input type="checkbox" data-done="${esc(g.id)}" style="width:auto"${isDone(g)?' checked':''}> ${esc(g.name)}</label>
 <select data-repeat="${esc(g.id)}" aria-label="How often" style="float:right;background:#0b0e19;color:#fff">${[['','One time'],['daily','Daily'],['weekly','Weekly']].map(([v,t])=>`<option value="${v}"${(g.repeat||'')===v?' selected':''}>${t}</option>`).join('')}</select></div>`).join('')||'<p>Track a goal to see your next steps.</p>'}</section>
 ${list.map(g=>`<section class="suggestion-card">${tree(g,0)}<button data-stop="${esc(g.id)}">Stop tracking</button></section>`).join('')}
 ${list.length?`<section class="suggestion-card"><b>Chat about</b> <select id="p-goal" style="background:#0b0e19;color:#fff">${list.map(g=>`<option value="${esc(g.id)}"${g.id===chatGoal?' selected':''}>${esc(g.name)}</option>`).join('')}</select>
 <div class="w-log" aria-live="polite">${(chats[chatGoal]||[]).map(m=>`<p class="${m.role==='user'?'me':''}">${esc(m.text)}</p>`).join('')}</div>
 ${ideas.map((t,i)=>`<button data-idea="${i}">+ ${esc(t)}</button> `).join('')}${busy?'<p role="status">Thinking…</p>':''}<p role="alert">${esc(error)}</p>
 <div class="w-line"><input id="p-chat" placeholder="What’s getting in the way?"><button data-send${busy?' disabled':''}>Send</button></div></section>`:''}`;
 const box=view.querySelector('#p-chat');if(box)box.value=typed;
}
async function send(){
 const text=view.querySelector('#p-chat').value.trim(),id=chatGoal;if(!text||busy)return;
 view.querySelector('#p-chat').value='';(chats[id]??=[]).push({role:'user',text});busy=true;error='';ideas=[];paint();
 try{
  const out=await askAI({mode:'progress',goal_id:id,chat:chats[id].slice(-10),already_suggested:[],links:data.links,
   goals:data.goals.map(g=>({id:g.id,name:g.name,kind:g.kind,progress:value(g),repeat:g.repeat}))});
  chats[id].push({role:'ai',text:out.reply});if(chatGoal===id)ideas=out.subgoals;
 }catch(e){error=e.message}
 busy=false;paint();
}
view.onchange=e=>{const t=e.target,d=t.dataset;
 if(t.id==='p-add'&&t.value){get(t.value).track=true;save()}
 else if(t.id==='p-goal'){chatGoal=t.value;ideas=[];paint()}
 else if(d.p){get(d.p).progress=+t.value;save()}
 else if(d.repeat){const g=get(d.repeat);g.repeat=t.value;delete g.done;save()}
 else if(d.done){const g=get(d.done);if(g.repeat)g.done=t.checked?period(g):'';else g.progress=t.checked?100:0;save()}
};
view.onclick=e=>{const d=e.target.dataset;
 if(d.stop){get(d.stop).track=false;save()}
 else if(d.send!==undefined)send();
 else if(d.idea){const g=get(chatGoal),name=ideas.splice(+d.idea,1)[0];snap();g.skip_how=g.is_action=false;const c=add(name),err=c&&link(c,g);
  if(!c||err){data=JSON.parse(history.pop());error=err||'Could not add that.'}save()}
};
view.onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='p-chat')send()};
const decideView=()=>document.getElementById('decide');
const leave=()=>{view.style.display='none';tasks.style.display='';tabs[1].classList.remove('on')};
[0,2,3].forEach(i=>{const prev=tabs[i].onclick;tabs[i].onclick=()=>{leave();prev()}});
tabs[1].onclick=()=>{
 open(false);tabs[0].classList.remove('on');tabs[3].classList.remove('on');tabs[1].classList.add('on');
 [...main.children].forEach(el=>el.style.display=el===view?'':'none');decideView().style.display='none';paint();
};
})();
