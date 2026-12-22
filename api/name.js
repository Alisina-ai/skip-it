import {
  endpoint,ApiError,rateLimit,validName,evalRedis,NAMES,PLAYERS
} from "./_lib.js";

// A single Redis operation checks both directions and claims the name.
// Concurrent requests cannot assign two names to one device or vice versa.
const CLAIM_SCRIPT=`
local existing=redis.call("HGET",KEYS[1],ARGV[1])
if existing then
  if string.lower(existing)==ARGV[2] then
    return {"ok",existing}
  end
  return {"locked",existing}
end
local owner=redis.call("HGET",KEYS[2],ARGV[2])
if owner and owner~=ARGV[1] then
  return {"taken",""}
end
redis.call("HSET",KEYS[1],ARGV[1],ARGV[3])
redis.call("HSET",KEYS[2],ARGV[2],ARGV[1])
return {"ok",ARGV[3]}
`;

export default endpoint("POST",async({req,device,body})=>{
  await rateLimit(req,device,"name");

  if(Object.keys(body).length!==1||!validName(body.name)){
    throw new ApiError(400,"Please choose a different nickname.");
  }

  const name=body.name;
  const [status,owned]=await evalRedis(
    CLAIM_SCRIPT,[PLAYERS,NAMES],[device,name.toLowerCase(),name]
  );

  if(status==="locked"){
    throw new ApiError(409,`This phone already plays as ${owned}`);
  }
  if(status==="taken"){
    throw new ApiError(409,"Name taken");
  }
  return {name:owned};
});
