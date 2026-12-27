const achieveView=document.createElement('div');
achieveView.id='achieve-view';
achieveView.className='module-view';
achieveView.hidden=true;
$('main').append(achieveView);

document.head.insertAdjacentHTML('beforeend',`<style>
#achieve-view h2,#review-assistant h3{margin:0}
.achieve-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
.achieve-form,.achieve-row{display:flex;gap:8px;margin:12px 0}
.achieve-form input,.achieve-row input{flex:1;min-width:0}
.achieve-history{margin:12px 0}
.achieve-history details,.achieve-card,.review-assistant{background:linear-gradient(145deg,#ffffff12,#ffffff05);border:1px solid #ffffff20;border-radius:14px;padding:13px;margin:9px 0}
.achieve-history summary{cursor:pointer;font-weight:bold}
.achieve-current{margin:14px 0 8px;color:#bac6ff;font-size:13px}
.achieve-card h3{margin:0 0 8px;font-size:18px}
.achieve-conversation{max-height:190px;overflow:auto;margin:8px 0}
.achieve-conversation p{padding:8px 10px;border-radius:9px;background:#ffffff0b;margin:6px 0}
.achieve-conversation p.user{background:#3d4eaa;margin-left:28px}
.achieve-ideas label{display:block;padding:8px 10px;margin:6px 0;border:1px solid #ffffff1c;border-radius:9px;background:#ffffff0b}
.achieve-ideas input{width:auto;accent-color:#607cff}
.achieve-notice{min-height:18px;color:#aebeff;font-size:13px}
.review-assistant{margin-top:14px}
.review-assistant .relation-help{margin:8px 0}
@media(max-width:680px){.achieve-heading{align-items:flex-start;flex-direction:column}}
</style>`);

const achieveState=()=>appState.achieve;
const currentGoal=()=>get(achieveState().currentGoalId);
const threadFor=id=>{
 const sessions=achieveState().sessions;
 return sessions[id]??=( {messages:[],seen:[],suggestions:[],selected:[],reply:'',busy:false,error:''} );
};
function rootFor(id){
 const graph=achieveState(),seen=new Set();
 while(id&&!seen.has(id)){
  seen.add(id);
  const parent=graph.links.find(link=>link.effect!=='hurts'&&link.source===id);
  if(!parent)return id;
  id=parent.target;
 }
 return id;
}
function setCurrentGoal(id){
 const graph=achieveState();
 if(!get(id))return;
 graph.currentGoalId=id;graph.currentRootId=rootFor(id);
 saveAppState();renderAchieve();
}
function renderAchieve(){
 const graph=achieveState();
 graph.roots=graph.roots.filter(id=>graph.goals.some(goal=>goal.id===id));
 if(!graph.currentRootId||!graph.roots.includes(graph.currentRootId))graph.currentRootId=graph.roots[0]||null;
 if(!get(graph.currentGoalId))graph.currentGoalId=graph.currentRootId;
 const roots=graph.roots.map(get).filter(Boolean),activeRoot=get(graph.currentRootId),goal=currentGoal();
 const thread=goal?threadFor(goal.id):null;
 const lastResponse=id=>{
  const replies=[],visit=goalId=>{
   const reply=threadFor(goalId).reply;if(reply)replies.push(reply);
   kids(goalId).filter(Boolean).forEach(child=>visit(child.id));
  };
  visit(id);return replies.slice(-3).join(' ');
 };
 const historyMarkup=roots.filter(root=>root.id!==graph.currentRootId).map(root=>`<details><summary>${esc(root.name)}</summary><p class="relation-help">${esc(lastResponse(root.id)||'No AI notes yet.')}</p><button data-root="${esc(root.id)}">Focus this goal</button></details>`).join('');
 const currentMarkup=goal?`<section class="achieve-card">
  <h3>Working on: ${esc(goal.name)}</h3>
  <p class="relation-help">Select a node in the tree to ask about that step.</p>
  <div class="achieve-conversation" aria-live="polite">${thread.messages.slice(-8).map(message=>`<p class="${message.role==='user'?'user':''}">${esc(message.text)}</p>`).join('')}</div>
  <form id="achieve-ask-form" class="achieve-row"><input id="achieve-request" placeholder="Ask about this goal or add a constraint" aria-label="Question or constraint"><button type="submit"${thread.busy?' disabled':''}>Ask for a plan</button></form>
  <div class="achieve-row"><button data-action="more"${thread.busy?' disabled':''}>Generate more ideas</button><button data-action="turn-task">Turn leaf actions into tasks</button></div>
  ${thread.busy?'<p role="status">Thinking…</p>':''}${thread.error?`<p role="alert">${esc(thread.error)}</p>`:''}
  <div class="achieve-ideas">${thread.suggestions.map((idea,index)=>`<label><input type="checkbox" data-idea="${index}"${thread.selected.includes(index)?' checked':''}> ${esc(idea)}</label>`).join('')}</div>
  ${thread.suggestions.length?`<div class="achieve-row"><button data-action="add-selected">Add selected subgoals</button><button data-action="dismiss">Dismiss ideas</button></div>`:''}
  <form id="achieve-manual-form" class="achieve-row"><input id="achieve-manual" placeholder="Add a subgoal yourself" aria-label="Manual subgoal"><button type="submit">Add subgoal</button></form>
  <p class="achieve-notice" role="status">${esc(achieveView.dataset.notice||'')}</p>
 </section>`:'<p class="empty-tree">Add a goal above to begin.</p>';
 achieveView.innerHTML=`<div class="achieve-heading"><h2>How to Achieve a Goal?</h2>${roots.length?'<button data-action="new-root">+ Add another goal</button>':''}</div>
 <p class="relation-help">Start with an outcome, then build smaller steps. AI ideas are optional: choose which ones belong in your tree.</p>
 <form id="achieve-root-form" class="achieve-form"${roots.length?' hidden':''}><input id="achieve-root-input" placeholder="What goal do you want to achieve?" aria-label="Goal to achieve"><button type="submit">${roots.length?'Add goal':'Start goal'}</button></form>
 ${roots.length?`<div class="achieve-history"><b>Your goal paths</b>${historyMarkup}</div>`:''}
 <p class="achieve-current">Current goal path: <b>${esc(activeRoot?.name||'')}</b></p>
 ${currentMarkup}`;
}
async function requestIdeas(id,request=''){
 const thread=threadFor(id);if(thread.busy)return;
 thread.busy=true;thread.error='';thread.notice='';
 if(request)thread.messages.push({role:'user',text:request});
 saveAppState();renderAchieve();
 try{
  const response=await fetch('/api/walk',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({mode:'achieve',goal_id:id,request,chat:thread.messages.slice(-10),
    already_suggested:[...thread.seen,...appState.tasks.map(task=>task.title),...appState.review.goals.map(goal=>goal.name)],
    links:achieveState().links,goals:achieveState().goals.map(goal=>({id:goal.id,name:goal.name}))}),
   signal:AbortSignal.timeout(60000)});
  if(response.status===404)throw Error('The server is out of date. Restart server.py and try again.');
  const result=await response.json();if(!response.ok)throw Error(result.error||`The server returned ${response.status}.`);
  thread.reply=result.reply;thread.messages.push({role:'ai',text:result.reply});
  thread.suggestions=result.subgoals;thread.selected=[];
  thread.seen.push(...result.subgoals);
 }catch(error){
  thread.error=error.name==='TimeoutError'?'The AI took more than 60 seconds. Try again.':error.message;
 }finally{
  thread.busy=false;saveAppState();renderAchieve();
 }
}
function addSubgoals(parentId,names){
 const before=JSON.stringify(data),parent=get(parentId);
 if(!parent)return false;
 snap();
 parent.is_action=false;
 for(const name of names){
  const child=add(name,true),error=child?link(child,parent):'Could not create that subgoal.';
  if(error){history.pop();restoreData(before);alert(error);return false}
 }
 render();window.setGraphFocus(parentId);renderAchieve();
 return true;
}
function taskLeaves(rootId){
 const leaves=[],visited=new Set();
 const visit=id=>{
  if(visited.has(id))return;visited.add(id);
  const children=kids(id).filter(Boolean);
  if(!children.length){const goal=get(id);if(goal)leaves.push(goal);return}
  children.forEach(child=>visit(child.id));
 };
 visit(rootId);return leaves;
}
achieveView.addEventListener('submit',event=>{
 event.preventDefault();
 if(event.target.id==='achieve-root-form'){
  const input=achieveView.querySelector('#achieve-root-input'),name=input.value.trim();if(!name)return;
  snap();const goal=add(name,true);const graph=achieveState();
  graph.roots.push(goal.id);graph.currentRootId=goal.id;graph.currentGoalId=goal.id;
  input.value='';render();window.setGraphFocus(goal.id);renderAchieve();
 }else if(event.target.id==='achieve-ask-form'){
  const input=achieveView.querySelector('#achieve-request'),request=input.value.trim(),goal=currentGoal();if(!goal)return;
  input.value='';requestIdeas(goal.id,request);
 }else if(event.target.id==='achieve-manual-form'){
  const input=achieveView.querySelector('#achieve-manual'),name=input.value.trim(),goal=currentGoal();if(!name||!goal)return;
  input.value='';addSubgoals(goal.id,[name]);
 }
});
achieveView.addEventListener('change',event=>{
 const input=event.target.closest('[data-idea]');if(!input)return;
 const thread=threadFor(achieveState().currentGoalId),index=+input.dataset.idea;
 thread.selected=input.checked?[...new Set([...thread.selected,index])]:thread.selected.filter(item=>item!==index);
 saveAppState();
});
achieveView.addEventListener('click',event=>{
 const button=event.target.closest('button[data-action],button[data-root]');if(!button)return;
 const action=button.dataset.action,graph=achieveState(),goal=currentGoal();
 if(button.dataset.root){graph.currentRootId=button.dataset.root;graph.currentGoalId=button.dataset.root;saveAppState();window.setGraphFocus(button.dataset.root);renderAchieve()}
 else if(action==='new-root'){
  const form=achieveView.querySelector('#achieve-root-form');form.hidden=false;form.querySelector('input').focus();
 }
 else if(action==='more'&&goal)requestIdeas(goal.id,'');
 else if(action==='dismiss'&&goal){const thread=threadFor(goal.id);thread.suggestions=[];thread.selected=[];saveAppState();renderAchieve()}
 else if(action==='add-selected'&&goal){
  const thread=threadFor(goal.id),names=thread.suggestions.filter((_,index)=>thread.selected.includes(index));
  if(!names.length){achieveView.dataset.notice='Select at least one idea to add.';renderAchieve();return}
  if(!addSubgoals(goal.id,names))return;
  thread.suggestions=thread.suggestions.filter((_,index)=>!thread.selected.includes(index));thread.selected=[];saveAppState();renderAchieve();
 }
 else if(action==='turn-task'&&graph.currentRootId){
  const leaves=taskLeaves(graph.currentRootId),root=get(graph.currentRootId);
  leaves.forEach(leaf=>window.addTask(leaf.name,[{module:'achieve',goalId:leaf.id}]));
  achieveView.dataset.notice=`Sent ${leaves.length} leaf action${leaves.length===1?'':'s'} from "${root.name}" to Tasks. Matching task names were combined.`;
   saveAppState();window.renderGraph();renderAchieve();
 }
});
document.addEventListener('goalselected',event=>{
 if(event.detail.module==='achieve'&&event.detail.id)setCurrentGoal(event.detail.id);
});
document.addEventListener('graphchange',event=>{if(event.detail.module==='achieve')renderAchieve()});
document.addEventListener('modulechange',event=>{if(event.detail.module==='achieve')renderAchieve()});

const reviewAssistant=document.createElement('section');
reviewAssistant.id='review-assistant';
reviewAssistant.className='review-assistant';
$('#review-view').append(reviewAssistant);
const reviewThreadFor=id=>{
 const sessions=appState.review.sessions??=( {});
 return sessions[id]??=( {messages:[],seen:[],suggestions:[],selected:[],reply:'',busy:false,error:''} );
};
function renderReviewAssistant(){
 const graph=appState.review;
 const goals=graph.goals||[];
 let selected=goals.find(goal=>goal.id===graph.currentGoalId)||goals[0];
 if(selected&&!graph.currentGoalId)graph.currentGoalId=selected.id;
 if(!selected){reviewAssistant.innerHTML='<h3>Explore alternatives</h3><p class="relation-help">Add or import a goal to ask for alternative steps.</p>';return}
 const thread=reviewThreadFor(selected.id);
 reviewAssistant.innerHTML=`<h3>Explore alternatives with AI</h3>
  <p class="relation-help">These ideas are added beneath the selected review goal only when you choose them.</p>
  <div class="achieve-row"><label for="review-ai-goal">Goal</label><select id="review-ai-goal">${goals.map(goal=>`<option value="${esc(goal.id)}"${goal.id===selected.id?' selected':''}>${esc(goal.name)}</option>`).join('')}</select></div>
  <div class="achieve-conversation" aria-live="polite">${thread.messages.slice(-6).map(message=>`<p class="${message.role==='user'?'user':''}">${esc(message.text)}</p>`).join('')}</div>
  <form id="review-ai-form" class="achieve-row"><input id="review-ai-request" placeholder="Ask for a different route or alternative"><button type="submit"${thread.busy?' disabled':''}>Suggest alternatives</button></form>
  <div class="achieve-row"><button data-review-action="more"${thread.busy?' disabled':''}>Generate more</button></div>
  ${thread.busy?'<p role="status">Thinking…</p>':''}${thread.error?`<p role="alert">${esc(thread.error)}</p>`:''}
  <div class="achieve-ideas">${thread.suggestions.map((idea,index)=>`<label><input type="checkbox" data-review-idea="${index}"${thread.selected.includes(index)?' checked':''}> ${esc(idea)}</label>`).join('')}</div>
  ${thread.suggestions.length?`<div class="achieve-row"><button data-review-action="add">Add selected steps</button><button data-review-action="dismiss">Dismiss ideas</button></div>`:''}`;
}
async function requestReviewIdeas(id,request=''){
 const thread=reviewThreadFor(id);if(thread.busy)return;
 thread.busy=true;thread.error='';
 if(request)thread.messages.push({role:'user',text:request});
 saveAppState();renderReviewAssistant();
 try{
  const response=await fetch('/api/walk',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({mode:'review',goal_id:id,request,chat:thread.messages.slice(-10),
    already_suggested:[...thread.seen,...appState.tasks.map(task=>task.title),...appState.achieve.goals.map(goal=>goal.name)],
    links:appState.review.links,goals:appState.review.goals.map(goal=>({id:goal.id,name:goal.name}))}),
   signal:AbortSignal.timeout(60000)});
  if(response.status===404)throw Error('The server is out of date. Restart server.py and try again.');
  const result=await response.json();if(!response.ok)throw Error(result.error||`The server returned ${response.status}.`);
  thread.reply=result.reply;thread.messages.push({role:'ai',text:result.reply});
  thread.suggestions=result.subgoals;thread.selected=[];thread.seen.push(...result.subgoals);
 }catch(error){thread.error=error.name==='TimeoutError'?'The AI took more than 60 seconds. Try again.':error.message}
 finally{thread.busy=false;saveAppState();renderReviewAssistant()}
}
function addReviewSuggestions(id,names){
 const before=JSON.stringify(data),parent=get(id);if(!parent)return false;
 snap();
 parent.is_action=false;
 for(const name of names){
  const child=add(name),error=child?link(child,parent):'Could not create that subgoal.';
  if(error){restoreData(before);history.pop();alert(error);return false}
 }
 render();renderReviewAssistant();
 return true;
}
reviewAssistant.addEventListener('submit',event=>{
 if(event.target.id!=='review-ai-form')return;
 event.preventDefault();
 const id=appState.review.currentGoalId,input=reviewAssistant.querySelector('#review-ai-request'),request=input.value.trim();
 if(!id)return;input.value='';requestReviewIdeas(id,request);
});
reviewAssistant.addEventListener('change',event=>{
 const select=event.target.closest('#review-ai-goal');
 if(select){appState.review.currentGoalId=select.value;saveAppState();window.setGraphFocus(select.value);renderReviewAssistant();return}
 const input=event.target.closest('[data-review-idea]');if(!input)return;
 const thread=reviewThreadFor(appState.review.currentGoalId),index=+input.dataset.reviewIdea;
 thread.selected=input.checked?[...new Set([...thread.selected,index])]:thread.selected.filter(item=>item!==index);
 saveAppState();
});
reviewAssistant.addEventListener('click',event=>{
 const action=event.target.closest('[data-review-action]')?.dataset.reviewAction;
 const id=appState.review.currentGoalId;if(!action||!id)return;
 const thread=reviewThreadFor(id);
 if(action==='more')requestReviewIdeas(id,'');
 else if(action==='dismiss'){thread.suggestions=[];thread.selected=[];saveAppState();renderReviewAssistant()}
 else if(action==='add'){
  const names=thread.suggestions.filter((_,index)=>thread.selected.includes(index));
  if(!names.length){thread.error='Select at least one idea to add.';renderReviewAssistant();return}
  if(!addReviewSuggestions(id,names))return;
  thread.suggestions=thread.suggestions.filter((_,index)=>!thread.selected.includes(index));
  thread.selected=[];saveAppState();renderReviewAssistant();
 }
});
document.addEventListener('goalselected',event=>{
 if(event.detail.module==='review'&&event.detail.id){appState.review.currentGoalId=event.detail.id;saveAppState();renderReviewAssistant()}
});
document.addEventListener('graphchange',event=>{if(event.detail.module==='review')renderReviewAssistant()});
document.addEventListener('modulechange',event=>{if(event.detail.module==='review')renderReviewAssistant()});
renderAchieve();
showModule('achieve');
