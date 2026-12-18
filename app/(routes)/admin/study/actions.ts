"use server"
import { auth } from "@clerk/nextjs/server"
import { asc,eq } from "drizzle-orm"
import { db } from "@/config/db"
import { ExerciseTable as E, usersTable as U } from "@/config/schema"
import { parseSubmissionFiles,validateExerciseSubmission } from "@/lib/server/validateExerciseSubmission"
import { validateExerciseWithOpenAI } from "@/lib/server/validateExerciseWithOpenAI"
import { createHash } from "node:crypto"

async function admin(){
 if(process.env.CQ_STUDY!=="1")return false
 const {userId}=await auth()
 if(!userId)return false
 const [u]=await db.select({role:U.role}).from(U).where(eq(U.clerkId,userId)).limit(1)
 return u?.role==="admin"
}
export async function catalog(){
 if(!await admin())return null
 return db.select({id:E.id,title:E.exerciseName,course:E.courseId}).from(E).orderBy(asc(E.courseId),asc(E.id))
}
export async function exercise(id:number){
 if(!await admin()||!Number.isSafeInteger(id))throw Error("Denied")
 const [e]=await db.select({exerciseName:E.exerciseName,task:E.task,expectedOutput:E.expectedOutput,starterCode:E.starterCode,validationRegex:E.validationRegex}).from(E).where(eq(E.id,id)).limit(1)
 if(!e||!e.validationRegex.trim())throw Error("No rule")
 return {...e,version:createHash("sha256").update(JSON.stringify(e)).digest("hex")}
}
export async function assess(id:number,version:string,input:Record<string,string>,paid:boolean){
 const e=await exercise(id)
 const files=parseSubmissionFiles(input)
 if(e.version!==version||!files||JSON.stringify(files).length>32000||typeof paid!=="boolean")throw Error("Invalid")
 const start=performance.now()
 const rule=validateExerciseSubmission({files,starterCode:e.starterCode,validationRegex:e.validationRegex})
 const ms=performance.now()-start
 const guidance="patternMismatch" in rule && Boolean(rule.patternMismatch)
 if(/invalid|not have a validation rule/i.test(rule.message))throw Error("Invalid rule")
 const base={rules:rule.valid,ms,feedback:rule.message,combined:false,total:ms,stage:"rules",model:""}
 if(!rule.valid&&!guidance)return base
 if(!paid)return {...base,stage:"preview"}
 const model=process.env.OPENAI_VALIDATION_MODEL??process.env.OPENAI_EXERCISE_MODEL
 if(!model||model.startsWith("sk-")||!process.env.OPENAI_API_KEY)throw Error("Model")
 const params={locale:"uk" as const,patternMismatch:guidance,exerciseName:e.exerciseName,task:e.task,expectedOutput:e.expectedOutput,starterCode:e.starterCode,submittedFiles:files,executionOutput:"",stdin:""}
 const result=await validateExerciseWithOpenAI(params)
 return {...base,model,total:performance.now()-start,combined:rule.valid&&result.valid,feedback:result.feedback,stage:guidance?"guidance":"decision"}
}
