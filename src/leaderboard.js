import {simulateThrow,validInputs,stoneById} from "./physics.js";

const prefix="skip-it-v1:";
const memory=new Map();

export const storage={
  get(key,fallback=null){
    try{
      const v=localStorage.getItem(prefix+key);
      if(v!==null)return JSON.parse(v);
    }catch{}
    return memory.has(key)?memory.get(key):fallback;
  },
  set(key,value){
    memory.set(key,value);
    try{localStorage.setItem(prefix+key,JSON.stringify(value));}catch{}
  }
};

export function validName(name){
  if(typeof name!=="string"||!/^[A-Za-z0-9_]{1,16}$/.test(name))return false;
  const normalized=name.toLowerCase().replaceAll("_","")
    .replaceAll("0","o").replaceAll("1","i").replaceAll("3","e")
    .replaceAll("4","a").replaceAll("5","s").replaceAll("7","t");
  return !/(https?|www|dotcom|discordgg|fuck|shit|bitch|cunt|nigg|fagg|asshole|dickhead|porn|rape|nazi|whore)/i.test(normalized);
}

export function sortRows(rows){
  return rows.sort((a,b)=>b.skips-a.skips||a.time-b.time||
    String(a.id).localeCompare(String(b.id))).slice(0,50);
}

export class Leaderboard {
  constructor(url=""){
    this.url=url.trim().replace(/\/+$/,"");
    this.online=!!this.url;
    this.rows=[];
    this.error="";
  }
  async request(path,options={}){
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),7500);
    try{
      const response=await fetch(this.url+path,{...options,signal:ctrl.signal});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Leaderboard unavailable.");
      return data;
    }finally{clearTimeout(timer);}
  }
  async load(){
    this.error="";
    try{
      const data=this.online?await this.request("/top?n=50"):
        {rows:storage.get("scores",[])};
      if(!Array.isArray(data.rows))throw new Error("Invalid leaderboard response.");
      const rows=data.rows.filter(r=>validName(r.name)&&stoneById(r.stoneId)&&
        Number.isInteger(r.skips)&&Number.isFinite(r.time));
      this.rows=sortRows(rows);
    }catch{
      this.error="Could not reach the river records. Try again shortly.";
    }
    return this.rows;
  }
  qualifies(skips){
    return skips>0&&(this.rows.length<5||skips>this.rows[4].skips);
  }
  async submit(name,inputs){
    name=name.trim();
    if(!validName(name))throw new Error("Please choose a different nickname.");
    if(!validInputs(inputs))throw new Error("Invalid throw.");
    const {skips}=simulateThrow(inputs);
    if(skips<1)throw new Error("Skip at least once to save a score.");
    let row;
    if(this.online){
      const response=await this.request("/score",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name,...inputs})
      });
      row=response.row;
      if(!row||row.skips!==skips)throw new Error("Score verification failed.");
    }else{
      row={
        name,stoneId:inputs.stoneId,skips,time:Date.now(),
        id:globalThis.crypto?.randomUUID?.()||String(Math.random())
      };
      this.rows=storage.get("scores",[]);
    }
    this.rows=sortRows([...this.rows.filter(r=>r.id!==row.id),row]);
    if(!this.online)storage.set("scores",this.rows);
    storage.set("nickname",name);
    return row;
  }
}
