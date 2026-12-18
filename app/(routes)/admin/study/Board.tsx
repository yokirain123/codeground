"use client"
import {useState} from "react"
import {exercise,assess} from "./actions"
type Files=Record<string,string>
type Lesson=Awaited<ReturnType<typeof exercise>>
type Case={id:number,version:string,type:string,expected:boolean,files:Files}
type Row=Case & Awaited<ReturnType<typeof assess>>
const labels=["Еталон","Стартовий код","Лише коментарі","Логічна помилка","Інший правильний"]
function comments(files:Files){
 return Object.fromEntries(Object.entries(files).map(([k,v])=>[k,/\.html?$/i.test(k)?"<!--\n"+v.replaceAll("--","- -")+"\n-->":/\.css$/i.test(k)?"/*\n"+v.replaceAll("*/","* /")+"\n*/":v.split("\n").map(line=>(/\.py$/i.test(k)?"# ":"// ")+line).join("\n")]))
}
function download(name:string,data:unknown){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}))
 const a=document.createElement("a");a.href=url;a.download=name+".json";a.click()
 setTimeout(()=>URL.revokeObjectURL(url),1000)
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
  setQueue([...queue,...cases.map((files,i)=>({id,version:lesson.version,files,type:labels[i],expected:i===0||i===4}))])
  select(0);setLesson(undefined);status("")
 }
 async function run(paid:boolean){
  if(paid&&!window.confirm("Надіслати тестові приклади в OpenAI? До "+remaining.filter(x=>x.type!==labels[1]).length+" платних викликів моделі без урахування повторів SDK."))return
  lock(true)
  if(paid&&!started)setStarted(new Date().toISOString())
  let count=0
  try{
   for(const c of remaining){
    status((paid?"Перевірка":"Підготовка")+" №"+c.id+": "+c.type)
    const result=await assess(c.id,c.version,c.files,paid)
    if(result.stage==="preview")count++
    if(paid)setRows(prev=>[...prev,{...c,...result}])
   }
   confirmSet(true);status(paid?"Готово":"План: "+count+" викликів моделі. Код не запускається, stdin і stdout порожні.")
  }catch{status("Зупинено. Перевір логи Vercel, ключ, модель і версію вправи. Невдала спроба не входить до таблиці. Повтор може коштувати грошей.")}finally{lock(false)}
 }
 return <main className="mx-auto max-w-6xl p-6 text-white bg-[#10121c] space-y-5">
 <h1 className="text-3xl text-yellow-300">CodeQuest / Дослідження курсових вправ</h1>
 <p>До 10 вправ, по 5 подань. Без XP. Зберігай результати перед закриттям вкладки.</p>
 <fieldset disabled={busy||!!started} className="space-y-4 disabled:opacity-60">
 <select className="bg-black p-3 w-full" value={id} onChange={e=>open(Number(e.target.value))}>
 <option value={0}>Обери вправу з курсу</option>
 {items.map(i=><option disabled={queue.some(c=>c.id===i.id)} key={i.id} value={i.id}>Курс {i.course} / №{i.id} {i.title}</option>)}</select>
 {lesson&&<><p className="whitespace-pre-wrap">{lesson.task}</p><p>Очікуваний результат: {lesson.expectedOutput}</p>
 <p>Відредагуй три копії шаблону. Перевір їх у редакторі курсу. Не додавай персональні дані або ключі.</p>
 {codes.map((f,i)=><section key={i}><h2 className="text-yellow-300">{labels[[0,3,4][i]]}</h2>
 {Object.entries(f).map(([k,v])=><label key={k}>{k}<textarea spellCheck={false} className="w-full bg-black p-3 font-mono text-sm" rows={8} value={v} onChange={e=>edit(codes.map((x,j)=>i===j?{...x,[k]:e.target.value}:x))}/></label>)}</section>)}
 <details><summary>Переглянути автоматичні коментарі</summary><pre className="overflow-auto">{Object.values(cases[2]).join("\n")}</pre></details>
 <button className="bg-indigo-700 p-3" disabled={queue.length>=50} onClick={()=>{confirmSet(false);add()}}>Приклади перевірено. Додати вправу</button></>}
 <p>Вправи: {queue.filter((_,i)=>i%5===0).map(c=>c.id).join(", ")}</p>
 {queue.length>0&&<><button onClick={()=>{setQueue(queue.slice(0,-5));confirmSet(false)}}>Прибрати останню</button>
 <button className="p-3 mx-4 bg-indigo-700" onClick={()=>run(false)}>Перевірити набір без ШІ</button></>}
 </fieldset>
 <p role="status">{msg} {rows.length}/{queue.length}</p>
 {ready&&remaining.length>0&&<button disabled={busy} className="bg-yellow-300 text-black p-3" onClick={()=>run(true)}>{started?"Продовжити":"Запустити"} з OpenAI (платно)</button>}
 {rows.length>0&&<>
 <h2>{remaining.length?"Проміжні результати":"Підсумок"}</h2>
 <div className="overflow-auto"><table className="w-full text-left"><thead><tr>{["Метод","Хибно прийнято","Хибно відхилено","Точність","Середній час"].map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{(["rules","combined"] as const).map(k=><tr key={k}><td>{k==="rules"?"Правила":"Правила + ШІ"}</td><td>{rows.filter(r=>r[k]&&!r.expected).length}</td><td>{rows.filter(r=>!r[k]&&r.expected).length}</td><td>{(100*rows.filter(r=>r[k]===r.expected).length/rows.length).toFixed(1)}%</td><td>{(rows.reduce((s,r)=>s+(k==="rules"?r.ms:r.total),0)/rows.length).toFixed(3)} мс</td></tr>)}</tbody></table></div>
 <button className="text-yellow-300" onClick={()=>download("CodeQuest-results",{started,planned:queue.length,complete:!remaining.length,rows:rows.map(r=>({id:r.id,type:r.type,expected:r.expected,rules:r.rules,combined:r.combined,ms:r.ms,total:r.total,stage:r.stage,version:r.version,model:r.model}))})}>Завантажити результати без коду (JSON)</button>
 {rows.map(r=><details key={r.id+r.type}><summary>№{r.id} {r.type}: правила {r.rules?"✓":"×"}, разом {r.combined?"✓":"×"}</summary>{r.feedback}</details>)}</>}
 {queue.length>0&&<button className="block underline" onClick={()=>download("CodeQuest-cases-private",{queue,rows})}>Зберегти приклади й пояснення для себе</button>}
 </main>
}
