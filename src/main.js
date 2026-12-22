import {RiverScene} from "./scene.js";
import {Preview} from "./stones.js";
import {
  STONES,simulateThrow,sampleArc,spinFor,inGreen,clamp
} from "./physics.js";
import {Sound} from "./audio.js";
import {UI,$} from "./ui.js";
import {Leaderboard,storage} from "./leaderboard.js";

const board=new Leaderboard(window.SKIP_API_URL||"");
const ui=new UI(board);
const audio=new Sound(storage.get("sound",true));
let river,preview;
let state="title",elapsed=0,time=0,last=performance.now();
let angle=20,power=0,chargeTime=0,green=false;
let run=null,demo=null,demoClock=0;
let inputOwner=null,drag=null,angleTimer=null;
let lastResult=null,previousBest=ui.best;
let stopped=false;

function setState(next){
  state=next;elapsed=0;
}
function setAngle(value){
  angle=clamp(Math.round(value),5,40);
  ui.updateAngle(angle);
}
function updateSound(){
  $("soundWaves").style.display=audio.enabled?"":"none";
  $("soundCross").style.display=audio.enabled?"none":"";
  $("soundCross").removeAttribute("hidden");
  $("sound").setAttribute("aria-pressed",String(audio.enabled));
}
function makeSeed(){
  const a=new Uint32Array(1);
  crypto.getRandomValues(a);return a[0];
}
function currentStone(){
  return ui.selected;
}
function makeRun(inputs){
  const sim=simulateThrow(inputs);
  return {...sim,inputs,t:0,index:0,ended:false,count:0};
}
function beginSelect(){
  releaseInput();
  setState("select");
  run=null;demo=null;
  river.clearRun();
  ui.show("select");
  if(!preview)preview=new Preview($("preview"));
  preview.set(currentStone());
  audio.click();
}
function goTitle(){
  setState("title");
  river.clearRun();
  river.setStone(STONES[0]);
  demo=null;demoClock=0;
  ui.show("title");
}
function enterBank(walk=true){
  releaseInput();
  ui.show("bank");ui.activeStone();
  storage.set("stone",currentStone().id);
  river.clearRun();river.setStone(currentStone());
  setState(walk?"walk":"ready");
  power=0;run=null;
  $("counter").hidden=true;
  ui.feedback("");ui.updatePower(0);ui.updateAngle(angle);
  ui.controls(!walk);
  audio.click();
  board.load().then(()=>ui.renderBoard());
}
function releaseInput(){
  inputOwner=null;drag=null;
  clearInterval(angleTimer);
  $("throwButton").classList.remove("pressed","sweet-charge");
}
function startCharge(owner){
  if(state!=="ready"||ui.boardOpen||inputOwner!==null)return;
  audio.unlock();
  inputOwner=owner;
  setState("charging");chargeTime=0;power=0;green=false;
  $("throwButton").classList.add("pressed");
  $("aimHint").hidden=true;
}
function cancelCharge(){
  if(state==="charging"){
    setState("ready");power=0;
    ui.updatePower(0);ui.controls(true);
  }
  releaseInput();
}
function throwStone(owner){
  if(state!=="charging"||inputOwner!==owner)return;
  const p=Math.round(power*10000)/10000;
  const inputs={
    stoneId:currentStone().id,power:p,angleDeg:angle,
    spin:spinFor(p),seed:makeSeed()
  };
  run=makeRun(inputs);
  lastResult=null;
  previousBest=ui.best;
  releaseInput();
  setState("flying");
  ui.controls(false);
  ui.feedback(inGreen(p)?"✦ PERFECT SPIN":p<.42?"A LITTLE MORE POWER":"");
  audio.throw();
}
function finishThrow(){
  const skips=run.skips;
  setState("reaction");
  audio.sink();
  if(skips===0)ui.count(0);
  ui.feedback(skips>previousBest?"NEW BEST!":skips>=10?"BEAUTIFUL!":
    skips===0?"Try more spin":"");
  const unlocks=STONES.filter(s=>s.unlock&&s.unlock>previousBest&&s.unlock<=skips);
  ui.best=Math.max(ui.best,skips);
  storage.set("best",ui.best);
  ui.updateBest();
  if(unlocks.length){
    ui.toast("Unlocked: "+unlocks.map(s=>s.name).join(", ")+" ✦",3900);
  }
  lastResult={inputs:run.inputs,skips};
}
function showResult(){
  if(!lastResult)return;
  const {skips,inputs}=lastResult;
  const ask=skips>0&&(skips>previousBest||board.qualifies(skips));
  ui.result(skips,inputs,previousBest,ask);
  setState("result");
}
function stepRun(r,dt,isDemo=false){
  if(r.ended)return null;
  let seg=r.path[r.index];
  const slow=!isDemo&&r.skips>=10&&seg.hit>0&&seg.hit>r.skips-3;
  r.t+=dt*(slow?.42:isDemo?.82:1);
  while(seg&&r.t>=seg.end){
    river.splash(seg.x1,seg.hit,!seg.hit);
    if(seg.hit){
      r.count=seg.hit;
      if(!isDemo){
        audio.skip(seg.hit);
        ui.count(seg.hit,r.skips>=10&&seg.hit>r.skips-3);
      }
    }else{
      r.ended=true;
      if(!isDemo)finishThrow();
      return null;
    }
    r.index++;
    seg=r.path[r.index];
  }
  return seg?sampleArc(seg,r.t):null;
}

function update(dt){
  elapsed+=dt;time+=dt;
  audio.update();
  const view={screen:ui.screen,pose:"idle",angle,power};
  if(state==="title"){
    demoClock+=dt;
    if(demoClock>1.65&&!demo){
      const p=.61;
      demo=makeRun({stoneId:"slate",power:p,angleDeg:20,
        spin:spinFor(p),seed:94});
    }
    if(demo&&!demo.ended){
      const pos=stepRun(demo,dt,true);
      // The attract throw stays framed by the bank and the title.
      if(pos){
        const maxX=river.w*.41/river.unit;
        const scaled=pos.x*.37;
        view.stonePos={x:Math.min(scaled,maxX),y:pos.y};
        if(river.rings.length){
          for(const ring of river.rings){
            if(!ring.demo){
              ring.x=Math.min(ring.x*.37,maxX);ring.demo=true;
            }
          }
        }
      }
      view.pose=demo.t<.45?"throw":"idle";
      view.poseProgress=demo.t/.45;
    }else if(!demo&&demoClock>.96){
      view.pose="charge";view.power=(demoClock-.96)/.7;
    }
    if(demoClock>6.8){demo=null;demoClock=0;river.clearRun();}
  }else if(state==="select"){
    preview?.update(dt,time);
  }else if(state==="walk"){
    const u=clamp(elapsed/1.12,0,1);
    view.walk=1-Math.pow(1-u,2);
    view.pose="walk";
    if(u>=1){
      setState("ready");ui.controls(true);
    }
  }else if(state==="ready"){
    view.aim=true;
  }else if(state==="charging"){
    chargeTime+=dt;
    const wave=(chargeTime/1.16)%2;
    power=wave<1?wave:2-wave;
    power=clamp(power,0,1);
    const nowGreen=inGreen(power);
    if(nowGreen&&!green)audio.green();
    green=nowGreen;
    ui.updatePower(power);
    view.aim=true;view.pose="charge";view.power=power;
  }else if(state==="flying"){
    view.stonePos=stepRun(run,dt);
    view.pose=elapsed<.48?"throw":"idle";
    view.poseProgress=elapsed/.48;
    view.keepCamera=true;
    if(elapsed>.85&&state==="flying")ui.feedback("");
  }else if(state==="reaction"){
    view.returning=true;
    view.pose=run.skips>=8?"happy":"sad";
    if(elapsed>=.28&&!run.playedReaction){
      run.playedReaction=true;
      if(run.skips>=8)audio.good();else audio.bad();
    }
    if(elapsed>1.85)showResult();
  }else if(state==="result"){
    view.returning=true;
    view.pose=lastResult.skips>=8?"happy":"idle";
  }
  river.update(dt,time,view);
}
function frame(now){
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));
  last=now;
  if(!document.hidden&&!stopped){
    if(ui.boardOpen){
      audio.update();
    }else update(dt);
  }
  requestAnimationFrame(frame);
}

function bind(id,fn){
  $(id).addEventListener("click",fn);
}
function bindInputs(){
  document.addEventListener("pointerdown",()=>audio.unlock(),{passive:true});
  document.addEventListener("keydown",()=>audio.unlock());
  bind("play",beginSelect);
  bind("selectBack",goTitle);
  bind("choose",()=>{
    if((currentStone().unlock||0)<=ui.best)enterBank();
  });
  bind("again",()=>enterBank(false));
  bind("change",beginSelect);
  bind("sound",()=>{
    audio.toggle();storage.set("sound",audio.enabled);
    updateSound();
  });
  for(const id of ["scoresButton","miniBoard","resultScores"]){
    bind(id,()=>{
      cancelCharge();audio.click();ui.openBoard();
    });
  }
  $("miniBoard").addEventListener("keydown",e=>{
    if(e.key==="Enter"){e.preventDefault();ui.openBoard();}
  });
  bind("closeBoard",()=>ui.closeBoard());
  $("leaderboard").addEventListener("pointerdown",e=>{
    if(e.target===$("leaderboard"))ui.closeBoard();
  });
  ui.onStone=s=>{preview.set(s);audio.click();};

  const button=$("throwButton");
  button.addEventListener("pointerdown",e=>{
    if(e.button!==0)return;
    e.preventDefault();button.setPointerCapture(e.pointerId);
    startCharge(e.pointerId);
    if(inputOwner===e.pointerId)
      drag={id:e.pointerId,y:e.clientY,angle};
  });
  button.addEventListener("pointerup",e=>throwStone(e.pointerId));
  button.addEventListener("pointercancel",e=>{
    if(inputOwner===e.pointerId)cancelCharge();
  });
  button.addEventListener("lostpointercapture",e=>{
    if(inputOwner===e.pointerId)cancelCharge();
  });
  $("game").addEventListener("pointerdown",e=>{
    if(ui.boardOpen||!["ready","charging"].includes(state))return;
    if(e.target.closest("button,input,#miniBoard,#controls"))return;
    if(e.button!==0)return;
    drag={id:e.pointerId,y:e.clientY,angle};
  });
  window.addEventListener("pointermove",e=>{
    if(drag?.id!==e.pointerId||ui.boardOpen)return;
    if(state!=="ready"&&state!=="charging")return;
    setAngle(drag.angle+(drag.y-e.clientY)/6);
  });
  const endDrag=e=>{if(drag?.id===e.pointerId)drag=null;};
  window.addEventListener("pointerup",endDrag);
  window.addEventListener("pointercancel",endDrag);
  for(const [id,dir] of [["angleUp",1],["angleDown",-1]]){
    $(id).addEventListener("pointerdown",e=>{
      if(ui.boardOpen)return;
      e.preventDefault();
      $(id).setPointerCapture(e.pointerId);
      clearInterval(angleTimer);
      setAngle(angle+dir);
      angleTimer=setInterval(()=>setAngle(angle+dir),115);
    });
    for(const ev of ["pointerup","pointercancel","lostpointercapture"]){
      $(id).addEventListener(ev,()=>clearInterval(angleTimer));
    }
    $(id).addEventListener("click",e=>{
      if(e.detail===0)setAngle(angle+dir);
    });
  }
  window.addEventListener("keydown",e=>{
    if(e.target instanceof HTMLInputElement)return;
    if(e.key==="Escape"){
      if(ui.boardOpen)ui.closeBoard();
      else if(state==="select")goTitle();
      else if(state==="charging")cancelCharge();
      else if(state==="ready")beginSelect();
      return;
    }
    if(ui.boardOpen)return;
    if(e.code==="Space"&&["ready","charging"].includes(state)){
      e.preventDefault();
      if(!e.repeat)startCharge("space");
    }
    if(["ArrowUp","ArrowDown"].includes(e.key)&&
      ["ready","charging"].includes(state)){
      e.preventDefault();
      setAngle(angle+(e.key==="ArrowUp"?1:-1));
    }
  });
  window.addEventListener("keyup",e=>{
    if(e.code==="Space"&&inputOwner==="space"){
      e.preventDefault();throwStone("space");
    }
  });
  window.addEventListener("blur",cancelCharge);
  document.addEventListener("visibilitychange",()=>{
    last=performance.now();if(document.hidden)cancelCharge();
  });
  window.addEventListener("resize",()=>river.resize());
  bind("share",()=>{
    if(!lastResult)return;
    const link=location.origin+location.pathname;
    const text=`I skipped a stone ${lastResult.skips} times in Skip It. Beat me:`;
    const url="https://twitter.com/intent/tweet?text="+encodeURIComponent(text)+
      "&url="+encodeURIComponent(link);
    window.open(url,"_blank","noopener,noreferrer");
  });
  $("nameForm").addEventListener("submit",async e=>{
    e.preventDefault();
    if(!lastResult||$("saveScore").disabled)return;
    const result=lastResult;
    $("saveScore").disabled=true;
    $("saveStatus").textContent="Checking your throw…";
    try{
      await board.submit($("nickname").value,result.inputs);
      if(lastResult===result){
        $("nameForm").hidden=true;
        $("saveStatus").textContent="✓ Score saved!";
      }
      ui.renderBoard();
      audio.good();
    }catch(err){
      if(lastResult===result){
        $("saveStatus").textContent=err.name==="AbortError"?
          "The river is offline. Try again.":err.message;
        $("saveScore").disabled=false;
      }
    }
  });
}

async function diagnostics(){
  const cases=[
    [.25,20],[.40,20],[.55,20],[.60,20],[.65,20],
    [.70,20],[.75,20],[.80,20],[.84,20],[.86,20],
    [.90,20],[.94,20],[.98,20],[1,20],[.90,5],
    [.90,12],[.90,28],[.90,40],[.90,20],[.94,20]
  ];
  const rows=cases.map(([p,a],i)=>{
    const stoneId=i===18?"moon":i===19?"star":"slate";
    const input={stoneId,power:p,angleDeg:a,spin:spinFor(p),seed:1127+i};
    const a1=simulateThrow(input),a2=simulateThrow(input);
    if(JSON.stringify(a1)!==JSON.stringify(a2))throw Error("Determinism failure");
    if(a1.path.length!==a1.skips+1||a1.skips>45)throw Error("Path failure");
    return {stone:stoneId,power:p,angle:a,skips:a1.skips};
  });
  console.table(rows);
  const test=new Leaderboard("");
  const saved=storage.get("scores",[]);
  const oldName=storage.get("nickname","");
  let ok=false;
  try{
    const p=.9;
    const row=await test.submit("RiverTest",{
      stoneId:"star",power:p,angleDeg:20,spin:spinFor(p),seed:42
    });
    const loaded=await test.load();
    ok=loaded.some(r=>r.id===row.id);
  }finally{
    storage.set("scores",saved);storage.set("nickname",oldName);
  }
  console.log("Local leaderboard round trip:",ok?"PASS":"Not in Top 50");
  ui.toast("20 simulation checks complete — see console",5000);
}

try{
  river=new RiverScene($("world"),$("effects"));
  bindInputs();
  updateSound();
  goTitle();
  board.load().then(()=>ui.renderBoard());
  $("loading").hidden=true;
  requestAnimationFrame(frame);
  if(new URLSearchParams(location.search).has("test")){
    diagnostics().catch(err=>console.error("Diagnostic failure:",err));
  }
}catch(err){
  stopped=true;
  console.error(err);
  $("loading").hidden=false;
  $("loading").textContent="Could not start the river. Enable WebGL and reload.";
}
