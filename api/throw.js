import {randomBytes,randomUUID} from "node:crypto";
import {
  endpoint,ApiError,rateLimit,redis,evalRedis,BEST,
  THROW_TTL,throwKey,stoneById,simulateThrow,spinFor,unlockedFor
} from "./_lib.js";

// Progress is awarded for verified throws, even if the player chooses
// not to publish a score. The record and progress update are atomic.
const RECORD_SCRIPT=`
local best=tonumber(redis.call("HGET",KEYS[1],ARGV[1]) or "0")
local required=tonumber(ARGV[2])
if best<required then return -1 end
local stored=redis.call("SET",KEYS[2],ARGV[3],"EX",ARGV[4],"NX")
if not stored then return -2 end
local skips=tonumber(ARGV[5])
if skips>best then
  best=skips
  redis.call("HSET",KEYS[1],ARGV[1],best)
end
return best
`;

export default endpoint("POST",async({req,device,body})=>{
  await rateLimit(req,device,"throw");

  const {stoneId,power,angleDeg}=body;
  const allowed=["stoneId","power","angleDeg"];
  if(Object.keys(body).length!==3||
    Object.keys(body).some(key=>!allowed.includes(key))||
    typeof stoneId!=="string"||
    !Number.isFinite(power)||power<0||power>1||
    !Number.isFinite(angleDeg)||angleDeg<5||angleDeg>40){
    throw new ApiError(400,"Invalid throw.");
  }

  const stone=stoneById(stoneId);
  if(!stone)throw new ApiError(400,"Unknown stone.");

  const required=stone.unlock||0;
  if(required){
    const best=Number(await redis("HGET",BEST,device))||0;
    if(best<required){
      throw new ApiError(403,`This stone unlocks at ${required} skips.`);
    }
  }

  const seed=randomBytes(4).readUInt32BE(0);
  const inputs={stoneId,power,angleDeg};
  const {skips,path}=simulateThrow({
    ...inputs,spin:spinFor(power),seed
  });

  const throwId=randomUUID();
  const record={
    id:throwId,device,skips,stoneId,time:Date.now()
  };

  const best=Number(await evalRedis(
    RECORD_SCRIPT,[BEST,throwKey(throwId)],
    [device,required,JSON.stringify(record),THROW_TTL,skips]
  ));

  if(best===-1)throw new ApiError(403,"This stone is locked.");
  if(best<0)throw new ApiError(503,"Could not record this throw.");

  return {
    throwId,skips,path,inputs,best,
    unlocked:unlockedFor(best)
  };
});
