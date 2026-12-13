const categories=['БАДы','Витамины','Спортивное питание','Фармакология','Другое']
const units=['мг','г','мкг','мл','МЕ','таблетки','капсулы']
const patterns={daily:'Ежедневно',week:'По дням недели',interval:'Каждые N дней',once:'Разово'}
const clockTime=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())}
const isTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
const isDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&localDay(localDate(d))===d
const nonempty=s=>typeof s==='string'&&!!s.trim()
function validIntake(d){
  if(d.courses===undefined&&d.intakeLog===undefined)return true
  const strings=r=>nonempty(r.name)&&nonempty(r.amount)&&nonempty(r.unit)&&categories.includes(r.category)&&typeof r.notes==='string'
  const ids=new Set()
  return Array.isArray(d.courses)&&Array.isArray(d.intakeLog)&&d.courses.every(c=>{
    if(!c||!nonempty(c.id)||ids.has(c.id))return false
    ids.add(c.id)
    return Array.isArray(c.versions)&&c.versions.length&&c.versions.every(v=>v&&strings(v)&&isDate(v.from)&&isDate(v.start)&&
      (!v.end||(isDate(v.end)&&v.end>=v.start))&&Object.keys(patterns).includes(v.pattern)&&
      Array.isArray(v.times)&&v.times.length&&v.times.every(isTime)&&new Set(v.times).size===v.times.length&&
      Array.isArray(v.days)&&v.days.every(n=>Number.isInteger(n)&&n>=0&&n<7)&&
      (v.pattern!=='week'||v.days.length)&&(v.pattern!=='interval'||(Number.isSafeInteger(v.interval)&&v.interval>0)))
  })&&d.intakeLog.every(r=>r&&ids.has(r.id)&&strings(r)&&isDate(r.date)&&isTime(r.time)&&
    (r.status==='skipped'||(r.status==='taken'&&isTime(r.actual))))
}

// A version takes effect on a local calendar day. Completed entries keep their own snapshot.
function versionAt(c,date){
  return c.versions.findLast(v=>v.from<=date)
}
function scheduled(v,date){
  if(!v||v.paused||v.deleted||date<v.start||(v.end&&date>v.end))return false
  switch(v.pattern){
    case 'once':return date===v.start
    case 'week':return v.days.includes(weekday(date))
    case 'interval':return ((Date.parse(date)-Date.parse(v.start))/86400000)%v.interval===0
    default:return true
  }
}
function entries(date){
  const rows=data.intakeLog.filter(r=>r.date===date)
  for(const c of data.courses){
    const v=versionAt(c,date)
    if(!scheduled(v,date))continue
    const {name,amount,unit,category,notes}=v
    for(const time of v.times){
      if(!rows.some(r=>r.id===c.id&&r.time===time))
        rows.push({id:c.id,date,time,name,amount,unit,category,notes,status:'pending'})
    }
  }
  return rows.sort((a,b)=>a.time.localeCompare(b.time))
}
function changeCourse(i,patch){
  const c=data.courses[i], today=day()
  const next={...c.versions.at(-1),...patch,from:today}
  c.versions=c.versions.filter(v=>v.from<today)
  c.versions.push(next)
}
function manageCourse(i,action){
  if(action==='delete'&&!confirm('Удалить позицию из графика? Прошлые дни и отметки сохранятся.'))return
  changeCourse(i,action==='delete'?{deleted:true}:{paused:!data.courses[i].versions.at(-1).paused})
  save()
  render()
}
function markEntry(index,status){
  const row=entries(viewed)[index]
  if(!row||viewed>day())return
  let actual=''
  if(status==='taken'){
    actual=$('actual'+index).value
    if(!isTime(actual))return alert('Укажите фактическое время приёма')
    if(viewed===day()&&actual>clockTime())return alert('Фактическое время ещё не наступило')
  }
  data.intakeLog=data.intakeLog.filter(r=>r.id!==row.id||r.date!==viewed||r.time!==row.time)
  if(status!=='pending')data.intakeLog.push({...row,status,actual})
  save()
  render()
}
function updateReminder(){
  const el=$('reminder')
  if(!el||!data?.courses)return
  const now=clockTime()
  const due=entries(day()).filter(r=>r.status==='pending'&&r.time<=now)
  el.hidden=!due.length
  if(due.length)el.textContent=`Приём · ${due[0].time} · Без отметки: ${due.length}  ›`
}
function entryCard(r,i){
  const taken=r.status==='taken', skipped=r.status==='skipped'
  const status=taken?'Принято · '+r.actual:skipped?'Пропущено':'Ожидает приёма'
  const edit=`<label>Фактическое время<input id="actual${i}" type="time" value="${taken?r.actual:''}"></label>
    <div class="row">${btn(taken?'Сохранить время':'Принято',`markEntry(${i},'taken')`,'primary')}
    ${!taken?'':btn('Пропущено',`markEntry(${i},'skipped')`)}</div>
    ${taken||skipped?btn('Ожидает приёма',`markEntry(${i},'pending')`,'full'):''}`
  return card(`<div class="between"><strong class="slot">${r.time}</strong><small class="${taken?'lime':skipped?'danger':''}">${status}</small></div>
    <h2>${esc(r.name)}</h2><p>${esc(r.amount)} ${esc(r.unit)} · ${esc(r.category)}</p>
    ${r.notes?`<p class="notes">${esc(r.notes)}</p>`:''}
    ${viewed>day()?'':taken||skipped?`<details><summary>Изменить отметку</summary>${edit}</details>`:
      `<div class="row">${viewed===day()?btn('Принято',`takeNow(${i})`,'primary'):btn('Принято',`document.getElementById('edit${i}').open=true;document.getElementById('actual${i}').focus()`,'primary')}
      ${btn('Пропущено',`markEntry(${i},'skipped')`)}</div>
      <details id="edit${i}"><summary>Указать время</summary>${edit}</details>`}`)
}
function takeNow(i){
  if(viewed!==day())return syncDate()
  $('actual'+i).value=clockTime()
  markEntry(i,'taken')
}
function courseCard(c,i){
  const v=c.versions.at(-1)
  if(v.deleted)return ''
  const freq=v.pattern==='interval'?`Интервал в днях: ${v.interval}`:v.pattern==='week'?v.days.map(n=>weekdays[n]).join(', '):patterns[v.pattern]
  const end=v.pattern==='once'?v.start:v.end
  const state=v.paused?'На паузе':end&&end<day()?'Завершён':v.start>day()?'Запланирован':'В графике'
  return card(`<div class="between"><small>${esc(v.category)}</small><small class="lime">${state}</small></div>
    <h2>${esc(v.name)}</h2><p>${esc(v.amount)} ${esc(v.unit)} · ${freq}</p>
    <p>${v.times.join(' · ')}<br>${v.start}${v.pattern==='once'?'':' — '+(v.end||'бессрочно')}</p>
    <div class="row">${btn('Изменить',`openCourse(${i})`)}${btn(v.paused?'Продолжить':'Пауза',`manageCourse(${i},'pause')`)}</div>
    <div class="row">${btn('Дублировать',`openCourse(${i},true)`)}${btn('Удалить',`manageCourse(${i},'delete')`,'danger')}</div>`)
}
let showMonth=false, showCourses=false
function intake(){
  const rows=entries(viewed)
  const count=rows.filter(r=>r.status==='taken').length
  const skipped=rows.filter(r=>r.status==='skipped').length
  return `<section class="intake">${showCourses?'<h1>Приём</h1>':dateTitle('Приём')}
    <div class="row">${btn('Дневник','showCourses=false;render()',showCourses?'':'primary')}
    ${btn('Мои курсы','showCourses=true;render()',showCourses?'primary':'')}</div>
    ${showCourses?btn('+ Добавить позицию','openCourse()','primary full')+(data.courses.map(courseCard).join('')||'<p>Здесь появятся ваши курсы.</p>'):
      dateStrip()+btn(showMonth?'Скрыть календарь':'Открыть календарь','showMonth=!showMonth;render()','full')+
      (showMonth?card(monthGrid(d=>entries(d).length?'есть приёмы':'')):'')+
      (rows.length?card(`<div class="between"><b>Принято ${count} из ${rows.length}</b><span class="lime">${Math.round(100*count/rows.length)}%</span></div>
        <progress value="${count}" max="${rows.length}"></progress>
        <small>Ожидает: ${rows.length-count-skipped} · Пропущено: ${skipped}</small>`)+rows.map(entryCard).join(''):
        card('<p>На этот день приёмов нет.</p>'))+btn('+ Добавить позицию','openCourse()','primary full')}
    <p class="hint">Напоминания видны только в открытом FORGE. Фоновых уведомлений нет. Данные хранятся на устройстве и входят в резервную копию.</p></section>`
}

function timeField(value=''){
  return `<div class="timeRow"><input aria-label="Время приёма" type="time" name="time" required value="${value}">
    <button type="button" aria-label="Удалить время" onclick="if(this.parentNode.parentNode.childElementCount>1)this.parentNode.remove()">×</button></div>`
}
function patternFields(){
  const p=$('pattern').value
  $('weekly').hidden=p!=='week'
  $('interval').hidden=p!=='interval'
  $('spacing').disabled=p!=='interval'
  $('ending').hidden=p==='once'
  $('endDate').disabled=p==='once'
}
function openCourse(index=-1,duplicate=false){
  const v=data.courses[index]?.versions.at(-1)??{}
  const editing=index>=0&&!duplicate
  const choices=(list,value)=>list.map(n=>`<option ${value===n?'selected':''}>${esc(n)}</option>`).join('')
  const custom=v.unit&&!units.includes(v.unit)
  const start=duplicate?day():v.start||(showCourses?day():viewed)
  const dialog=$('courseDialog')
  dialog.innerHTML=`<form id="courseForm" method="dialog" autocomplete="off" spellcheck="false">
    <div class="between"><h2>${editing?'Редактировать':duplicate?'Копия позиции':'Новая позиция'}</h2>
      <button type="button" aria-label="Закрыть" onclick="$('courseDialog').close()">×</button></div>
    <label>Название<input name="title" required value="${esc(v.name)}"></label>
    <label>Категория<select name="category">${choices(categories,v.category)}</select></label>
    <div class="row"><label>Дозировка за приём<input required name="amount" inputmode="decimal" value="${esc(v.amount)}"></label>
    <label>Единица<select name="unit" required onchange="$('ownUnit').hidden=this.value!=='Своя';$('unitText').required=!$('ownUnit').hidden">
      <option value="">Выбрать</option>${choices([...units,'Своя'],custom?'Своя':v.unit)}</select></label></div>
    <label id="ownUnit" ${custom?'':'hidden'}>Своя единица<input id="unitText" name="unitText" ${custom?'required':''} value="${custom?esc(v.unit):''}"></label>
    <p>Время приёма</p><div id="times">${(v.times||['']).map(timeField).join('')}</div>
    <button type="button" class="lime full" onclick="$('times').insertAdjacentHTML('beforeend',timeField())">+ Ещё время</button>
    <label>Периодичность<select id="pattern" name="pattern" onchange="patternFields()">${Object.entries(patterns).map(([key,label])=>`<option value="${key}" ${v.pattern===key?'selected':''}>${label}</option>`).join('')}</select></label>
    <div id="weekly"><div class="week">${weekdays.map((w,n)=>`<label><input name="days" type="checkbox" value="${n}" ${v.days?.includes(n)?'checked':''}><span>${w}</span></label>`).join('')}</div></div>
    <label id="interval">Интервал в днях<input id="spacing" type="number" inputmode="numeric" min="1" required name="interval" value="${esc(v.interval||'')}"></label>
    <label>Дата начала<input name="start" type="date" required value="${start}"></label>
    <label id="ending">Дата окончания включительно · пусто для бессрочного курса<input id="endDate" name="end" type="date" value="${duplicate?'':esc(v.end)}"></label>
    <label>Личные заметки<textarea name="notes" rows="3">${esc(v.notes)}</textarea></label>
    ${editing?'<p class="hint">Изменения действуют с сегодняшнего дня. Прошлые дни и сделанные отметки сохранятся.</p>':''}
    <button class="primary full" type="submit">Сохранить</button></form>`
  patternFields()
  $('courseForm').onsubmit=e=>{
    e.preventDefault()
    const f=new FormData(e.target)
    const times=f.getAll('time').sort()
    const days=f.getAll('days').map(Number)
    const start=f.get('start'), end=f.get('end')||'', pattern=f.get('pattern')
    const name=f.get('title').trim(), amount=f.get('amount').trim()
    const unit=(f.get('unit')==='Своя'?f.get('unitText'):f.get('unit')).trim()
    if(!name||!unit||!amount)return alert('Заполните название, дозировку и единицу')
    if(!/^\d+([.,]\d+)?$/.test(amount)||!(Number(amount.replace(',','.'))>0))return alert('Укажите положительное число в поле дозировки')
    if(!isDate(start)||(end&&(!isDate(end)||end<start)))return alert('Проверьте даты курса')
    if(pattern==='week'&&!days.length)return alert('Выберите дни недели')
    if(!times.length||!times.every(isTime)||new Set(times).size!==times.length)return alert('Укажите разное время для каждого приёма')
    const interval=Number(f.get('interval'))
    if(pattern==='interval'&&(!Number.isSafeInteger(interval)||interval<1))return alert('Проверьте интервал')
    const fields={name,amount,unit,category:f.get('category'),times,days,pattern,interval,start,end,notes:f.get('notes').trim()}
    if(editing)changeCourse(index,fields)
    else data.courses.push({id:uid(),versions:[{...fields,from:start}]})
    save()
    dialog.close()
    if(!editing&&!showCourses)viewed=start
    render()
  }
  dialog.showModal()
  dialog.scrollTop=0
}
