import {
  createHash,createHmac,randomUUID,timingSafeEqual
} from "node:crypto";
import {
  STONES,simulateThrow,spinFor,stoneById
} from "../src/physics.js";
import {validName} from "../src/leaderboard.js";

export {simulateThrow,spinFor,stoneById,validName};

const REST_URL=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL;
const REST_TOKEN=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN;
const SIGNING_KEY=process.env.KV_REST_API_TOKEN;
const YEAR=365*24*60*60;
export const PREFIX="skipit:v2:";
export const BOARD=PREFIX+"board";
export const ROWS=PREFIX+"rows";
export const NAMES=PREFIX+"names";
export const PLAYERS=PREFIX+"players";
export const BEST=PREFIX+"best";
export const THROW_TTL=600;

export class ApiError extends Error{
  constructor(status,message,retryAfter=0){
    super(message);
    this.status=status;
    this.retryAfter=retryAfter;
  }
}

export function send(res,status,data){
  res.setHeader("Cache-Control","private, no-store, max-age=0");
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options","nosniff");
  return res.status(status).send(JSON.stringify(data));
}

export async function redis(...command){
  if(!REST_URL||!REST_TOKEN){
    throw new ApiError(503,"Leaderboard database is not configured.");
  }
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),6000);
  try{
    const response=await fetch(REST_URL.replace(/\/+$/,""),{
      method:"POST",
      headers:{
        Authorization:`Bearer ${REST_TOKEN}`,
        "Content-Type":"application/json"
      },
      body:JSON.stringify(command),
      signal:controller.signal
    });
    if(!response.ok)throw new Error("Redis unavailable");
    const data=await response.json();
    if(data.error||!("result" in data))throw new Error("Redis command failed");
    return data.result;
  }finally{
    clearTimeout(timeout);
  }
}

export function evalRedis(script,keys,args=[]){
  return redis("EVAL",script,keys.length,...keys,...args);
}

function sign(payload){
  if(!SIGNING_KEY){
    throw new ApiError(503,"Session service is not configured.");
  }
  return createHmac("sha256",SIGNING_KEY)
    .update("skipit:v2:session:"+payload)
    .digest("base64url");
}

export function readSession(req){
  const cookies=String(req.headers.cookie||"").split(";");
  const cookie=cookies.map(s=>s.trim()).find(s=>s.startsWith("sid="));
  if(!cookie)return null;

  const value=cookie.slice(4);
  const match=/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if(!match)return null;

  const [,id,expiry,signature]=match;
  if(Number(expiry)<=Math.floor(Date.now()/1000))return null;

  const expected=Buffer.from(sign(`${id}.${expiry}`),"ascii");
  const supplied=Buffer.from(signature,"ascii");
  if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied)){
    return null;
  }
  return id;
}

export function issueSession(res){
  const id=randomUUID();
  const expiry=Math.floor(Date.now()/1000)+YEAR;
  const payload=`${id}.${expiry}`;
  const value=`${payload}.${sign(payload)}`;
  res.setHeader("Set-Cookie",
    `sid=${value}; Path=/; Max-Age=${YEAR}; Expires=${new Date(expiry*1000).toUTCString()}; HttpOnly; Secure; SameSite=Lax`
  );
  return id;
}

function parseBody(req){
  const contentType=String(req.headers["content-type"]||"")
    .split(";")[0].trim().toLowerCase();
  if(contentType!=="application/json"){
    throw new ApiError(415,"Expected application/json.");
  }
  if(Number(req.headers["content-length"]||0)>4096){
    throw new ApiError(413,"Request too large.");
  }
  let body=req.body;
  if(Buffer.isBuffer(body))body=body.toString("utf8");
  if(typeof body==="string"){
    if(body.length>4096)throw new ApiError(413,"Request too large.");
    try{body=JSON.parse(body);}catch{
      throw new ApiError(400,"Invalid JSON.");
    }
  }
  if(!body||typeof body!=="object"||Array.isArray(body)){
    throw new ApiError(400,"Invalid request.");
  }
  return body;
}

function checkOrigin(req){
  if(req.headers["sec-fetch-site"]==="cross-site"){
    throw new ApiError(403,"Cross-site request rejected.");
  }
  const origin=req.headers.origin;
  if(!origin)return;
  let parsed;
  try{parsed=new URL(origin);}catch{
    throw new ApiError(403,"Invalid origin.");
  }
  if(parsed.host!==req.headers.host){
    throw new ApiError(403,"Invalid origin.");
  }
}

export function endpoint(method,handler,{session=true}={}){
  return async function handle(req,res){
    try{
      if(req.method!==method){
        res.setHeader("Allow",method);
        return send(res,405,{error:"Method not allowed."});
      }
      checkOrigin(req);
      const device=readSession(req);
      if(session&&!device){
        throw new ApiError(401,"Your session has expired. Reload the game.");
      }
      const body=method==="POST"?parseBody(req):null;
      const result=await handler({req,res,device,body});
      return send(res,200,result);
    }catch(error){
      if(error instanceof ApiError){
        if(error.retryAfter){
          res.setHeader("Retry-After",String(error.retryAfter));
        }
        return send(res,error.status,{error:error.message});
      }
      return send(res,503,{error:"The river is temporarily unavailable. Please try again."});
    }
  };
}

export function unlockedFor(best){
  return STONES.filter(stone=>(stone.unlock||0)<=best).map(stone=>stone.id);
}

const PROFILE_SCRIPT=`
local name=redis.call("HGET",KEYS[1],ARGV[1])
local best=redis.call("HGET",KEYS[2],ARGV[1])
return {name or "",tonumber(best or "0")}
`;

export async function profile(device){
  const [name,value]=await evalRedis(PROFILE_SCRIPT,[PLAYERS,BEST],[device]);
  const best=Number(value)||0;
  return {name:name||null,best,unlocked:unlockedFor(best)};
}

function hash(value){
  return createHash("sha256").update(value).digest("hex");
}

function clientIP(req){
  // On Vercel these forwarding headers are populated by the platform.
  const value=req.headers["x-vercel-forwarded-for"]||
    req.headers["x-real-ip"]||req.headers["x-forwarded-for"]||
    req.socket?.remoteAddress||"unknown";
  return String(value).split(",")[0].trim().toLowerCase();
}

// Atomically apply rolling-window quotas to both the device and its IP.
// Only the device receives the additional 1.5-second throw cooldown.
const LIMIT_SCRIPT=`
local clock=redis.call("TIME")
local now=tonumber(clock[1])*1000+math.floor(tonumber(clock[2])/1000)
local window=tonumber(ARGV[1])
local maximum=tonumber(ARGV[2])
local cooldown=tonumber(ARGV[3])
local retry=0
for i=1,2 do
  redis.call("ZREMRANGEBYSCORE",KEYS[i],"-inf",now-window)
  if redis.call("ZCARD",KEYS[i])>=maximum then
    local oldest=redis.call("ZRANGE",KEYS[i],0,0,"WITHSCORES")
    retry=math.max(retry,tonumber(oldest[2])+window-now)
  end
end
if cooldown>0 then
  local last=redis.call("ZREVRANGE",KEYS[1],0,0,"WITHSCORES")
  if #last>0 then
    retry=math.max(retry,tonumber(last[2])+cooldown-now)
  end
end
if retry>0 then return math.ceil(retry) end
for i=1,2 do
  redis.call("ZADD",KEYS[i],now,ARGV[4])
  redis.call("PEXPIRE",KEYS[i],window+1000)
end
return 0
`;

export async function rateLimit(req,device,kind){
  const throwing=kind==="throw";
  const window=throwing?60000:3600000;
  const maximum=throwing?30:5;
  const base=PREFIX+"rate:"+kind+":";
  const retry=Number(await evalRedis(LIMIT_SCRIPT,[
    base+"device:"+hash(device),
    base+"ip:"+hash(clientIP(req))
  ],[window,maximum,throwing?1500:0,randomUUID()]));

  if(retry>0){
    const seconds=Math.ceil(retry/1000);
    const message=throwing
      ?retry<=1500?"Give the river a moment before throwing again.":
        `Too many throws. Try again in ${seconds} seconds.`
      :`Too many name attempts. Try again in ${Math.ceil(seconds/60)} minutes.`;
    throw new ApiError(429,message,seconds);
  }
}

export function throwKey(id){
  return PREFIX+"throw:"+id;
}

// One sorted-set member per device. Higher skip counts sort first.
// Earlier throw timestamps win ties. Scores stay below 2^53.
export const RANK_SCALE=10000000000000;

const TOP_SCRIPT=`
local ids=redis.call("ZREVRANGE",KEYS[1],0,tonumber(ARGV[1])-1)
local rows={}
for i,id in ipairs(ids) do
  local row=redis.call("HGET",KEYS[2],id)
  if row then
    table.insert(rows,row)
  end
end
local rank=redis.call("ZREVRANK",KEYS[1],ARGV[2])
local mine=redis.call("HGET",KEYS[2],ARGV[2])
return {rows,rank or -1,mine or ""}
`;

export async function top(n,device){
  const [members,rank,mine]=await evalRedis(
    TOP_SCRIPT,[BOARD,ROWS],[n,device]
  );
  const rows=(members||[]).map((value,index)=>{
    const row=JSON.parse(value);
    return {
      rank:index+1,
      name:row.name,
      stoneId:row.stoneId,
      skips:row.skips,
      time:row.time
    };
  });
  let you=null;
  if(Number(rank)>=0&&mine){
    const row=JSON.parse(mine);
    you={rank:Number(rank)+1,skips:row.skips};
  }
  return {rows,you};
}
