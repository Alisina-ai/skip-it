import {endpoint,ApiError,top} from "./_lib.js";

export default endpoint("GET",async({req,device})=>{
  const requested=req.query?.n??"50";
  if(typeof requested!=="string"||!["5","50"].includes(requested)){
    throw new ApiError(400,"Choose a leaderboard size of 5 or 50.");
  }
  return top(Number(requested),device);
});
