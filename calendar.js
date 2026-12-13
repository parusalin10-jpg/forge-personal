const weekdays=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
const pad=n=>String(n).padStart(2,'0')
const localDay=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
const day=()=>localDay(new Date())
const localDate=s=>new Date(s+'T12:00:00')
const longDate=s=>localDate(s).toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
const weekday=s=>(localDate(s).getDay()+6)%7
let viewed=day(), knownDay=viewed

function pickDate(date){
  viewed=date
  render()
}
function shiftDate(days,months=0){
  const d=localDate(viewed)
  if(months){
    const wanted=d.getDate()
    d.setDate(1)
    d.setMonth(d.getMonth()+months)
    const last=new Date(d.getFullYear(),d.getMonth()+1,0)
    d.setDate(Math.min(wanted,last.getDate()))
  }
  d.setDate(d.getDate()+days)
  pickDate(localDay(d))
}
function dateStrip(){
  return `<div class="dateStrip">
    <button aria-label="Предыдущий день" onclick="shiftDate(-1)">‹</button>
    <strong>${esc(longDate(viewed))}</strong>
    <button aria-label="Следующий день" onclick="shiftDate(1)">›</button>
  </div>`
}
function monthGrid(marked){
  const d=localDate(viewed), prefix=viewed.slice(0,8)
  const count=new Date(d.getFullYear(),d.getMonth()+1,0).getDate()
  const today=day()
  let cells='<span></span>'.repeat(weekday(prefix+'01'))
  for(let i=1;i<=count;i++){
    const date=prefix+pad(i)
    const label=marked(date)
    cells+=`<button class="${date===today?'today':''} ${label?'hasEvent':''}"
      aria-label="${longDate(date)}${label?', '+label:''}" aria-pressed="${date===viewed}"
      ${date===today?'aria-current="date"':''} onclick="pickDate('${date}')">${i}</button>`
  }
  return `<div class="dateStrip">
    <button aria-label="Предыдущий месяц" onclick="shiftDate(0,-1)">‹</button>
    <b>${d.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})}</b>
    <button aria-label="Следующий месяц" onclick="shiftDate(0,1)">›</button></div>
    <div class="calendar">${weekdays.map(w=>`<small>${w}</small>`).join('')}${cells}</div>`
}
function dateTitle(title){
  return `<div class="between"><h1>${title}</h1>${btn('Сегодня','pickDate(day())','lime')}</div>`
}
function calendar(){
  const sessionDay=s=>localDay(new Date(s.date))
  const done=new Set(data.sessions.map(sessionDay))
  const planned=new Set(data.schedule.map(s=>s.date))
  const events=date=>[done.has(date)&&'тренировка',planned.has(date)&&'в плане'].filter(Boolean).join(', ')
  const scheduleRow=s=>`<div class="between"><span>${esc(s.date)} · ${esc(s.name)}</span>
    ${btn('×',`data.schedule.splice(${data.schedule.indexOf(s)},1);save();render()`,'danger')}</div>`
  return dateTitle('Календарь')+card(monthGrid(events))+dateStrip()+
    card(data.sessions.filter(s=>sessionDay(s)===viewed).map(s=>`<p>✓ ${esc(s.name)} · ${new Date(s.date).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</p>`).join('')+
      data.schedule.filter(s=>s.date===viewed).map(scheduleRow).join('')+
      btn('+ Запланировать тренировку','scheduleDay(viewed)','primary full'))+
    card('<h2>Расписание на месяц</h2>'+(
      data.schedule.filter(s=>s.date.startsWith(viewed.slice(0,7))).sort((a,b)=>a.date.localeCompare(b.date)).map(scheduleRow).join('')||'<p>Нет запланированных тренировок</p>'))+
    btn('История тренировок',"go('history')",'full')
}
function syncDate(){
  if(!data||document.hidden)return
  const now=day()
  if(knownDay!==now){
    knownDay=now
    if(page==='calendar'||page==='intake')pickDate(now)
    else if(page==='home')render()
  }
  updateReminder()
}
document.addEventListener('visibilitychange',syncDate)
window.addEventListener('pageshow',syncDate)
window.addEventListener('focus',syncDate)
// Recalculate at local minute boundaries, including midnight and after sleep.
function scheduleClock(){
  syncDate()
  setTimeout(scheduleClock,60000-Date.now()%60000+25)
}
setTimeout(scheduleClock,60000-Date.now()%60000+25)
