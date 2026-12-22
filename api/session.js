import {endpoint,issueSession} from "./_lib.js";

export default endpoint("GET",async({res,device})=>{
  if(!device)issueSession(res);
  return {ok:true};
},{session:false});
