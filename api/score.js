import {redis,top,send,rankScore,BOARD,MAX_SCORES,simulateThrow,validInputs,validName} from "./_lib.js";
import {createHash,randomUUID} from "node:crypto";

export default async function handler(req,res){
  if(req.method!=="POST")return send(res,405,{error:"Method not allowed."});
  let body=req.body;
  if(typeof body==="string"){try{body=JSON.parse(body)}catch{body=null}}
  if(!body||typeof body!=="object")return send(res,400,{error:"Invalid request."});
  const name=String(body.name||"").trim();
  const inputs={stoneId:body.stoneId,power:Number(body.power),angleDeg:Number(body.angleDeg),spin:Number(body.spin),seed:Number(body.seed)};
  if(!validName(name))return send(res,400,{error:"Please choose a different nickname."});
  if(!validInputs(inputs))return send(res,400,{error:"Invalid throw."});
  try{
    const ip=String(req.headers["x-forwarded-for"]||"local").split(",")[0].trim();
    const key="skipit:v1:rate:"+createHash("sha256").update(ip).digest("hex").slice(0,32);
    const count=await redis("INCR",key);
    if(count===1)await redis("EXPIRE",key,60);
    if(count>10)return send(res,429,{error:"Too many throws saved. Try again in a minute."});

    const {skips}=simulateThrow(inputs); // the server re-simulates the throw
    if(!Number.isInteger(skips)||skips<1||skips>45)return send(res,400,{error:"Skip at least once to save a score."});
    const row={id:randomUUID(),name,stoneId:inputs.stoneId,skips,time:Date.now()};
    await redis("ZADD",BOARD,rankScore(row),JSON.stringify(row));
    await redis("ZREMRANGEBYRANK",BOARD,0,-(MAX_SCORES+1));
    send(res,200,{row,rows:await top(50)});
  }catch(e){send(res,503,{error:"Leaderboard unavailable."});}
}
