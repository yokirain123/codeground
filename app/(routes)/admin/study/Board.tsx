"use client"
import {useState,useEffect,useRef} from "react"
import {exercise,assess,generate} from "./actions"
type Files=Record<string,string>
type Lesson=Awaited<ReturnType<typeof exercise>>
type Case={generator?:string,id:number,version:string,type:string,expected:boolean,files:Files}
type Row=Case & Awaited<ReturnType<typeof assess>>
const labels=["Еталон","Стартовий код","Лише коментарі","Логічна помилка","Інший правильний"]
function comments(files:Files){
 return Object.fromEntries(Object.entries(files).map(([k,v])=>[k,/\.html?$/i.test(k)?"<!--\n"+v.replaceAll("--","- -")+"\n-->":/\.css$/i.test(k)?"/*\n"+v.replaceAll("*/","* /")+"\n*/":v.split("\n").map(line=>(/\.py$/i.test(k)?"# ":"// ")+line).join("\n")]))
}
function download(name:string,data:unknown){
 const url=URL.createObjectURL(new Blob([typeof data==="string"?data:JSON.stringify(data,null,2)],{type:typeof data==="string"?"text/csv":"application/json"}))
 const a=document.createElement("a");a.href=url;a.download=name+(typeof data==="string"?".csv":".json");a.click()
 setTimeout(()=>URL.revokeObjectURL(url),1000)
}
type Draft=Extract<Awaited<ReturnType<typeof generate>>,{ok:true}>['draft']
type Save={queue:Case[],rows:Row[],started?:string,drafts?:Draft[]}
function check(s:Save){
 if(!Array.isArray(s.queue)||!Array.isArray(s.rows)||s.queue.length>50||s.queue.length%5||s.rows.length>s.queue.length)throw Error()
 const seen=new Set<number>()
 s.queue.forEach((c,i)=>{
  const first=s.queue[i-i%5]
  if(!Number.isSafeInteger(c.id)||c.id!==first.id||c.version!==first.version||!/^\w{64}$/.test(c.version)||c.type!==labels[i%5]||c.expected!==(i%5===0||i%5===4)||!Object.keys(c.files).length||Object.values(c.files).some(v=>typeof v!=="string"))throw Error()
  if(i%5===0){if(seen.has(c.id))throw Error();seen.add(c.id)}
  if(i<s.rows.length){
   const r=s.rows[i]
   if(r.id!==c.id||r.version!==c.version||r.type!==c.type||r.expected!==c.expected||JSON.stringify(r.files)!==JSON.stringify(c.files)||typeof r.rules!=="boolean"||typeof r.combined!=="boolean"||!Number.isFinite(r.ms)||!Number.isFinite(r.total)||!["rules","decision","guidance"].includes(r.stage)||typeof r.feedback!=="string"||typeof r.model!=="string")throw Error()
  }
 })
 return s
}
export default function Board({items}:{items:{id:number,title:string,course:number}[]}){
 const [lesson,setLesson]=useState<Lesson>()
 const [id,select]=useState(0)
 const [codes,edit]=useState<Files[]>([])
 const [queue,setQueue]=useState<Case[]>([])
 const [rows,setRows]=useState<Row[]>([])
 const [busy,lock]=useState(false)
 const [ready,confirmSet]=useState(false)
 const [msg,status]=useState("")
 const [started,setStarted]=useState("")
 const [drafts,setDrafts]=useState<Draft[]>([])
 const [picked,pick]=useState<number[]>([])
 const [loaded,load]=useState(false)
 const [warning,warn]=useState("")
 const [issues,report]=useState<string[]>([])
 const pause=useRef(false)
 const key="cq:study:v2"
 function restore(s:Save){
  check(s);report([])
  setQueue(s.queue);setRows(s.rows);setStarted(s.started||(s.rows.length?"unknown":""))
  setDrafts(s.drafts||[]);select(0);setLesson(undefined);confirmSet(false);pick([])
  status("Відновлено. Перед продовженням перевір набір без ШІ.")
 }
 useEffect(()=>{
  try{const raw=localStorage.getItem(key);if(raw)restore(JSON.parse(raw))}
  catch{warn("Не вдалося прочитати збереження. Використай приватний JSON.")}
  load(true)
 },[])
 useEffect(()=>{
  if(!loaded)return
  try{localStorage.setItem(key,JSON.stringify({queue,rows,started,drafts}))}
  catch{warn("Автозбереження недоступне. Завантаж приватний JSON.")}
 },[loaded,queue,rows,started,drafts])
 async function batch(){
  if(!picked.length||!confirm("Передати умови й шаблони в OpenAI? До "+picked.length+" платних запитів на генерацію."))return
  pause.current=false;lock(true);report([])
  let skipped=0
  try{
   for(const n of picked){
    if(pause.current)return status("Пауза")
    status("Генерація №"+n)
    const result=await generate(n).catch(()=>({ok:false as const,stop:true,message:"Сервер не повернув відповідь. Перевір журнал Vercel."}))
    if(result.ok===false){
     report(old=>[...old,"№"+n+": "+result.message])
     if(result.stop)return status("Зупинено. Решта вправ залишились вибраними.")
     skipped++
    }else{
     setDrafts(old=>[...old,result.draft])
    }
    pick(old=>old.filter(v=>v!==n))
   }
   status("Створено: "+(picked.length-skipped)+". Пропущено: "+skipped+". Переглянь готові чернетки.")
  }catch{status("Генерація зупинилась. Зніми вибір із проблемної вправи або повтори. Готові чернетки збережено.")}finally{lock(false)}
 }
 const cases=lesson?[codes[0],lesson.starterCode,comments(codes[0]),codes[1],codes[2]]:[]
 const remaining=queue.slice(rows.length)
 async function open(n:number){
  select(n);setLesson(undefined);status("")
  if(!n)return
  lock(true)
  try{const e=await exercise(n);setLesson(e);edit([e.starterCode,e.starterCode,e.starterCode])}
  catch{status("Вправа недоступна або немає правила.")}finally{lock(false)}
 }
 function add(){
  if(!lesson)return
  if(new Set(cases.map(f=>JSON.stringify(Object.entries(f).sort().map(([k,v])=>[k,v.trim()])))).size!==5)return status("Усі п’ять версій мають відрізнятися.")
  setDrafts(drafts.filter(d=>d.id!==id))
  setQueue([...queue,...cases.map((files,i)=>({id,generator:drafts.find(d=>d.id===id)?.model,version:lesson.version,files,type:labels[i],expected:i===0||i===4}))])
  select(0);setLesson(undefined);status("")
 }
 async function run(paid:boolean){
  if(paid&&!window.confirm("Надіслати тестові приклади в OpenAI? До "+remaining.filter(x=>x.type!==labels[1]).length+" платних викликів моделі без урахування повторів SDK."))return
  pause.current=false;lock(true)
  if(paid&&!started)setStarted(new Date().toISOString())
  let count=0
  try{
   for(const c of remaining){
    if(pause.current)return status("Пауза після поточного запиту.")
    status((paid?"Перевірка":"Підготовка")+" №"+c.id+": "+c.type)
    const result=await assess(c.id,c.version,c.files,paid)
    if(result.stage==="preview")count++
    if(paid)setRows(prev=>[...prev,{...c,...result}])
   }
   confirmSet(true);status(paid?"Готово":"План: "+count+" викликів моделі. Код не запускається, stdin і stdout порожні.")
  }catch{status("Зупинено. Перевір логи Vercel, ключ, модель і версію вправи. Невдала спроба не входить до таблиці. Повтор може коштувати грошей.")}finally{lock(false)}
 }
 if(!loaded)return <p>Відновлення…</p>
 return <main className="mx-auto max-w-6xl p-6 text-white bg-[#10121c] space-y-5">
 <h1 className="text-3xl text-yellow-300">CodeQuest / Дослідження курсових вправ</h1>
 <p>До 10 вправ, по 5 подань. Без XP. Автозбереження в цьому браузері. Не використовуй спільний пристрій. Код не запускається.</p>
 <p className="text-red-300">{warning}</p>
 {busy&&<button onClick={()=>{pause.current=true}}>Пауза після запиту</button>}
 {!busy&&<div className="flex gap-5">
 <label>Імпорт приватного JSON <input type="file" accept=".json" onChange={async e=>{
 const f=e.target.files?.[0];e.target.value=""
 if(!f||!confirm("Замінити поточний набір даними з файла?"))return
 lock(true)
 try{if(f.size>8000000)throw Error()
 const data=JSON.parse(await f.text());restore({queue:data.queue,rows:data.rows,started:typeof data.started==="string"?data.started:""})}
 catch{status("Потрібен файл CodeQuest-cases-private.json із чергою та результатами.")}finally{lock(false)}
 }}/></label>
 <button onClick={()=>{if(confirm("Очистити локальний набір і результати? Спочатку завантаж JSON.")){restore({queue:[],rows:[]});status("")}}}>Новий набір</button></div>}
 {started&&remaining.length>0&&!ready&&<button disabled={busy} onClick={()=>run(false)}>Перевірити залишок без ШІ</button>}
 
 <fieldset disabled={busy||!!started} className="space-y-4 disabled:opacity-60">
 <h2 className="text-xl text-yellow-300">Автоматичне дослідження</h2>
 <details><summary>Вибрати вправи для генерації ({picked.length})</summary>
 <div className="max-h-64 overflow-auto">{items.map(i=><label className="block" key={i.id}>
 <input type="checkbox" checked={picked.includes(i.id)} disabled={!!id||queue.some(c=>c.id===i.id)||drafts.some(d=>d.id===i.id)||(!picked.includes(i.id)&&queue.length/5+drafts.length+picked.length>=10)} onChange={e=>pick(e.target.checked?[...picked,i.id]:picked.filter(n=>n!==i.id))}/> Курс {i.course} / №{i.id} {i.title}</label>)}</div></details>
 <button disabled={!picked.length||!!id} className="bg-indigo-700 p-3 disabled:opacity-50" onClick={batch}>Згенерувати чернетки (платно)</button>
 {drafts.map(d=><div key={d.id} className="flex gap-6"><button disabled={!!id} onClick={()=>{select(d.id);setLesson(d.lesson);edit(d.codes)}}>Переглянути №{d.id} · {d.lesson.exerciseName}</button>
 <button disabled={!!id} onClick={()=>setDrafts(drafts.filter(x=>x.id!==d.id))}>Вилучити чернетку</button></div>)}
 {id!==0&&<button onClick={()=>open(0)}>Закрити без змін</button>}
 <select disabled={!!id||!!picked.length||queue.length/5+drafts.length>=10} className="bg-black p-3 w-full" value={id} onChange={e=>open(Number(e.target.value))}>
 <option value={0}>Обери вправу з курсу</option>
 {items.map(i=><option disabled={drafts.some(d=>d.id===i.id)||queue.some(c=>c.id===i.id)} key={i.id} value={i.id}>Курс {i.course} / №{i.id} {i.title}</option>)}</select>
 {lesson&&<><p className="whitespace-pre-wrap">{lesson.task}</p><p>Очікуваний результат: {lesson.expectedOutput}</p>
 <p>Переглянь три варіанти й виправ за потреби. Перевір їх у редакторі курсу. Не додавай персональні дані або ключі.</p>
 {codes.map((f,i)=><section key={i}><h2 className="text-yellow-300">{labels[[0,3,4][i]]}</h2>
 {Object.entries(f).map(([k,v])=><label key={k}>{k}<textarea spellCheck={false} className="w-full bg-black p-3 font-mono text-sm" rows={8} value={v} onChange={e=>edit(codes.map((x,j)=>i===j?{...x,[k]:e.target.value}:x))}/></label>)}</section>)}
 <details><summary>Переглянути автоматичні коментарі</summary><pre className="overflow-auto">{Object.values(cases[2]).join("\n")}</pre></details>
 <button className="bg-indigo-700 p-3" disabled={queue.length>=50} onClick={()=>{confirmSet(false);add()}}>Приклади перевірено. Додати вправу</button></>}
 <p>Вправи: {queue.filter((_,i)=>i%5===0).map(c=>c.id).join(", ")}</p>
 {queue.length>0&&<><button onClick={()=>{setQueue(queue.slice(0,-5));confirmSet(false)}}>Прибрати останню</button>
 <button className="p-3 mx-4 bg-indigo-700" disabled={!!drafts.length||!!id||!!picked.length} onClick={()=>run(false)}>Перевірити набір без ШІ</button></>}
 </fieldset>
 {issues.map(issue=><p role="alert" className="text-orange-300" key={issue}>{issue}</p>)}
 <p role="status">{msg} {rows.length}/{queue.length}</p>
 {!drafts.length&&!picked.length&&!id&&ready&&remaining.length>0&&<button disabled={busy} className="bg-yellow-300 text-black p-3" onClick={()=>run(true)}>{started?"Продовжити":"Запустити"} з OpenAI (платно)</button>}
 {rows.length>0&&<>
 <h2>{remaining.length?"Проміжні результати":"Підсумок"}</h2>
 <div className="overflow-auto"><table className="w-full text-left"><thead><tr>{["Метод","Хибно прийнято","Хибно відхилено","Точність","Середній час"].map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{(["rules","combined"] as const).map(k=><tr key={k}><td>{k==="rules"?"Правила":"Правила + ШІ"}</td><td>{rows.filter(r=>r[k]&&!r.expected).length}</td><td>{rows.filter(r=>!r[k]&&r.expected).length}</td><td>{(100*rows.filter(r=>r[k]===r.expected).length/rows.length).toFixed(1)}%</td><td>{(rows.reduce((s,r)=>s+(k==="rules"?r.ms:r.total),0)/rows.length).toFixed(3)} мс</td></tr>)}</tbody></table></div>
 <button className="text-yellow-300" onClick={()=>download("CodeQuest-results",{started,planned:queue.length,complete:!remaining.length,rows:rows.map(r=>({id:r.id,type:r.type,expected:r.expected,rules:r.rules,combined:r.combined,ms:r.ms,total:r.total,stage:r.stage,version:r.version,model:r.model,generator:r.generator}))})}>Завантажити результати без коду (JSON)</button>
 <div className="space-y-3">{(["rules","combined"] as const).map(k=>{
 const n=rows.filter(r=>r[k]===r.expected).length
 return <div key={k}>{k==="rules"?"Правила":"Правила + ШІ"} · правильних рішень {n}/{rows.length}<div className="bg-slate-700 h-3"><div className={k==="rules"?"bg-indigo-400 h-full":"bg-yellow-300 h-full"} style={{width:(100*n/rows.length)+"%"}}/></div></div>
 })}</div>
 <button onClick={()=>download("CodeQuest","\uFEFFid;type;expected;rules;combined;rules_ms;total_ms;stage;model\r\n"+rows.map(r=>[r.id,r.type,r.expected,r.rules,r.combined,r.ms,r.total,r.stage,r.model.replace(/[^a-zA-Z0-9._-]/g,"").replace(/^-+/,"")].join(";")).join("\r\n"))}>Завантажити CSV</button>
 {rows.map(r=><details key={r.id+r.type}><summary>№{r.id} {r.type}: правила {r.rules?"✓":"×"}, разом {r.combined?"✓":"×"}</summary>{r.feedback}</details>)}</>}
 {queue.length>0&&<button className="block underline" onClick={()=>download("CodeQuest-cases-private",{queue,rows,started})}>Зберегти приклади й пояснення для себе</button>}
 </main>
}
