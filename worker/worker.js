import {simulateThrow,validInputs,stoneById} from "../src/physics.js";
import {validName} from "../src/leaderboard.js";

const SCORE_PREFIX="score:v1:";
const RATE_PREFIX="rate:v1:";
const MAX_SCORES=100;
const RATE_LIMIT=10;
const WINDOW_MS=60000;
const MAX_BODY_BYTES=2048;

// Supplements KV's eventually consistent listing within a warm isolate.
const recentRequests=new Map();

function corsHeaders(request,env){
  const origin=request.headers.get("Origin");
  const allowed=env.ALLOWED_ORIGIN||"*";
  const headers={
    "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type",
    "Access-Control-Max-Age":"86400",
    "Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff",
    "Vary":"Origin"
  };
  if(allowed==="*"||origin===allowed){
    headers["Access-Control-Allow-Origin"]=allowed;
  }
  return headers;
}

function json(request,env,data,status=200,extra={}){
  return new Response(JSON.stringify(data),{
    status,
    headers:{
      ...corsHeaders(request,env),
      "Content-Type":"application/json; charset=utf-8",
      ...extra
    }
  });
}

function error(request,env,message,status,extra={}){
  return json(request,env,{error:message},status,extra);
}

async function ipKey(request){
  const ip=request.headers.get("CF-Connecting-IP")||"local";
  const data=new TextEncoder().encode(ip);
  const hash=await crypto.subtle.digest("SHA-256",data);
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
}

async function checkRateLimit(request,env){
  const ip=await ipKey(request);
  const now=Date.now();
  const cutoff=now-WINDOW_MS;
  const prefix=RATE_PREFIX+ip+":";

  if(recentRequests.size>2000){
    for(const [key,entries] of recentRequests){
      if(entries.every(entry=>entry.time<=cutoff)){
        recentRequests.delete(key);
      }
    }
  }

  // Separate keys avoid KV's one-write-per-second restriction per key.
  const listed=await env.LB.list({prefix,limit:100});
  const entries=new Map();

  for(const key of listed.keys){
    const time=Number(key.name.slice(prefix.length).split(":")[0]);
    if(Number.isFinite(time)&&time>cutoff){
      entries.set(key.name,time);
    }
  }

  for(const entry of recentRequests.get(ip)||[]){
    if(entry.time>cutoff)entries.set(entry.key,entry.time);
  }

  if(entries.size>=RATE_LIMIT){
    const earliest=Math.min(...entries.values());
    return Math.max(1,Math.ceil((earliest+WINDOW_MS-now)/1000));
  }

  const key=prefix+now+":"+crypto.randomUUID();
  entries.set(key,now);
  recentRequests.set(ip,Array.from(entries,([key,time])=>({key,time})));

  await env.LB.put(key,"1",{expirationTtl:65});
  return 0;
}

function scoreKey(row){
  // KV lists keys lexicographically: highest score, then earliest time.
  const inverse=String(999-row.skips).padStart(3,"0");
  const time=String(row.time).padStart(16,"0");
  return `${SCORE_PREFIX}${inverse}:${time}:${row.id}`;
}

function isStoredRow(row){
  return row&&typeof row.id==="string"&&validName(row.name)&&
    !!stoneById(row.stoneId)&&Number.isInteger(row.skips)&&
    row.skips>=1&&row.skips<=45&&Number.isSafeInteger(row.time);
}

async function getTop(env,n){
  const rows=[];
  let cursor;
  do{
    const page=await env.LB.list({
      prefix:SCORE_PREFIX,
      limit:MAX_SCORES,
      ...(cursor?{cursor}:{})
    });

    for(const key of page.keys){
      const row=key.metadata;
      if(isStoredRow(row))rows.push(row);
      if(rows.length>=n)return rows;
    }

    if(page.list_complete)break;
    cursor=page.cursor;
  }while(cursor);

  return rows;
}

async function pruneScores(env){
  let cursor;
  let count=0;
  const remove=[];

  do{
    const page=await env.LB.list({
      prefix:SCORE_PREFIX,
      limit:1000,
      ...(cursor?{cursor}:{})
    });

    for(const key of page.keys){
      if(!isStoredRow(key.metadata)||++count>MAX_SCORES){
        remove.push(key.name);
      }
    }

    if(page.list_complete)break;
    cursor=page.cursor;
  }while(cursor);

  for(let i=0;i<remove.length;i+=20){
    await Promise.all(remove.slice(i,i+20).map(key=>env.LB.delete(key)));
  }
}

async function readBody(request){
  const size=Number(request.headers.get("Content-Length")||0);
  if(size>MAX_BODY_BYTES)throw new RangeError("Request too large.");

  if(!request.body)throw new SyntaxError("Missing body.");

  const reader=request.body.getReader();
  const decoder=new TextDecoder();
  let bytes=0;
  let text="";

  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>MAX_BODY_BYTES){
        await reader.cancel();
        throw new RangeError("Request too large.");
      }
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    return JSON.parse(text);
  }finally{
    reader.releaseLock();
  }
}

async function submitScore(request,env,ctx){
  const retryAfter=await checkRateLimit(request,env);
  if(retryAfter){
    return error(request,env,"Too many submissions. Please wait a minute.",429,{
      "Retry-After":String(retryAfter)
    });
  }

  const type=(request.headers.get("Content-Type")||"")
    .split(";")[0].trim().toLowerCase();

  if(type!=="application/json"){
    return error(request,env,"Content-Type must be application/json.",415);
  }

  let body;
  try{
    body=await readBody(request);
  }catch(err){
    if(err instanceof RangeError){
      return error(request,env,"Request too large.",413);
    }
    return error(request,env,"Invalid JSON.",400);
  }

  if(!body||typeof body!=="object"||Array.isArray(body)){
    return error(request,env,"Invalid request.",400);
  }

  const {name,stoneId,power,angleDeg,spin,seed}=body;

  if(!validName(name)){
    return error(request,env,"Please choose a different nickname.",400);
  }

  const inputs={stoneId,power,angleDeg,spin,seed};
  if(!validInputs(inputs)||!Number.isInteger(angleDeg)){
    return error(request,env,"Invalid throw.",400);
  }

  // Never trust a client-provided score, timestamp, rank or identifier.
  const {skips}=simulateThrow(inputs);
  if(skips<1){
    return error(request,env,"Skip at least once to save a score.",400);
  }

  const row={
    id:crypto.randomUUID(),
    name,
    stoneId,
    skips,
    time:Date.now()
  };

  await env.LB.put(scoreKey(row),JSON.stringify(row),{metadata:row});

  ctx.waitUntil(
    pruneScores(env).catch(err=>console.error("Leaderboard cleanup failed:",err))
  );

  return json(request,env,{row},201);
}

export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    const path=url.pathname.replace(/\/+$/,"")||"/";

    if(request.method==="OPTIONS"){
      return new Response(null,{
        status:204,
        headers:corsHeaders(request,env)
      });
    }

    const origin=request.headers.get("Origin");
    if(env.ALLOWED_ORIGIN&&env.ALLOWED_ORIGIN!=="*"&&
      origin&&origin!==env.ALLOWED_ORIGIN){
      return error(request,env,"Origin not allowed.",403);
    }

    try{
      if(path==="/top"){
        if(request.method!=="GET"){
          return error(request,env,"Method not allowed.",405,{
            Allow:"GET, OPTIONS"
          });
        }

        const raw=url.searchParams.get("n");
        const n=raw===null?50:Number(raw);

        if(!Number.isInteger(n)||n<1||n>MAX_SCORES){
          return error(request,env,"n must be an integer from 1 to 100.",400);
        }

        const rows=await getTop(env,n);
        return json(request,env,{rows});
      }

      if(path==="/score"){
        if(request.method!=="POST"){
          return error(request,env,"Method not allowed.",405,{
            Allow:"POST, OPTIONS"
          });
        }
        return await submitScore(request,env,ctx);
      }

      return error(request,env,"Not found.",404);
    }catch(err){
      console.error("Leaderboard request failed:",err);
      return error(request,env,"Leaderboard temporarily unavailable.",503);
    }
  },

  async scheduled(event,env,ctx){
    ctx.waitUntil(pruneScores(env));
  }
};
