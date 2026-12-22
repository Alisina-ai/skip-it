import {
  endpoint,ApiError,evalRedis,throwKey,PLAYERS,BOARD,ROWS,RANK_SCALE
} from "./_lib.js";

// Check ownership and name, consume the throw exactly once, and publish
// only a player's higher score. All operations run atomically in Redis.
const SAVE_SCRIPT=`
local raw=redis.call("GET",KEYS[1])
if not raw then return {"missing","",-1} end
local record=cjson.decode(raw)
if record.device~=ARGV[1] or record.id~=ARGV[2] then
  return {"foreign","",-1}
end
local name=redis.call("HGET",KEYS[2],ARGV[1])
if not name then return {"unnamed","",-1} end
redis.call("DEL",KEYS[1])
if record.skips<1 then return {"zero","",-1} end
local saved=redis.call("HGET",KEYS[4],ARGV[1])
if saved then
  local previous=cjson.decode(saved)
  if previous.skips>=record.skips then
    local rank=redis.call("ZREVRANK",KEYS[3],ARGV[1])
    return {"unchanged",saved,rank or -1}
  end
end
local scale=tonumber(ARGV[3])
local score=record.skips*scale+(scale-record.time)
local row=cjson.encode({
  name=name,
  stoneId=record.stoneId,
  skips=record.skips,
  time=record.time
})
redis.call("HSET",KEYS[4],ARGV[1],row)
redis.call("ZADD",KEYS[3],score,ARGV[1])
local rank=redis.call("ZREVRANK",KEYS[3],ARGV[1])
return {"saved",row,rank}
`;

export default endpoint("POST",async({device,body})=>{
  const {throwId}=body;
  if(Object.keys(body).length!==1||
    typeof throwId!=="string"||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(throwId)){
    throw new ApiError(400,"Invalid throw ID.");
  }

  const [status,value,rank]=await evalRedis(
    SAVE_SCRIPT,
    [throwKey(throwId),PLAYERS,BOARD,ROWS],
    [device,throwId,RANK_SCALE]
  );

  if(status==="missing"){
    throw new ApiError(410,"This throw has expired or was already saved.");
  }
  if(status==="foreign"){
    throw new ApiError(403,"This throw belongs to another device.");
  }
  if(status==="unnamed"){
    throw new ApiError(409,"Choose your player name first.");
  }
  if(status==="zero"){
    throw new ApiError(400,"Skip at least once to save a score.");
  }

  const row=JSON.parse(value);
  row.rank=Number(rank)+1;
  return {
    saved:status==="saved",
    row,
    you:{rank:row.rank,skips:row.skips}
  };
});
