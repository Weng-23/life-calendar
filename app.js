'use strict';
const $=id=>document.getElementById(id), KEY='life-calendar-v1', CATS=['生活','工作','繳費','預約','寵物','生日','其他'], SHIFTS={early:'早班',late:'晚班',off:'休假'}, REPEATS={none:'不重複',daily:'每天',weekly:'每週',monthly:'每月',yearly:'每年'}, LEADS=[-1,0,10,60,1440];
const pad=n=>String(n).padStart(2,'0'), iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()), dt=s=>{let [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)}, addDays=(s,n)=>{let d=dt(s);d.setDate(d.getDate()+n);return iso(d)}, days=(a,b)=>Math.round((Date.UTC(...a.split('-').map((v,i)=>+v-(i===1?1:0)))-Date.UTC(...b.split('-').map((v,i)=>+v-(i===1?1:0))))/86400000), today=()=>iso(new Date()), isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1900-01-01'&&s<='2200-12-31'&&iso(dt(s))===s, pretty=s=>dt(s).toLocaleDateString('zh-TW',{month:'long',day:'numeric',weekday:'short'}), uuid=()=>crypto.randomUUID?.()??('id-'+Date.now()+'-'+Math.random().toString(36).slice(2));
const HOLIDAYS=Object.freeze({"2026-01-01":"開國紀念日","2026-02-15":"小年夜","2026-02-16":"農曆除夕","2026-02-17":"春節","2026-02-18":"春節","2026-02-19":"春節","2026-02-20":"小年夜補假","2026-02-27":"和平紀念日補假","2026-02-28":"和平紀念日","2026-04-03":"兒童節補假","2026-04-04":"兒童節","2026-04-05":"清明節","2026-04-06":"清明節補假","2026-05-01":"勞動節","2026-06-19":"端午節","2026-09-25":"中秋節","2026-09-28":"孔子誕辰紀念日/教師節","2026-10-09":"國慶日補假","2026-10-10":"國慶日","2026-10-25":"臺灣光復暨金門古寧頭大捷紀念日","2026-10-26":"光復紀念日補假","2026-12-25":"行憲紀念日","2027-01-01":"開國紀念日","2027-02-04":"小年夜","2027-02-05":"農曆除夕","2027-02-06":"春節","2027-02-07":"春節","2027-02-08":"春節","2027-02-09":"春節補假","2027-02-10":"春節補假","2027-02-28":"和平紀念日","2027-03-01":"和平紀念日補假","2027-04-04":"兒童節","2027-04-05":"清明節","2027-04-06":"兒童節補假","2027-04-30":"勞動節補假","2027-05-01":"勞動節","2027-06-09":"端午節","2027-09-15":"中秋節","2027-09-28":"孔子誕辰紀念日/教師節","2027-10-10":"國慶日","2027-10-11":"國慶日補假","2027-10-25":"臺灣光復暨金門古寧頭大捷紀念日","2027-12-24":"行憲紀念日補假","2027-12-25":"行憲紀念日","2027-12-31":"2028元旦補假"});
function holidayFor(date){return HOLIDAYS[date]||''}
function holidayShort(name){if(name.includes('補假'))return '補假';if(name==='開國紀念日')return '元旦';if(name.includes('孔子'))return '教師節';if(name.includes('光復'))return '光復節';if(name==='和平紀念日')return '二二八';if(name==='行憲紀念日')return '行憲日';if(name==='農曆除夕')return '除夕';return name}
const defaults=()=>({schema:1,events:[],settings:{showShift:true,holidayOff:true,anchor:'2026-12-28',anchorShift:'early',overrides:{}}});
function normalize(o) {
 if(!o||o.schema!==1||!Array.isArray(o.events)||!o.settings||o.events.length>20000)throw Error('備份格式不符');
 let seen=new Set();let events=o.events.map(e=>{
  if(!e||typeof e.id!=='string'||!e.id||seen.has(e.id)||typeof e.title!=='string'||!e.title.trim()||e.title.length>120||!isDate(e.date)||typeof e.time!=='string'||!(e.time===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))||!CATS.includes(e.category)||!Object.hasOwn(REPEATS,e.repeat)||!LEADS.includes(e.lead)||typeof e.note!=='string'||e.note.length>1000||!Array.isArray(e.done)||e.done.some(x=>!isDate(x)))throw Error('事項資料有誤');
  seen.add(e.id);return {...e,done:[...new Set(e.done)]};
 });
 let s=o.settings;if(!isDate(s.anchor)||!['early','late'].includes(s.anchorShift)||typeof s.showShift!=='boolean'||!s.overrides||typeof s.overrides!=='object'||Array.isArray(s.overrides))throw Error('輪班設定有誤');
 let overrides={};for(let [k,v] of Object.entries(s.overrides)){if(!isDate(k)||!Object.hasOwn(SHIFTS,v))throw Error('換班設定有誤');overrides[k]=v}
 return {schema:1,events,settings:{anchor:s.anchor,anchorShift:s.anchorShift,showShift:s.showShift,holidayOff:s.holidayOff!==false,overrides}};
}
let state=defaults(), storageError=false;
try{let raw=localStorage.getItem(KEY);if(raw)state=normalize(JSON.parse(raw))}catch(e){storageError=true;console.error(e)}
function commit(next){try{if(storageError)throw Error('舊資料讀取失敗');localStorage.setItem(KEY,JSON.stringify(next));state=next;return true}catch(e){alert('無法儲存資料，請確認瀏覽器容量並先匯出備份。');return false}}
let selected=today(), view=selected.slice(0,7), expanded=false, reminder=null, toastTimer;
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3200)}
function el(tag,cls,txt){let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e}
function button(txt,cls,fn){let b=el('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b}
function shiftFor(s){if(!state.settings.showShift)return '';let o=state.settings.overrides[s];if(o)return o;if(state.settings.holidayOff&&holidayFor(s))return 'off';let d=dt(s),w=d.getDay();if(w===0||w===6)return 'off';let anchor=dt(state.settings.anchor),m=addDays(state.settings.anchor,-((anchor.getDay()+6)%7)), monday=addDays(s,-((w+6)%7));let parity=((Math.floor(days(monday,m)/7)%2)+2)%2;return parity?(state.settings.anchorShift==='early'?'late':'early'):state.settings.anchorShift}
function lastDay(y,m){return new Date(y,m+1,0,12).getDate()}
function occurs(e,s){if(s<e.date)return false;if(s===e.date)return true;let a=dt(e.date),b=dt(s);switch(e.repeat){case'daily':return true;case'weekly':return days(s,e.date)%7===0;case'monthly':return b.getDate()===Math.min(a.getDate(),lastDay(b.getFullYear(),b.getMonth()));case'yearly':return b.getMonth()===a.getMonth()&&b.getDate()===Math.min(a.getDate(),lastDay(b.getFullYear(),b.getMonth()));default:return false}}
function dayItems(s){return state.events.filter(e=>occurs(e,s)).sort((a,b)=>Number(a.done.includes(s))-Number(b.done.includes(s))||a.time.localeCompare(b.time)||a.title.localeCompare(b.title,'zh-Hant'))}
function rangeItems(start,n){let result=[];for(let i=0;i<n;i++){let d=addDays(start,i);for(let e of dayItems(d))if(!e.done.includes(d))result.push({e,d})}return result}
// Show one most-recent unfinished overdue occurrence per recurring series, without changing its date.
function previousOccurrence(e,limit){
 if(limit<e.date)return null;
 if(e.repeat==='none')return e.date;
 if(e.repeat==='daily')return limit;
 if(e.repeat==='weekly')return addDays(limit,-(days(limit,e.date)%7));
 let a=dt(e.date),b=dt(limit),y=b.getFullYear(),m=b.getMonth();
 if(e.repeat==='yearly')m=a.getMonth();
 let occurrence=iso(new Date(y,m,Math.min(a.getDate(),lastDay(y,m)),12));
 if(occurrence>limit){
  if(e.repeat==='yearly')y--;
  else{if(m===0){m=11;y--}else m--}
  occurrence=iso(new Date(y,m,Math.min(a.getDate(),lastDay(y,m)),12));
 }
 return occurrence>=e.date?occurrence:null;
}
function smartTodos(now=new Date()){
 const t=iso(now),clock=pad(now.getHours())+':'+pad(now.getMinutes()),overdue=[],current=[];
 for(const e of state.events){
  const done=new Set(e.done);
  const isToday=occurs(e,t)&&!done.has(t);
  const timedPast=isToday&&e.time&&e.time<clock;
  if(isToday&&!timedPast)current.push({e,d:t});
  let d=previousOccurrence(e,timedPast?t:addDays(t,-1));
  while(d&&done.has(d))d=previousOccurrence(e,addDays(d,-1));
  if(d)overdue.push({e,d});
 }
 const sort=(a,b)=>a.d.localeCompare(b.d)||a.e.time.localeCompare(b.e.time)||a.e.title.localeCompare(b.e.title,'zh-Hant');
 return {overdue:overdue.sort(sort),current:current.sort(sort),future:rangeItems(addDays(t,1),expanded?365:7)};
}
const todoLimits={overdue:50,current:50,future:50};
function renderTodoGroup(root,heading,key,rows,extra=''){
 let section=el('section','todo-group '+key),head=el('div','todo-group-heading');
 head.append(el('h3','',heading),el('span','todo-count',rows.length+' 項'));
 section.append(head);
 if(extra)section.append(el('p','muted todo-caption',extra));
 if(!rows.length)section.append(el('p','empty','沒有事項'));
 let last='';
 for(let {e,d} of rows.slice(0,todoLimits[key])){
  if(last!==d){section.append(el('div','groupdate',d.slice(0,4)+' 年 '+pretty(d)));last=d}
  section.append(itemCard(e,d));
 }
 if(rows.length>todoLimits[key])section.append(button('顯示更多（尚有 '+(rows.length-todoLimits[key])+' 筆）','outline wide',()=>{todoLimits[key]+=50;render()}));
 root.append(section);
}
function openDay(s){selected=s;view=s.slice(0,7);render();$('dayPanel').scrollIntoView({behavior:'smooth',block:'start'})}
function monthChange(n){let d=dt(view+'-01');d.setMonth(d.getMonth()+n);view=iso(d).slice(0,7);selected=view+'-01';render()}
function render(){
 let t=today(), items=dayItems(t), smart=smartTodos(), future=rangeItems(addDays(t,1),7);
 $('todayLabel').textContent=dt(t).toLocaleDateString('zh-TW',{year:'numeric',month:'long',day:'numeric',weekday:'long'})+(shiftFor(t)?' · '+SHIFTS[shiftFor(t)]:'')+(holidayFor(t)?' · '+holidayFor(t):'');
 $('summary').replaceChildren(...[[smart.overdue.length,'逾期待辦'],[items.filter(e=>!e.done.includes(t)).length,'今日待辦'],[future.length,'未來 7 天'],[items.filter(e=>e.done.includes(t)).length,'今日完成']].map(([n,l])=>{let b=el('div','stat');b.append(el('b','',n),el('span','',l));if(l==='逾期待辦'){b.className+=' overdue-stat';if(n)b.className+=' has-overdue';b.setAttribute('role','button');b.tabIndex=0;b.onclick=()=>$('upcomingPanel').scrollIntoView({behavior:'smooth'});b.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();b.onclick()}})}return b}));
 let first=view+'-01', d=dt(first), start=addDays(first,-d.getDay());$('monthLabel').textContent=d.getFullYear()+' 年 '+(d.getMonth()+1)+' 月';
 let cal=$('calendar');cal.replaceChildren();for(let i=0;i<42;i++){let s=addDays(start,i),sh=shiftFor(s),holiday=holidayFor(s),b=button('',[sh,holiday?'holiday':'',s===selected?'selected':'',s===t?'isToday':'',s.startsWith(view)?'':'outside'].join(' '),()=>openDay(s));let list=dayItems(s),pending=list.filter(e=>!e.done.includes(s)).length;b.setAttribute('aria-label',s+' '+(SHIFTS[sh]??'')+' '+holiday+' '+pending+' 項待辦');b.dataset.date=s;b.append(el('span','num',dt(s).getDate()),el('span','shift',SHIFTS[sh]??' '));if(holiday)b.append(el('span','holiday-name',holidayShort(holiday)));if(list.length)b.append(el('span','cnt',pending?'● '+pending:'✓'));else b.append(el('span','cnt',' '));cal.append(b)}
 $('dayLabel').textContent=pretty(selected);$('dayHint').textContent=selected===t?'今天':selected;$('holidayDetail').textContent=holidayFor(selected)?'🎌 '+holidayFor(selected):'';$('holidayDetail').hidden=!holidayFor(selected);$('holidayCoverage').textContent=['2026','2027'].includes(view.slice(0,4))?'國定假日及補假依人事行政總處公告；實際輪班可自行調整。':'此年度尚未加入官方假日資料，班表僅依輪班規則。';
 $('shiftLine').replaceChildren();if(state.settings.showShift){let box=el('div','day-shift'),select=el('select');select.setAttribute('aria-label','調整當日班別');for(let [v,txt] of [['','依輪班規則'],...Object.entries(SHIFTS)]){let op=el('option','',txt);op.value=v;select.append(op)}select.value=state.settings.overrides[selected]||'';select.addEventListener('change',()=>{let next=structuredClone(state);if(select.value)next.settings.overrides[selected]=select.value;else delete next.settings.overrides[selected];commit(next);render()});box.append(el('b','',SHIFTS[shiftFor(selected)]||''),select);$('shiftLine').append(box)}
 let arr=dayItems(selected);$('items').replaceChildren(...(arr.length?arr.map(e=>itemCard(e,selected)):[el('p','empty','這天沒有事項，點「新增」開始安排。')]));
 let root=$('upcoming');$('upcomingPanel').querySelector('h2').textContent='智慧待辦';$('allToggle').textContent=expanded?'未來 7 天':'查看一年';root.replaceChildren();
 renderTodoGroup(root,'逾期待辦','overdue',smart.overdue,'保留原日期；每個重複事項先顯示最近一筆未完成，完成後可繼續處理較早的紀錄。');
 renderTodoGroup(root,'今日待辦','current',smart.current);
 renderTodoGroup(root,expanded?'未來一年':'未來 7 天','future',smart.future);

}
function itemCard(e,s){let card=el('article','item'+(e.done.includes(s)?' done':''));let check=button(e.done.includes(s)?'✓':'','checkbtn',()=>{let next=structuredClone(state),x=next.events.find(x=>x.id===e.id);if(x.done.includes(s))x.done=x.done.filter(d=>d!==s);else x.done.push(s);if(commit(next))render()});check.setAttribute('aria-label',e.done.includes(s)?'取消完成':'標示完成');
 let body=el('div','taskbody'),title=el('div','tasktitle',e.title),meta=el('div','taskmeta'),chip=el('span','chip',e.category);chip.dataset.cat=e.category;meta.append(chip,el('span','',e.time||'全天'));if(e.repeat!=='none')meta.append(el('span','',REPEATS[e.repeat]));if(e.lead!==-1)meta.append(el('span','','🔔 '+(e.lead===0?'當下':e.lead===1440?'前一天':'前 '+e.lead+' 分鐘')));body.append(title,meta);if(e.note)body.append(el('p','note',e.note));let actions=el('div','taskactions'),row=el('div','taskactionrow'),remove=button('刪除','danger',()=>deleteItem(e.id));remove.setAttribute('aria-label','刪除 '+e.title);row.append(button('編輯','',()=>openEditor(e)),remove);actions.append(row,button('🔔 提醒','outline',()=>openReminder(e,s)));card.append(check,body,actions);return card}
function openEditor(e){$('formTitle').textContent=e?'編輯事項':'新增事項';$('editId').value=e?.id||'';$('title').value=e?.title||'';$('date').value=e?.date||selected;$('time').value=e?.time||'';$('category').value=e?.category||'生活';$('repeat').value=e?.repeat||'none';$('lead').value=e?.lead??0;$('note').value=e?.note||'';$('deleteEvent').hidden=!e;$('editor').showModal()}
$('eventForm').addEventListener('submit',ev=>{ev.preventDefault();let id=$('editId').value,old=state.events.find(x=>x.id===id),e={id:id||uuid(),title:$('title').value.trim(),date:$('date').value,time:$('time').value,category:$('category').value,repeat:$('repeat').value,lead:+$('lead').value,note:$('note').value.trim(),done:old&&old.date===$('date').value&&old.repeat===$('repeat').value?old.done:[]};if(!e.title||!isDate(e.date)){toast('請輸入名稱及有效日期');return}let next=structuredClone(state);if(old)next.events=next.events.map(x=>x.id===id?e:x);else next.events.push(e);try{next=normalize(next)}catch(err){toast('資料格式有誤');return}if(commit(next)){$('editor').close();selected=e.date;view=e.date.slice(0,7);render();toast('已儲存（尚未建立原生通知）')}});
function deleteItem(id,fromEditor=false){
 const e=state.events.find(x=>x.id===id);if(!e)return false;
 const scope=e.repeat==='none'?'確定刪除「'+e.title+'」？':'確定刪除整個重複事項「'+e.title+'」？所有日期及完成紀錄皆會刪除。';
 if(!confirm(scope+'\n已建立的 iPhone 原生提醒不會一起刪除。'))return false;
 let next=structuredClone(state);next.events=next.events.filter(x=>x.id!==id);
 if(!commit(next))return false;
 if(fromEditor)$('editor').close();render();toast('已刪除');return true;
}
$('deleteEvent').onclick=()=>deleteItem($('editId').value,true);
function reminderDate(e,s){let d=new Date(s+'T'+(e.time||'09:00')+':00');d.setMinutes(d.getMinutes()-Math.max(0,e.lead));return d}
function formatDate(d){return iso(d)+' '+pad(d.getHours())+':'+pad(d.getMinutes())}
const shortcutURL=(name,input)=>'shortcuts://run-shortcut?name='+encodeURIComponent(name)+'&input=text&text='+encodeURIComponent(input);
function smartReminderURL(title,when){return shortcutURL('生活行事曆智慧提醒',JSON.stringify({title,date:when.toISOString()}))}
const datetimeValue=d=>formatDate(d).replace(' ','T');
function refreshReminder(){
 if(!reminder)return;
 const raw=$('reminderWhen').value,when=new Date(raw);
 const valid=!!raw&&Number.isFinite(+when)&&when>new Date();
 reminder.when=when;
 $('reminderStatus').textContent=valid?'將以此時間建立單次提醒，不會更改原本行程。':'請選擇未來的提醒日期與時間。';
 $('smartShortcutLink').href=valid?smartReminderURL(reminder.e.title,when):'#';
 $('shortcutLink').href=valid?shortcutURL('生活行事曆提醒',reminder.e.title):'#';
 for(const id of ['smartShortcutLink','shortcutLink'])$(id).setAttribute('aria-disabled',String(!valid));
 $('copySiri').disabled=!valid;$('downloadIcs').disabled=!valid;
 return valid;
}
function openReminder(e,s){
 let original=reminderDate(e,s),when=original<=new Date()?new Date(Date.now()+5*60000):original;
 when.setSeconds(0,0);
 reminder={e,s,when};
 $('reminderDetails').replaceChildren(el('h3','',e.title),el('p','','行程：'+s+' '+(e.time||'全天')),el('p','muted',original<=new Date()?'原提醒 '+formatDate(original)+' 已過，已建議改為稍後；可自行修改。':'原定提醒：'+formatDate(original)));
 $('reminderWhen').value=datetimeValue(when);refreshReminder();$('reminder').showModal();
}
$('reminderWhen').addEventListener('input',refreshReminder);
for(const id of ['smartShortcutLink','shortcutLink'])$(id).addEventListener('click',ev=>{if(!refreshReminder()){ev.preventDefault();toast('請選擇未來的提醒時間')}});
$('smartReminderTest').onclick=()=>{let when=new Date(Date.now()+5*60000);when.setSeconds(0,0);location.href=smartReminderURL('生活行事曆測試提醒',when)};

async function copy(text){try{await navigator.clipboard.writeText(text);toast('已複製，可貼上或朗讀給 Siri')}catch{prompt('請長按複製文字',text)}}
$('copySiri').onclick=()=>{if(!reminder||!refreshReminder())return;let {e,when}=reminder;copy('提醒我在 '+formatDate(when)+' '+e.title)};
const icsEscape=s=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&'),utc=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z');
function download(name,body,type){let url=URL.createObjectURL(new Blob([body],{type}));let a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
$('downloadIcs').onclick=()=>{if(!reminder||!refreshReminder())return;let {e,s,when}=reminder;let originalStart=new Date(s+'T'+(e.time||'09:00')+':00'),start=when>originalStart?when:originalStart,end=new Date(+start+3600000),description=e.note+(when>originalStart?'\n原行程：'+s+' '+(e.time||'全天'):'');let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Life Calendar//TW','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+e.id+'-'+s+'@life-calendar','DTSTAMP:'+utc(new Date()),'DTSTART:'+utc(start),'DTEND:'+utc(end),'SUMMARY:'+icsEscape(e.title),'DESCRIPTION:'+icsEscape(description),'BEGIN:VALARM','TRIGGER;VALUE=DATE-TIME:'+utc(when),'ACTION:DISPLAY','DESCRIPTION:'+icsEscape(e.title),'END:VALARM','END:VEVENT','END:VCALENDAR'];download('生活行事曆-'+s+'.ics',lines.join('\r\n')+'\r\n','text/calendar;charset=utf-8');toast('已匯出，請在支援 .ics 的行事曆匯入')};
function openSettings(){$('showShift').checked=state.settings.showShift;$('holidayOff').checked=state.settings.holidayOff;$('anchor').value=state.settings.anchor;$('anchorShift').value=state.settings.anchorShift;$('settings').showModal()}
$('saveSettings').onclick=()=>{if(!isDate($('anchor').value)){toast('請選擇有效日期');return}let next=structuredClone(state);Object.assign(next.settings,{showShift:$('showShift').checked,holidayOff:$('holidayOff').checked,anchor:$('anchor').value,anchorShift:$('anchorShift').value});if(commit(next)){$('settings').close();render();toast('設定已儲存')}};
$('export').onclick=()=>download('生活行事曆備份-'+today()+'.json',JSON.stringify(state,null,2),'application/json');
$('import').onchange=async ev=>{let file=ev.target.files[0];ev.target.value='';if(!file)return;try{if(file.size>15*1024*1024)throw Error('檔案過大');let next=normalize(JSON.parse(await file.text()));if(!confirm('匯入 '+next.events.length+' 筆事項，將取代目前資料。確定？（建議先匯出備份）'))return;let raw=localStorage.getItem(KEY);if(raw)localStorage.setItem(KEY+'-before-import',raw);let old=storageError;storageError=false;if(!commit(next)){storageError=old;return}render();$('settings').close();toast('備份已匯入')}catch(err){alert('無法匯入：'+err.message)}};
$('prev').onclick=()=>monthChange(-1);$('next').onclick=()=>monthChange(1);$('today').onclick=()=>{selected=today();view=selected.slice(0,7);render()};$('add').onclick=()=>openEditor();$('settingsBtn').onclick=openSettings;$('navSettings').onclick=openSettings;$('navAdd').onclick=()=>openEditor();$('navCalendar').onclick=()=>$('calendarPanel').scrollIntoView({behavior:'smooth'});$('navToday').onclick=()=>openDay(today());$('navUpcoming').onclick=()=>$('upcomingPanel').scrollIntoView({behavior:'smooth'});$('allToggle').onclick=()=>{expanded=!expanded;render()};$('reminderHelp').onclick=()=>{$('reminder').close();$('help').querySelector('details').open=true;$('help').scrollIntoView({behavior:'smooth'})};document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
setInterval(()=>{if(!document.hidden&&!$('editor').open&&!$('settings').open&&!$('reminder').open)render()},60000);
render();if(storageError)alert('原本資料未能讀取；已保留原始資料。請使用有效的 JSON 備份還原。');window.addEventListener('pageshow',()=>render());document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);
