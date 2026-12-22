import {top,send} from "./_lib.js";
export default async function handler(req,res){
  if(req.method!=="GET")return send(res,405,{error:"Method not allowed."});
  const n=Math.min(50,Math.max(1,parseInt(req.query.n||"50",10)||50));
  try{send(res,200,{rows:await top(n)});}
  catch(e){send(res,503,{error:"Leaderboard unavailable."});}
}
