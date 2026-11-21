import "server-only";
import { createHash } from "node:crypto";
import { db,checked } from "./db";
export class RateLimitError extends Error { constructor(){super("Too many requests. Please wait before trying again.");} }
export async function limit(key:string,count:number,seconds:number){if(!checked(await db().rpc("take_rate_limit",{p_key:key,p_limit:count,p_seconds:seconds})))throw new RateLimitError();}
export function clientKey(req:Request){const ip=process.env.VERCEL?req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim():"local";return createHash("sha256").update(ip||"unknown").digest("hex");}
export async function readJson(req:Request){const text=await req.text();if(text.length>16000)throw new Error("Request is too large.");return JSON.parse(text);}
