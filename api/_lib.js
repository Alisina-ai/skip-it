// Shared helpers for the Vercel leaderboard API (Upstash Redis over REST, no dependencies).
import {simulateThrow,validInputs,stoneById} from "../src/physics.js";
import {validName} from "../src/leaderboard.js";
export {simulateThrow,validInputs,stoneById,validName};

const URL_=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL;
const TOKEN=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN;
export const BOARD="skipit:v1:board";
export const MAX_SCORES=100;

export async function redis(...cmd){
  if(!URL_||!TOKEN)throw new Error("Leaderboard database is not configured.");
  const r=await fetch(URL_,{method:"POST",headers:{Authorization:`Bearer ${TOKEN}`,"Content-Type":"application/json"},body:JSON.stringify(cmd)});
  const j=await r.json();
  if(j.error)throw new Error(j.error);
  return j.result;
}

// Higher skips first; on a tie the earlier score ranks higher.
export const rankScore=row=>row.skips*1e13+(1e13-row.time);

export async function top(n){
  const members=await redis("ZRANGE",BOARD,0,Math.max(0,n-1),"REV");
  return (members||[]).map(m=>{try{return JSON.parse(m)}catch{return null}}).filter(Boolean);
}

export function send(res,status,data){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.status(status).send(JSON.stringify(data));
}
