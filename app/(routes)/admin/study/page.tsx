import {notFound} from "next/navigation"
import {catalog} from "./actions"
import Board from "./Board"

export const dynamic="force-dynamic"
export const maxDuration=60

export default async function Study(){
 const items=await catalog()
 if(!items)notFound()
 return <Board items={items}/>
}
