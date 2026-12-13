const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), clone=x=>JSON.parse(JSON.stringify(x)), uid=()=>crypto.randomUUID();
let page='home',selected=0,filter='',query='',user='',db,data,writeQueue=Promise.resolve(),storageError=false;
function fresh(){return {plans:clone(originalPlans),sessions:[],body:[],schedule:[],courses:[],intakeLog:[],active:null,rest:90,end:0,lastBackup:0}}
function openDB(){return new Promise((resolve,reject)=>{let r=indexedDB.open('forge-personal',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function readDB(){return new Promise((resolve,reject)=>{let r=db.transaction('state').objectStore('state').get('main');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function save(){let snapshot=clone(data);writeQueue=writeQueue.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{let t=db.transaction('state','readwrite');t.objectStore('state').put(snapshot,'main');t.oncomplete=()=>{storageError=false;resolve()};t.onabort=t.onerror=()=>reject(t.error)}));writeQueue.catch(()=>{storageError=true;let el=$('storageStatus');if(el)el.textContent='Ошибка сохранения — экспортируйте данные';else alert('Ошибка сохранения. Экспортируйте данные.')});return writeQueue}
async function boot(){try{db=await openDB();data=await readDB();if(!data){let old=localStorage.getItem('forge2:'+(localStorage.getItem('forge_user')||'guest'));data=old?{...fresh(),...JSON.parse(old)}:fresh();}const legacy=data.courses===undefined;data.courses??=[];data.intakeLog??=[];if(collectExercises(data)||legacy)await save();render();if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{})}catch(e){$('app').textContent='Не удалось открыть локальную базу. Не очищайте данные браузера. '+e.message}}
const navs=[['home','⌂','Главная'],['plans','▤','Планы'],['work','＋','Тренировка'],['calendar','▦','Календарь'],['intake','◷','Приём'],['progress','↗','Прогресс']];function go(p){if(p==='calendar'||p==='intake'){knownDay=viewed=day();showMonth=showCourses=false}page=p;render();window.scrollTo(0,0)}function render(){ $('who').textContent='Настройки';$('nav').innerHTML=navs.map(([p,i,n])=>`<button class="${page===p?'active':''}" onclick="go('${p}')"><b>${i}</b>${n}</button>`).join('');$('app').innerHTML=({home,plans,work,calendar,intake,progress,profile,lib,history}[page])();tick();updateReminder()}
const btn=(s,fn,cls='')=>`<button class="${cls}" onclick="${fn}">${s}</button>`, card=s=>`<article>${s}</article>`, heading=(a,b='')=>`<h1>${a}</h1><p>${b}</p>`;
function home(){return (Date.now()-(data.lastBackup||0)>604800000?card('Рекомендуется сделать резервную копию. '+btn('Экспорт','exportData()')):'')+heading('Твой FORGE','Тренируйся. Записывай. Прогрессируй.')+card(`<small>СЕГОДНЯ · ${esc(day())}</small><h2>${data.active?'Тренировка в процессе':'Выбери тренировку'}</h2>${planSelect()}${btn(data.active?'Продолжить':'Начать тренировку','start()','primary full')}`)+`<div class="row">${card('<small>Тренировок</small><div class="big lime">'+data.sessions.length+'</div>')}${card('<small>Вес тела</small><div class="big lime">'+esc(data.body.at(-1)?.weight||'—')+'</div>')}</div>`+btn('Библиотека упражнений',"go('lib')",'full')+btn('История тренировок',"go('history')",'full')}
function planSelect(){return `<select onchange="selected=+this.value">${data.plans.map((p,i)=>`<option value="${i}" ${i===selected?'selected':''}>${esc(p.name)}</option>`).join('')}</select>`}
const personalGroup='Мои упражнения'
const standardNames=new Set(library.map(e=>e.name))
function collectExercises(state){
  const names=new Set(state.customExercises)
  for(const plan of state.plans)for(const [name] of plan.items)names.add(name)
  for(const session of state.sessions)for(const e of session.exercises)names.add(e.name)
  for(const e of state.active?.exercises??[])names.add(e.name)
  const custom=[...names].filter(name=>name.trim()&&!standardNames.has(name))
  const changed=JSON.stringify(custom)!==JSON.stringify(state.customExercises)
  state.customExercises=custom
  return changed
}
function options(name){
  const option=n=>`<option value="${esc(n)}" ${n===name?'selected':''}>${esc(n)}</option>`
  const custom=data.customExercises
  const current=name!==undefined&&!custom.includes(name)&&!standardNames.has(name)?option(name):''
  return current+(custom.length?`<optgroup label="${personalGroup}">${custom.map(option).join('')}</optgroup>`:'')+
    `<optgroup label="Библиотека">${library.map(e=>option(e.name)).join('')}</optgroup>`
}
function addFromLibrary(i,name){
  if(!name)return
  data.plans[i].items.push([name,3,'10'])
  save()
  render()
}
function editButton(i,j){
  return `<button aria-label="Изменить имя упражнения" title="Изменить имя" style="flex:0 0 44px;height:44px" class="lime" onclick="editExerciseName(${i},${j})">
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 16 17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1zM15 5l4 4"/></svg>
  </button>`
}
function editExerciseName(i,j){
  const items=data.plans[i].items, item=items[j]
  const name=prompt('Название упражнения',item?.[0]??'')?.trim()
  if(name===undefined || name===item?.[0])return
  if(!name)return alert('Введите название упражнения')
  if(item)item[0]=name
  else items.push([name,3,'10'])
  if(!standardNames.has(name)&&!data.customExercises.includes(name))data.customExercises.push(name)
  save()
  render()
}
function plans(){return heading('Мои программы','Настрой упражнения и количество подходов')+btn('+ Новый план',"data.plans.push({name:'Новый план',items:[]});save();render()",'primary full')+data.plans.map((p,i)=>card(`<input value="${esc(p.name)}" onchange="data.plans[${i}].name=this.value;save()">${p.items.map((e,j)=>`<div><div class="row"><select aria-label="Выбрать упражнение" onchange="data.plans[${i}].items[${j}][0]=this.value;save()">${options(e[0])}</select>${editButton(i,j)}</div><div class="row"><label>Подходы<input type="number" min="1" max="30" value="${esc(e[1])}" onchange="data.plans[${i}].items[${j}][1]=Math.max(1,Math.min(30,+this.value||1));save()"></label><label>Повторы<input value="${esc(e[2])}" onchange="data.plans[${i}].items[${j}][2]=this.value;save()"></label>${btn('Удалить',`data.plans[${i}].items.splice(${j},1);save();render()`,'danger')}</div></div>`).join('')}${btn('+ Своё упражнение',`editExerciseName(${i})`,'primary')} <select aria-label="Добавить из библиотеки" onchange="addFromLibrary(${i},this.value)"><option value="">+ Из библиотеки</option>${options()}</select> ${btn('Удалить план',`if(confirm('Удалить план?')){data.plans.splice(${i},1);selected=0;save();render()}`,'danger')}`)).join('')}
function lib(){
  return heading('Упражнения',library.length+' упражнений с техникой')+
    `<input placeholder="Поиск" value="${esc(query)}" oninput="query=this.value;drawLibrary()">
    <select aria-label="Группа упражнений" onchange="filter=this.value;drawLibrary()">
      <option value="">Все группы</option>
      ${[personalGroup,...Object.keys(groups)].map(g=>`<option ${g===filter?'selected':''}>${esc(g)}</option>`).join('')}
    </select><div id="results">${libraryCards()}</div>`
}
function drawLibrary(){$('results').innerHTML=libraryCards()}
function libraryCards(){
  const matches=name=>name.toLowerCase().includes(query.trim().toLowerCase())
  const mine=data.customExercises.filter(matches)
  const section=(!filter||filter===personalGroup)?card(`<h2 class="lime">${personalGroup} · ${mine.length}</h2>`+
    (mine.length?mine.map(n=>`<p style="overflow-wrap:anywhere">${esc(n)}</p>`).join(''):
      `<p>${query.trim()?'Ничего не найдено':'В плане нажмите «+ Своё упражнение», чтобы добавить его сюда.'}</p>`)):''
  return section+library.filter(e=>(!filter||e.group===filter)&&matches(e.name))
    .map(e=>card(`<small class="lime">${esc(e.group)}</small><h2>${esc(e.name)}</h2><p>${esc(e.how)}</p>`)).join('')
}
function last(name){for(let s of [...data.sessions].reverse()){let e=s.exercises.find(e=>e.name===name);let r=e?.sets.filter(r=>r.done&&r.type!=='warm').at(-1);if(r)return r}return {weight:data.previous?.[name]||'',reps:''}}
function start(){if(!data.active){let p=data.plans[selected];if(!p?.items.length)return alert('Добавьте упражнения в план');data.active={name:p.name,date:new Date().toISOString(),exercises:p.items.map(e=>({name:e[0],target:e[2],sets:Array.from({length:e[1]},()=>({...last(e[0]),done:false,type:'work'}))}))};save()}go('work')}
function work(){let a=data.active;if(!a)return heading('Тренировка')+planSelect()+btn('Начать','start()','primary full');return heading(esc(a.name),'Подходы сохраняются автоматически')+`<div id="timer"><div class="big lime" id="clock"></div><div class="row">${[60,90,120,180].map(t=>btn(t+'с',`data.rest=${t};data.end=Date.now()+${t}*1000;save();tick()`)).join('')}${btn('Стоп','data.end=0;save();tick()')}</div></div>`+a.exercises.map((e,i)=>card(`<h2>${esc(e.name)}</h2><small>Цель: ${esc(e.target)} · Предыдущий: ${esc(last(e.name).weight)} кг × ${esc(last(e.name).reps)}</small><details><summary>Техника</summary>${esc(library.find(x=>x.name===e.name)?.how||'')}</details><div class="set"><small>№</small><small>Тип</small><small>кг</small><small>Повт.</small><small>✓</small></div>${e.sets.map((r,j)=>`<div class="set"><button onclick="removeSet(${i},${j})">${j+1}</button><select onchange="edit(${i},${j},'type',this.value)"><option value="work" ${r.type!=='warm'?'selected':''}>Р</option><option value="warm" ${r.type==='warm'?'selected':''}>Рз</option></select><input type="number" min="0" step="0.25" value="${esc(r.weight)}" oninput="edit(${i},${j},'weight',this.value)"><input type="number" min="0" value="${esc(r.reps)}" oninput="edit(${i},${j},'reps',this.value)"><input type="checkbox" ${r.done?'checked':''} onchange="edit(${i},${j},'done',this.checked)"></div>`).join('')}${btn('+ Рабочий',`addSet(${i},'work')`)} ${btn('+ Разминка',`addSet(${i},'warm')`)}`)).join('')+btn('Завершить тренировку','finish()','primary full')+btn('Отменить тренировку',"if(confirm('Удалить текущую тренировку?')){data.active=null;data.end=0;save();go('home')}",'danger full')}
function edit(i,j,k,v){let r=data.active.exercises[i].sets[j];r[k]=v;if(k==='done'&&v){if(!(Number(r.reps)>0)||r.weight===''||Number(r.weight)<0){r.done=false;alert('Введите вес и повторы');render();return}data.end=Date.now()+data.rest*1000}save();tick()}function addSet(i,type){data.active.exercises[i].sets.push({...last(data.active.exercises[i].name),done:false,type});save();render()}function removeSet(i,j){if(confirm('Удалить подход?')){data.active.exercises[i].sets.splice(j,1);save();render()}}function finish(){if(!data.active.exercises.some(e=>e.sets.some(r=>r.done)))return alert('Отметьте хотя бы один подход');data.sessions.push({...data.active,date:new Date().toISOString()});data.active=null;data.end=0;save();go('history')}function tick(){let el=$('clock');if(!el)return;let n=Math.max(0,Math.ceil((data.end-Date.now())/1000));el.textContent=data.end?`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`:'Отдых · '+data.rest+'с';if(data.end&&n===0){data.end=0;save();navigator.vibrate?.(250)}}setInterval(tick,500);
function history(){return heading('История')+data.sessions.slice().reverse().map(s=>card(`<h2>${esc(s.name)}</h2><small>${new Date(s.date).toLocaleString('ru-RU')}</small>${s.exercises.map(e=>`<p>${esc(e.name)}<br>${e.sets.filter(r=>r.done).map(r=>`${esc(r.weight)} кг × ${esc(r.reps)} ${r.type==='warm'?'(разминка)':''}`).join(' · ')||'Не выполнено'}</p>`).join('')}`)).join('')}
function graph(values){if(!values.length)return '<p>Нет данных</p>';let lo=Math.min(...values),hi=Math.max(...values),pts=values.map((v,i)=>`${15+i*290/Math.max(1,values.length-1)},${95-(v-lo)*75/Math.max(1,hi-lo)}`);return `<svg viewBox="0 0 320 110" role="img" aria-label="График"><polyline points="${pts.join(' ')}" fill="none" stroke="#c5f36a" stroke-width="3"/>${pts.map(p=>`<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="4" fill="#c5f36a"/>`).join('')}</svg><small>Мин. ${lo.toFixed(1)} · Макс. ${hi.toFixed(1)}</small>`}
function progress(){let names=[...new Set(data.sessions.flatMap(s=>s.exercises.map(e=>e.name)))];return heading('Прогресс')+card('<h2>Тренировочный объём, кг</h2>'+graph(data.sessions.map(s=>s.exercises.reduce((a,e)=>a+e.sets.filter(r=>r.done&&r.type!=='warm').reduce((a,r)=>a+Number(r.weight)*Number(r.reps),0),0))))+card('<h2>Силовые показатели</h2>'+names.map(n=>{let vals=data.sessions.flatMap(s=>{let rows=s.exercises.filter(e=>e.name===n).flatMap(e=>e.sets.filter(r=>r.done&&r.type!=='warm'));return rows.length?[Math.max(...rows.map(r=>+r.weight))]:[]});return `<details><summary>${esc(n)} · рекорд ${vals.length?Math.max(...vals):'—'} кг</summary>${graph(vals)}</details>`}).join(''))+card('<h2>Вес и замеры</h2>'+['weight','waist','chest','hips','arm'].map((k,i)=>'<h3>'+['Вес','Талия','Грудь','Бёдра','Рука'][i]+'</h3>'+graph(data.body.filter(b=>b[k]).map(b=>+b[k]))).join('')+['weight','waist','chest','hips','arm'].map((k,i)=>`<label>${['Вес, кг','Талия, см','Грудь, см','Бёдра, см','Рука, см'][i]}<input id="${k}" type="number" min="0" step="0.1"></label>`).join('')+'<label>Фото прогресса<input id="photo" type="file" accept="image/*"></label>'+btn('Сохранить замеры','bodySave()','primary full'))+data.body.slice().reverse().map(b=>card(`<small>${esc(b.date)}</small><p>${['weight','waist','chest','hips','arm'].map((k,i)=>b[k]?`${['Вес','Талия','Грудь','Бёдра','Рука'][i]}: ${esc(b[k])}`:'').filter(Boolean).join(' · ')}</p>${b.photo&&/^data:image\/(jpeg|png|webp);base64,/.test(b.photo)?`<img src="${esc(b.photo)}">`:''}`)).join('')}
async function bodySave(){let b={date:day()};for(let k of ['weight','waist','chest','hips','arm'])if(+$(k).value>0)b[k]=+$(k).value;let f=$('photo').files[0];if(f){try{let im=await createImageBitmap(f),c=document.createElement('canvas'),scale=Math.min(1,800/Math.max(im.width,im.height));c.width=im.width*scale;c.height=im.height*scale;c.getContext('2d').drawImage(im,0,0,c.width,c.height);b.photo=c.toDataURL('image/jpeg',.65)}catch{return alert('Не удалось прочитать фото')}}if(Object.keys(b).length===1)return;data.body.push(b);save();render()}
function profile(){return heading('FORGE Personal','v6 · Данные остаются на этом устройстве')+card('<h2>Локальное хранилище</h2><p id="storageStatus">'+(storageError?'Ошибка сохранения':'IndexedDB · без аккаунта')+'</p>'+btn('Запросить постоянное хранение','persistStorage()'))+card('<h2>Резервная копия</h2><p>Сохраните файл в iCloud Drive через меню «Поделиться» или приложение «Файлы». Экспорт включает фотографии, текущую тренировку, графики и историю приёма.</p><p>Последний экспорт: '+(data.lastBackup?new Date(data.lastBackup).toLocaleString('ru'):'ещё не выполнен')+'</p>'+btn('Экспорт JSON','exportData()','primary full')+'<label>Восстановить копию<input type="file" accept="application/json,.json" onchange="importData(this.files[0])"></label>')+card('<h2>Установка на iPhone</h2><p>Safari → Поделиться → На экран «Домой». Не удаляйте приложение без резервной копии.</p>')}
async function persistStorage(){let ok=await navigator.storage?.persist?.();alert(ok?'Постоянное хранение разрешено':'Браузер не гарантирует постоянное хранение. Делайте копии.')}
async function exportData(){let stamp=Date.now(),payload={...data,lastBackup:stamp},file=new File([JSON.stringify(payload)],'forge-backup-'+day()+'.json',{type:'application/json'});try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]})}else{let a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}data.lastBackup=stamp;await save();if(page==='profile')render()}catch(e){if(e.name!=='AbortError')alert('Экспорт не завершён')}}
function valid(d){return d&&validIntake(d)&&(d.customExercises===undefined||(Array.isArray(d.customExercises)&&d.customExercises.every(n=>typeof n==='string')))&&['plans','sessions','body','schedule'].every(k=>Array.isArray(d[k]))&&d.plans.every(p=>typeof p.name==='string'&&Array.isArray(p.items)&&p.items.every(e=>Array.isArray(e)&&typeof e[0]==='string'&&Number.isInteger(+e[1])&&+e[1]>0&&+e[1]<=30))&&[...d.sessions,...(d.active?[d.active]:[])].every(s=>typeof s.name==='string'&&Array.isArray(s.exercises)&&s.exercises.every(e=>typeof e.name==='string'&&Array.isArray(e.sets)&&e.sets.every(r=>r&&typeof r==='object')))&&d.body.every(b=>b&&typeof b.date==='string')&&d.schedule.every(b=>b&&typeof b.date==='string'&&typeof b.name==='string')}
async function importData(f){if(!f)return;try{let d=JSON.parse(await f.text());if(!valid(d))throw Error('Неверная структура');if(confirm('Заменить текущие данные? Сначала рекомендуется экспортировать их.')){let old=data;data={...fresh(),...d};collectExercises(data);try{await save()}catch(e){data=old;throw e}selected=0;render()}}catch(e){alert('Импорт не выполнен: '+e.message)}}
boot();
async function reloadForge(){
  try{await writeQueue}catch{return alert('Не удалось сохранить данные. Сделайте резервную копию.')}
  location.reload()
}
if('serviceWorker' in navigator){
  let controlled=!!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(controlled)$('refreshApp').hidden=false
    controlled=true
  })
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden)reg.update().catch(()=>{})
    })
  }).catch(()=>{})
}
