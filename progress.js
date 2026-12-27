const taskView=document.createElement('div');
taskView.id='tasks-view';
taskView.className='module-view';
taskView.hidden=true;
$('main').append(taskView);

document.head.insertAdjacentHTML('beforeend',`<style>
#tasks-view{background:linear-gradient(135deg,#080b16a8,#0d1020a1);border:1px solid #ffffff1c;border-radius:16px;padding:18px;min-height:calc(100vh - 52px);backdrop-filter:blur(12px)}
.task-form{display:flex;gap:8px;margin:14px 0}
.task-form input{flex:1;min-width:0}
.task-list{list-style:none;padding:0;margin:14px 0}
.task-item{display:flex;align-items:center;gap:10px;padding:12px;margin:7px 0;border:1px solid #ffffff1c;border-radius:11px;background:#ffffff0b}
.task-item input{width:auto;accent-color:#607cff}
.task-item label{display:flex;align-items:center;gap:10px;flex:1;min-width:0;overflow-wrap:anywhere}
.task-title{min-width:0}
.task-item.done .task-name{text-decoration:line-through;color:#9ca5bd}
.task-source{display:block;color:#9ca9cd;font-size:11px;margin-top:4px}
.task-summary{color:#aeb6cf;font-size:13px}
.task-error{color:#ffb7b7;min-height:18px}
</style>`);

const taskKey=title=>String(title||'').toLocaleLowerCase().replace(/\s+/g,' ').trim();
function updateSourceProgress(task){
 (task.sourceRefs||[]).forEach(ref=>{
  const graph=ref.module==='achieve'?appState.achieve:ref.module==='review'?appState.review:null;
  const goal=graph?.goals.find(item=>item.id===ref.goalId);if(!goal)return;
  if(goal.repeat)goal.done=task.done?completionPeriod(goal):'';
  else goal.progress=task.done?100:0;
 });
}
function addTask(title,sourceRefs=[]){
 const clean=String(title||'').trim();if(!clean)return null;
 const key=taskKey(clean);let task=appState.tasks.find(item=>taskKey(item.title)===key);
 const refs=Array.isArray(sourceRefs)?sourceRefs:[];
 if(!task){
  let n=appState.tasks.length+1,id='t'+n;
  while(appState.tasks.some(item=>item.id===id))id='t'+(++n);
  task={id,title:clean,done:false,sourceRefs:[]};appState.tasks.push(task);
 }
 task.sourceRefs=Array.isArray(task.sourceRefs)?task.sourceRefs:[];
 refs.forEach(ref=>{
  if(ref&&(ref.module==='achieve'||ref.module==='review')&&ref.goalId&&!task.sourceRefs.some(existing=>existing.module===ref.module&&existing.goalId===ref.goalId))
   task.sourceRefs.push({module:ref.module,goalId:ref.goalId});
 });
 updateSourceProgress(task);
 saveAppState();renderTasks();
 return task;
}
window.addTask=addTask;
function sourceName(ref){
 const graph=ref.module==='achieve'?appState.achieve:ref.module==='review'?appState.review:null;
 const name=graph?.goals.find(goal=>goal.id===ref.goalId)?.name||'A saved goal';
 return `${ref.module==='achieve'?'Goal Plan':'Review'}: ${name}`;
}
function renderTasks(){
 const tasks=appState.tasks,open=tasks.filter(task=>!task.done).length;
 taskView.innerHTML=`<h2>Tasks</h2>
  <p class="relation-help">A simple list of actions you have chosen to track. Leaf actions from your goal paths can be added here.</p>
  <form id="task-form" class="task-form"><input id="task-name" placeholder="Add a task" aria-label="New task"><button type="submit">Add task</button></form>
  <p class="task-summary">${open} open · ${tasks.length-open} complete</p>
  <p class="task-error" id="task-error" role="status"></p>
  <ul class="task-list">${[...tasks].sort((a,b)=>Number(a.done)-Number(b.done)).map(task=>{
   const sources=(task.sourceRefs||[]).map(sourceName);
   return `<li class="task-item ${task.done?'done':''}">
    <label><input type="checkbox" data-task-done="${esc(task.id)}"${task.done?' checked':''}><span class="task-title"><span class="task-name">${esc(task.title)}</span>${sources.length?`<small class="task-source">From: ${sources.map(esc).join(', ')}</small>`:''}</span></label>
    <button data-task-delete="${esc(task.id)}" aria-label="Delete ${esc(task.title)}">×</button>
   </li>`;
  }).join('')||'<li class="relation-help">No tasks yet. Add one here or send leaf actions from How to Achieve a Goal.</li>'}</ul>`;
}
taskView.addEventListener('submit',event=>{
 if(event.target.id!=='task-form')return;
 event.preventDefault();
 const input=taskView.querySelector('#task-name');
 if(!input.value.trim())return;
 const before=appState.tasks.length,task=addTask(input.value);
 input.value='';
 const error=taskView.querySelector('#task-error');
 if(appState.tasks.length===before&&task)error.textContent='That task already exists; it has been kept as one item.';
});
taskView.addEventListener('change',event=>{
 const input=event.target.closest('[data-task-done]');if(!input)return;
 const task=appState.tasks.find(item=>item.id===input.dataset.taskDone);if(!task)return;
 task.done=input.checked;updateSourceProgress(task);saveAppState();renderTasks();
});
taskView.addEventListener('click',event=>{
 const button=event.target.closest('[data-task-delete]');if(!button)return;
 appState.tasks=appState.tasks.filter(task=>task.id!==button.dataset.taskDelete);
 saveAppState();renderTasks();
});
document.addEventListener('modulechange',event=>{if(event.detail.module==='tasks')renderTasks()});
document.addEventListener('graphchange',event=>{if(event.detail.module==='tasks')renderTasks()});
renderTasks();
