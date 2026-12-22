import {
  STONES,MAX_SKIPS,simulateThrow,spinFor,stoneById
} from "./physics.js";

const prefix="skip-it-v2:";
const memory=new Map();

export const storage={
  get(key,fallback=null){
    try{
      const value=localStorage.getItem(prefix+key);
      if(value!==null)return JSON.parse(value);
    }catch{}
    return memory.has(key)?memory.get(key):fallback;
  },
  set(key,value){
    memory.set(key,value);
    try{localStorage.setItem(prefix+key,JSON.stringify(value));}catch{}
  },
  remove(key){
    memory.delete(key);
    try{localStorage.removeItem(prefix+key);}catch{}
  }
};

export function validName(name){
  if(typeof name!=="string"||!/^[A-Za-z0-9_]{1,16}$/.test(name)){
    return false;
  }
  const normalized=name.toLowerCase().replaceAll("_","")
    .replaceAll("0","o").replaceAll("1","i").replaceAll("3","e")
    .replaceAll("4","a").replaceAll("5","s").replaceAll("7","t");
  return !/(https?|www|dotcom|dotnet|dotorg|discordgg|tmejoin|bitly|fuck|shit|bitch|cunt|nigg|fagg|asshole|dickhead|porn|rape|nazi|whore)/i.test(normalized);
}

export function sortRows(rows){
  return [...rows].sort((a,b)=>
    b.skips-a.skips||a.time-b.time||
    String(a.name).localeCompare(String(b.name))
  ).map((row,index)=>({...row,rank:index+1}));
}

function validRow(row){
  return !!row&&validName(row.name)&&!!stoneById(row.stoneId)&&
    Number.isInteger(row.skips)&&row.skips>=1&&row.skips<=MAX_SKIPS&&
    Number.isFinite(row.time);
}

function randomSeed(){
  const values=new Uint32Array(1);
  globalThis.crypto.getRandomValues(values);
  return values[0];
}

function localId(){
  return globalThis.crypto?.randomUUID?.()||
    `${Date.now()}-${randomSeed()}-${randomSeed()}`;
}

function localProfile(){
  const best=Math.max(0,Math.min(MAX_SKIPS,
    Math.floor(Number(storage.get("best",0))||0)
  ));
  const name=storage.get("nickname",null);
  return {
    name:validName(name)?name:null,
    best,
    unlocked:STONES.filter(stone=>(stone.unlock||0)<=best)
      .map(stone=>stone.id)
  };
}

function validateRun(run){
  if(!run||typeof run.throwId!=="string"||
    !Number.isInteger(run.skips)||run.skips<0||run.skips>MAX_SKIPS||
    !Array.isArray(run.path)||run.path.length!==run.skips+1||
    !run.inputs||!stoneById(run.inputs.stoneId)||
    !Number.isFinite(run.inputs.power)||
    !Number.isFinite(run.inputs.angleDeg)){
    throw new Error("Invalid throw response.");
  }
  let previous=0;
  for(let i=0;i<run.path.length;i++){
    const segment=run.path[i];
    if(!segment||
      ![segment.x0,segment.x1,segment.y0,segment.height,
        segment.start,segment.end].every(Number.isFinite)||
      segment.start!==previous||segment.end<=segment.start||
      segment.x1<=segment.x0||
      segment.hit!==(i<run.skips?i+1:0)){
      throw new Error("Invalid flight path.");
    }
    previous=segment.end;
  }
  return run;
}

export class Leaderboard{
  constructor(url=""){
    this.url=String(url).trim().replace(/\/+$/,"");
    this.online=!!this.url;
    this.rows=[];
    this.you=null;
    this.name=null;
    this.best=0;
    this.unlocked=STONES.filter(s=>!s.unlock).map(s=>s.id);
    this.error="";
    this.ready=false;
    this.loadingSession=null;
    this.loadVersion=0;
    this.localThrows=new Map();
    if(!this.online)this.applyProfile(localProfile());
  }

  applyProfile(profile){
    if(!profile||!Number.isInteger(profile.best)||
      profile.best<0||profile.best>MAX_SKIPS||
      !Array.isArray(profile.unlocked)||
      (profile.name!==null&&!validName(profile.name))){
      throw new Error("Invalid player profile.");
    }
    this.name=profile.name;
    this.best=profile.best;
    this.unlocked=profile.unlocked.filter(id=>!!stoneById(id));
    this.ready=true;
  }

  async request(path,options={}){
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),12000);
    try{
      const response=await fetch(this.url+path,{
        cache:"no-store",
        credentials:"same-origin",
        ...options,
        signal:ctrl.signal
      });
      let data;
      try{data=await response.json();}catch{
        throw new Error("The river service is unavailable.");
      }
      if(!response.ok){
        const error=new Error(data.error||"The river service is unavailable.");
        error.status=response.status;
        if(response.status===401)this.ready=false;
        throw error;
      }
      return data;
    }catch(error){
      if(error.name==="AbortError"){
        throw new Error("The river took too long to respond. Try again.");
      }
      if(error instanceof TypeError){
        throw new Error("Check your connection and try again.");
      }
      throw error;
    }finally{
      clearTimeout(timer);
    }
  }

  post(path,body){
    return this.request(path,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body)
    });
  }

  async init(){
    if(this.ready)return this;
    if(this.loadingSession)return this.loadingSession;

    this.loadingSession=(async()=>{
      if(this.online){
        await this.request("/session");
        this.applyProfile(await this.request("/me"));
      }else{
        this.applyProfile(localProfile());
      }
      return this;
    })();

    try{return await this.loadingSession;}
    finally{this.loadingSession=null;}
  }

  async refreshProfile(){
    if(!this.online){
      this.applyProfile(localProfile());
    }else if(!this.ready){
      await this.init();
    }else{
      this.applyProfile(await this.request("/me"));
    }
    return this;
  }

  async load(n=50){
    const version=++this.loadVersion;
    this.error="";
    try{
      await this.init();
      let rows,you;
      if(this.online){
        const data=await this.request("/top?n="+(n===5?5:50));
        if(!Array.isArray(data.rows))throw new Error("Invalid records.");
        rows=data.rows.filter(validRow);
        you=data.you||null;
      }else{
        const stored=storage.get("scores",[]);
        rows=sortRows(Array.isArray(stored)?stored.filter(validRow):[]);
        const mine=rows.find(r=>r.name===this.name);
        you=mine?{rank:mine.rank,skips:mine.skips}:null;
        rows=rows.slice(0,n);
      }
      if(version===this.loadVersion){
        this.rows=rows;
        this.you=you;
      }
    }catch(error){
      if(version===this.loadVersion){
        this.error=error.message||"Could not load the river records.";
      }
    }
    return this.rows;
  }

  async claim(name){
    await this.init();
    if(!validName(name)){
      throw new Error("Please choose a different nickname.");
    }

    if(this.online){
      const data=await this.post("/name",{name});
      this.name=data.name;
    }else{
      const existing=localProfile().name;
      if(existing&&existing.toLowerCase()!==name.toLowerCase()){
        throw new Error(`This phone already plays as ${existing}`);
      }
      this.name=existing||name;
      storage.set("nickname",this.name);
    }
    return this.name;
  }

  async throwStone(values){
    await this.init();
    const inputs={
      stoneId:values.stoneId,
      power:values.power,
      angleDeg:values.angleDeg
    };

    if(!this.unlocked.includes(inputs.stoneId)){
      throw new Error("This stone is locked.");
    }

    let result;
    if(this.online){
      result=validateRun(await this.post("/throw",inputs));
      if(Number.isInteger(result.best)&&Array.isArray(result.unlocked)){
        this.applyProfile({
          name:this.name,best:result.best,unlocked:result.unlocked
        });
      }
    }else{
      const simulation=simulateThrow({
        ...inputs,spin:spinFor(inputs.power),seed:randomSeed()
      });
      const throwId=localId();
      const time=Date.now();
      for(const [id,record] of this.localThrows){
        if(record.time<time-600000)this.localThrows.delete(id);
      }
      this.localThrows.set(throwId,{
        time,stoneId:inputs.stoneId,skips:simulation.skips
      });
      this.best=Math.max(this.best,simulation.skips);
      storage.set("best",this.best);
      this.applyProfile(localProfile());
      result={
        ...simulation,inputs,throwId,best:this.best,
        unlocked:[...this.unlocked]
      };
    }
    return result;
  }

  async save(throwId){
    await this.init();
    if(!this.name)throw new Error("Choose your player name first.");

    let result;
    if(this.online){
      result=await this.post("/score",{throwId});
    }else{
      const record=this.localThrows.get(throwId);
      if(!record||Date.now()-record.time>600000){
        throw new Error("This throw has expired or was already saved.");
      }
      this.localThrows.delete(throwId);
      if(record.skips<1)throw new Error("Skip at least once to save a score.");

      const stored=storage.get("scores",[]);
      let rows=Array.isArray(stored)?stored.filter(validRow):[];
      const existing=rows.find(row=>
        row.name.toLowerCase()===this.name.toLowerCase()
      );
      const saved=!existing||record.skips>existing.skips;
      if(saved){
        rows=rows.filter(row=>row.name.toLowerCase()!==this.name.toLowerCase());
        rows.push({...record,name:this.name});
      }
      rows=sortRows(rows).slice(0,50);
      storage.set("scores",rows);
      const row=rows.find(r=>r.name===this.name);
      result={
        saved,row,
        you:row?{rank:row.rank,skips:row.skips}:null
      };
    }

    if(result.you)this.you=result.you;
    await this.load(50);
    return result;
  }
}
