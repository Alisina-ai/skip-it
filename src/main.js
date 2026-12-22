import {
  STONES,simulateThrow,sampleArc,spinFor,inGreen,clamp,
  CHARGE_SECONDS,MAX_SKIPS,throwReason
} from "./physics.js";
import {Sound} from "./audio.js";
import {Leaderboard,storage} from "./leaderboard.js";

const $=id=>document.getElementById(id);
const board=new Leaderboard(window.SKIP_API_URL||"");
const audio=new Sound(storage.get("sound",true));

let ui,river,preview,Preview;
let state="title",elapsed=0,time=0,last=performance.now();
let angle=20,power=0,chargeStarted=0,green=false;
let run=null,demo=null,demoClock=0;
let inputOwner=null,drag=null,angleTimer=null;
let lastResult=null,previousBest=0;
let stopped=false,requestVersion=0;
let saving=false;
let lastVibration=0;
let warmupDone=false;

function progress(value,text){
  $("loadingProgress").value=value;
  $("loadingPercent").textContent=value+"%";
  $("loadingText").textContent=text;
}

function nextFrame(){
  return new Promise(resolve=>requestAnimationFrame(resolve));
}

function setState(next){
  state=next;
  elapsed=0;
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
  $("sound").setAttribute("aria-label",audio.enabled?"Mute sound":"Enable sound");
}

function currentStone(){
  return ui.selected;
}

function makeRun(result){
  return {...result,t:0,index:0,ended:false,count:0};
}

function releaseInput(){
  inputOwner=null;
  drag=null;
  clearInterval(angleTimer);
  angleTimer=null;
  $("throwButton").classList.remove("pressed","sweet-charge","overcharged");
  $("controls").classList.remove("overcharged");
}

function beginSelect(){
  if(state==="pending")return;
  requestVersion++;
  releaseInput();
  setState("select");
  run=null;
  demo=null;
  river.clearRun();
  ui.show("select");
  if(!preview)preview=new Preview($("preview"));
  preview.set(currentStone());
  audio.click();
}

function goTitle(){
  if(state==="pending")return;
  requestVersion++;
  releaseInput();
  setState("title");
  run=null;
  river.clearRun();
  river.setStone(STONES[0]);
  demo=null;
  demoClock=0;
  ui.show("title");
}

function enterBank(walk=true){
  if(!board.unlocked.includes(currentStone().id)){
    ui.toast("Choose an unlocked stone.");
    return;
  }
  requestVersion++;
  releaseInput();
  ui.show("bank");
  ui.activeStone();
  storage.set("stone",currentStone().id);
  river.clearRun();
  river.setStone(currentStone());
  setState(walk&&!river.reduced?"walk":"ready");
  power=0;
  run=null;
  $("counter").hidden=true;
  $("bankStone").disabled=false;
  ui.feedback("");
  ui.updatePower(0);
  ui.updateAngle(angle);
  ui.controls(state==="ready");
  audio.click();
  board.load(5).then(()=>ui.renderBoard());
}

function startCharge(owner){
  if(state!=="ready"||ui.modalOpen||inputOwner!==null)return;
  audio.unlock();
  inputOwner=owner;
  drag=null;
  clearInterval(angleTimer);
  angleTimer=null;
  setState("charging");
  chargeStarted=performance.now();
  power=0;
  green=false;
  $("throwButton").classList.add("pressed");
  ui.hideHint();
  ui.feedback("");
}

function cancelCharge(){
  if(state==="charging"){
    setState("ready");
    power=0;
    ui.updatePower(0);
    ui.controls(true);
  }
  releaseInput();
}

function chargedPower(){
  return clamp((performance.now()-chargeStarted)/(CHARGE_SECONDS*1000),0,1);
}

async function throwStone(owner){
  if(state!=="charging"||inputOwner!==owner)return;

  power=chargedPower();
  const p=Math.round(power*10000)/10000;
  const inputs={
    stoneId:currentStone().id,power:p,angleDeg:angle
  };
  const version=++requestVersion;
  previousBest=ui.best;
  lastResult=null;

  releaseInput();
  setState("pending");
  ui.updatePower(p);
  ui.controls(false);
  $("bankStone").disabled=true;
  ui.feedback("");

  try{
    const result=await board.throwStone(inputs);
    if(version!==requestVersion)return;
    run=makeRun(result);
    setState("release");
    ui.feedback(inGreen(p)?"Perfect spin":p>.945?"Overcharged":"");
    audio.throw();
  }catch(error){
    if(version!==requestVersion)return;
    setState("ready");
    power=0;
    ui.updatePower(0);
    ui.controls(true);
    $("bankStone").disabled=false;
    ui.feedback("");
    ui.toast(error.message,4200);
    if(error.status===403||error.status===401){
      try{
        await board.refreshProfile();
        ui.syncProfile();
        river.setStone(currentStone());
      }catch{}
    }
  }
}

function finishThrow(){
  const skips=run.skips;
  setState("reaction");
  audio.sink();
  ui.count(skips);
  ui.feedback(throwReason(run.inputs,skips));

  const unlocks=STONES.filter(s=>
    s.unlock&&s.unlock>previousBest&&s.unlock<=board.best
  );
  ui.syncProfile();
  if(skips>previousBest){
    river.celebrate();
    audio.good();
  }

  if(unlocks.length){
    ui.toast("Unlocked: "+unlocks.map(s=>s.name).join(", ")+" ✦",3900);
  }else if(skips>previousBest){
    ui.toast("✦ New personal best!",2300);
  }

  lastResult={
    throwId:run.throwId,
    inputs:run.inputs,
    skips,
    previousBest,
    saved:false,
    saving:false
  };
}

async function saveResult(result,name=null){
  if(!result||result.saved||result.saving||result.skips<1)return;
  result.saving=true;
  saving=true;
  $("saveScore").disabled=true;
  $("retrySave").hidden=true;
  $("saveStatus").textContent=name?"Claiming your name…":"Saving verified score…";

  try{
    if(!board.name&&name){
      await board.claim(name);
      ui.activeStone();
      if(result===lastResult){
        $("nameForm").hidden=true;
        $("saveStatus").textContent="Saving your score…";
      }
    }

    if(!board.name)throw new Error("Choose your player name first.");
    const response=await board.save(result.throwId);
    result.saved=true;

    if(result===lastResult){
      $("nameForm").hidden=true;
      const rank=response.you?.rank;
      $("saveStatus").textContent=response.saved?
        `✓ Saved as ${board.name}${rank?` · Rank #${rank}`:""}`:
        `Playing as ${board.name} · Best score kept`;
    }
    ui.renderBoard();
    ui.activeStone();
    if(response.saved)audio.green();
  }catch(error){
    if(error.status===409||error.status===401){
      try{
        await board.refreshProfile();
        ui.syncProfile();
      }catch{}
    }
    if(result===lastResult){
      $("saveStatus").textContent=error.message;
      $("nameForm").hidden=!!board.name;
      $("retrySave").hidden=!board.name||error.status===410;
      $("saveScore").disabled=false;
    }
  }finally{
    result.saving=false;
    saving=false;
  }
}

function showResult(){
  if(!lastResult)return;
  const result=lastResult;
  ui.result(result.skips,result.inputs,result.previousBest);
  setState("result");
  if(result.skips>0&&board.name){
    void saveResult(result);
  }else if(board.name){
    $("saveStatus").textContent=`Playing as ${board.name}`;
  }
}

function vibrateSkip(hit){
  if(river.reduced||!navigator.vibrate)return;
  const now=performance.now();
  if(now-lastVibration<85)return;
  lastVibration=now;
  try{navigator.vibrate(hit>=10?17:8);}catch{}
}

function stepRun(r,dt,isDemo=false){
  if(r.ended)return null;
  let segment=r.path[r.index];
  const slow=!isDemo&&!river.reduced&&r.skips>=10&&
    segment.hit>0&&segment.hit>r.skips-3;
  r.t+=dt*(slow?.48:isDemo?.82:1);

  while(segment&&r.t>=segment.end){
    const splashX=isDemo?
      Math.min(segment.x1*.37,river.w*.41/river.unit):segment.x1;
    river.splash(splashX,segment.hit,!segment.hit);

    if(segment.hit){
      r.count=segment.hit;
      if(!isDemo){
        audio.skip(segment.hit);
        if(segment.hit>=10){
          const freq=780*Math.pow(2,Math.min(segment.hit,40)/48);
          audio.tone(freq,.20,.10,"sine",.018,freq*1.15);
          audio.tone(freq*1.5,.13,.045,"sine",.055);
        }
        vibrateSkip(segment.hit);
        ui.count(segment.hit,!river.reduced&&r.skips>=10&&
          segment.hit>r.skips-3);
      }
    }else{
      r.ended=true;
      if(!isDemo)finishThrow();
      return null;
    }

    r.index++;
    segment=r.path[r.index];
  }
  return segment?sampleArc(segment,r.t):null;
}

function update(dt){
  elapsed+=dt;
  time+=dt;
  audio.update();

  const view={screen:ui.screen,pose:"idle",angle,power};

  if(state==="title"){
    if(!river.reduced){
      demoClock+=dt;
      if(demoClock>1.65&&!demo){
        const p=.56;
        const inputs={
          stoneId:"slate",power:p,angleDeg:20,
          spin:spinFor(p),seed:94
        };
        demo=makeRun({...simulateThrow(inputs),inputs});
      }
      if(demo&&!demo.ended){
        const pos=stepRun(demo,dt,true);
        if(pos){
          view.stonePos={
            x:Math.min(pos.x*.37,river.w*.41/river.unit),
            y:pos.y
          };
        }
        view.pose=demo.t<.55?"throw":"idle";
        view.poseProgress=demo.t/.55;
      }else if(!demo&&demoClock>.96){
        view.pose="charge";
        view.power=(demoClock-.96)/.7;
      }
      if(demoClock>7.5){
        demo=null;
        demoClock=0;
        river.clearRun();
      }
    }
  }else if(state==="select"){
    preview?.update(river.reduced?0:dt,river.reduced?0:time);
  }else if(state==="walk"){
    const u=clamp(elapsed/1.12,0,1);
    view.walk=1-Math.pow(1-u,2);
    view.pose="walk";
    if(u>=1){
      setState("ready");
      ui.controls(true);
    }
  }else if(state==="ready"){
    view.aim=true;
  }else if(state==="charging"){
    power=chargedPower();
    const nowGreen=inGreen(power);
    if(nowGreen&&!green)audio.green();
    green=nowGreen;
    ui.updatePower(power);
    view.aim=true;
    view.pose="charge";
    view.power=power;
  }else if(state==="pending"){
    view.pose="charge";
    view.power=power;
    if(elapsed>.35)ui.feedback("Preparing throw…");
  }else if(state==="release"){
    view.pose="throw";
    view.poseProgress=river.reduced?.32:elapsed/.58;
    if(elapsed>=(river.reduced?.025:.18)){
      setState("flying");
      view.stonePos=sampleArc(run.path[0],0);
    }
  }else if(state==="flying"){
    view.stonePos=stepRun(run,dt);
    view.pose=elapsed<.4?"throw":"idle";
    view.poseProgress=clamp((elapsed+.18)/.58,0,1);
    view.keepCamera=true;
    if(elapsed>.85&&state==="flying")ui.feedback("");
  }else if(state==="reaction"){
    view.returning=true;
    view.pose=run.skips>=10?"happy":run.skips===0?"sad":"idle";
    if(elapsed>=.28&&!run.playedReaction){
      run.playedReaction=true;
      if(run.skips>=10&&run.skips<=previousBest)audio.good();
      else if(run.skips===0)audio.bad();
    }
    if(elapsed>(river.reduced?1.15:1.95))showResult();
  }else if(state==="result"){
    view.returning=true;
    view.pose=lastResult.skips>=10?"happy":"idle";
  }

  river.update(dt,time,view);
}

function frame(now){
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));
  last=now;
  if(!document.hidden&&!stopped){
    if(ui.modalOpen)audio.update();
    else update(dt);
  }
  requestAnimationFrame(frame);
}

function bind(id,fn){
  $(id).addEventListener("click",fn);
}

async function shareResult(){
  if(!lastResult)return;
  const text=`I skipped a stone ${lastResult.skips} times in Skip It! Can you beat me? https://skip-it-beige.vercel.app/`;
  if(navigator.share){
    try{
      await navigator.share({text});
      return;
    }catch(error){
      if(error.name==="AbortError")return;
    }
  }

  try{
    if(!navigator.clipboard?.writeText)throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(text);
    ui.toast("Challenge copied!");
  }catch{
    const field=document.createElement("textarea");
    field.value=text;
    field.style.position="fixed";
    field.style.opacity="0";
    field.style.pointerEvents="none";
    document.body.append(field);
    field.select();
    let copied=false;
    try{copied=document.execCommand("copy");}catch{}
    field.remove();
    if(copied)ui.toast("Challenge copied!");
    else window.prompt("Copy your challenge:",text);
  }
}

function canAim(){
  return !ui.modalOpen&&(state==="ready"||state==="charging");
}

function openBoard(){
  if(state==="pending")return;
  cancelCharge();
  audio.click();
  void ui.openBoard();
}

function bindInputs(){
  // iOS Safari may reject audio started on pointerdown but accept it
  // on touchend or click. Give each gesture type one synchronous
  // opportunity to unlock playback, then remove its listener.
  const unlockAudio=()=>audio.unlock();
  for(const type of ["pointerdown","touchend","click","keydown"]){
    document.addEventListener(type,unlockAudio,{
      capture:true,
      passive:true,
      once:true
    });
  }

  bind("play",beginSelect);
  bind("selectBack",goTitle);
  bind("choose",()=>{
    if(board.unlocked.includes(currentStone().id))enterBank();
  });
  bind("again",()=>enterBank(false));
  bind("change",beginSelect);
  bind("resultHome",goTitle);
  bind("bankStone",()=>{
    if(state==="ready"||state==="walk")beginSelect();
  });

  bind("sound",()=>{
    audio.toggle();
    storage.set("sound",audio.enabled);
    updateSound();
  });

  for(const id of ["scoresButton","miniBoard","resultScores"]){
    bind(id,openBoard);
  }

  $("miniBoard").addEventListener("keydown",event=>{
    if(event.key==="Enter"||event.code==="Space"){
      event.preventDefault();
      event.stopPropagation();
      openBoard();
    }
  });

  bind("closeBoard",()=>ui.closeBoard());
  bind("aboutButton",()=>{
    audio.click();
    ui.openAbout();
  });
  bind("closeAbout",()=>ui.closeAbout());

  for(const id of ["leaderboard","about"]){
    $(id).addEventListener("pointerdown",event=>{
      if(event.target!==$(id))return;
      if(id==="leaderboard")ui.closeBoard();
      else ui.closeAbout();
    });
  }

  ui.onStone=stone=>{
    preview.set(stone);
    audio.click();
  };

  const button=$("throwButton");
  button.addEventListener("pointerdown",event=>{
    if(event.button!==0||state!=="ready"||ui.modalOpen)return;
    event.preventDefault();
    event.stopPropagation();
    startCharge(event.pointerId);
    if(inputOwner===event.pointerId){
      button.setPointerCapture(event.pointerId);
    }
  });

  button.addEventListener("pointerup",event=>{
    event.preventDefault();
    void throwStone(event.pointerId);
  });

  for(const type of ["pointercancel","lostpointercapture"]){
    button.addEventListener(type,event=>{
      if(inputOwner===event.pointerId)cancelCharge();
    });
  }

  button.addEventListener("contextmenu",event=>event.preventDefault());

  // Only the world canvas can initiate aiming. A captured THROW pointer
  // never becomes an aiming pointer, even after drifting across the screen.
  $("world").addEventListener("pointerdown",event=>{
    if(!canAim()||event.button!==0||drag||
      event.pointerId===inputOwner)return;
    const rect=$("world").getBoundingClientRect();
    const x=event.clientX-rect.left;
    const y=event.clientY-rect.top;
    if(!river.isWaterPoint(x,y))return;

    const dock=$("bankDock").getBoundingClientRect();
    if(event.clientY>=dock.top&&event.clientX>=dock.left&&
      event.clientX<=dock.right)return;

    drag={id:event.pointerId,y:event.clientY,angle};
    $("world").setPointerCapture(event.pointerId);
    ui.hideHint();
  });

  window.addEventListener("pointermove",event=>{
    if(drag?.id!==event.pointerId||!canAim()||
      event.pointerId===inputOwner)return;
    setAngle(drag.angle+(drag.y-event.clientY)/8);
  });

  const endDrag=event=>{
    if(drag?.id===event.pointerId)drag=null;
  };
  window.addEventListener("pointerup",endDrag);
  window.addEventListener("pointercancel",endDrag);
  $("world").addEventListener("lostpointercapture",endDrag);

  for(const [id,dir] of [["angleUp",1],["angleDown",-1]]){
    $(id).addEventListener("pointerdown",event=>{
      if(!canAim()||event.button!==0)return;
      event.preventDefault();
      $(id).setPointerCapture(event.pointerId);
      clearInterval(angleTimer);
      setAngle(angle+dir);
      ui.hideHint();
      angleTimer=setInterval(()=>{
        if(canAim())setAngle(angle+dir);
        else clearInterval(angleTimer);
      },115);
    });

    for(const type of ["pointerup","pointercancel","lostpointercapture"]){
      $(id).addEventListener(type,()=>{
        clearInterval(angleTimer);
        angleTimer=null;
      });
    }
    $(id).addEventListener("click",event=>{
      if(event.detail===0&&canAim())setAngle(angle+dir);
    });
  }

  window.addEventListener("keydown",event=>{
    if(event.key==="Escape"){
      event.preventDefault();
      if(ui.boardOpen)ui.closeBoard();
      else if(ui.aboutOpen)ui.closeAbout();
      else if(state==="select")goTitle();
      else if(state==="charging")cancelCharge();
      else if(state==="ready"||state==="walk")beginSelect();
      else if(state==="result")goTitle();
      return;
    }

    if(ui.modalOpen){
      ui.trapFocus(event);
      return;
    }
    if(event.target instanceof HTMLInputElement||
      event.target instanceof HTMLTextAreaElement)return;

    if(event.code==="Space"&&canAim()){
      const focused=event.target;
      if(focused instanceof HTMLButtonElement&&
        !["throwButton","angleUp","angleDown"].includes(focused.id)){
        return;
      }
      event.preventDefault();
      if(!event.repeat)startCharge("space");
    }
    if(["ArrowUp","ArrowDown"].includes(event.key)&&canAim()){
      event.preventDefault();
      setAngle(angle+(event.key==="ArrowUp"?1:-1));
      ui.hideHint();
    }
  });

  window.addEventListener("keyup",event=>{
    if(event.code==="Space"&&inputOwner==="space"){
      event.preventDefault();
      void throwStone("space");
    }
  });

  window.addEventListener("blur",cancelCharge);
  document.addEventListener("visibilitychange",()=>{
    last=performance.now();
    if(document.hidden){
      cancelCharge();
    }else if(audio.enabled&&(audio.ctx||audio.silentAudio)){
      // Restore playback after Safari suspends or interrupts audio.
      audio.unlock();
    }
  });
  window.addEventListener("resize",()=>river.resize());

  bind("share",()=>void shareResult());
  bind("retrySave",()=>{
    if(lastResult&&!lastResult.saving)void saveResult(lastResult);
  });

  $("nameForm").addEventListener("submit",event=>{
    event.preventDefault();
    if(!lastResult||lastResult.saving||$("saveScore").disabled)return;
    void saveResult(lastResult,$("nickname").value.trim());
  });
}

function diagnostics(){
  const cases=[];
  for(const stone of STONES){
    for(const p of [.25,.4,.55,.7,.8,.86,.9,.94,.98,1]){
      for(const a of [5,10,15,20,25,30,40]){
        for(const seed of [1,42,1127,4294967295]){
          const inputs={
            stoneId:stone.id,power:p,angleDeg:a,spin:spinFor(p),seed
          };
          const first=simulateThrow(inputs);
          const second=simulateThrow(inputs);
          if(JSON.stringify(first)!==JSON.stringify(second)){
            throw new Error("Determinism check failed.");
          }
          if(first.path.length!==first.skips+1||first.skips>MAX_SKIPS){
            throw new Error("Flight path check failed.");
          }
          if(a>=10&&a<=30&&first.skips<1){
            throw new Error("Minimum skip check failed.");
          }
          cases.push(first.skips);
        }
      }
    }
  }
  ui.toast(`${cases.length} simulation checks passed`,4000);
}

async function boot(){
  try{
    progress(8,"Finding the perfect stone…");
    await nextFrame();

    const [riverModule,stoneModule,uiModule]=await Promise.all([
      import("./river.js"),
      import("./stones.js"),
      import("./ui.js")
    ]);

    progress(30,"Preparing your collection…");
    await nextFrame();
    Preview=stoneModule.Preview;

    let sessionError=null;
    try{
      await board.init();
    }catch(error){
      sessionError=error;
    }

    progress(46,"Painting the river…");
    await nextFrame();
    ui=new uiModule.UI(board);
    river=new riverModule.GameRiver($("world"),$("effects"));

    progress(75,"Warming up the water…");
    await nextFrame();
    river.setStone(STONES[0]);
    river.update(0,0,{screen:"title",pose:"idle",angle,power:0});
    warmupDone=true;

    progress(90,"Checking the river records…");
    if(!sessionError)await board.load(5);
    else board.error=sessionError.message;

    bindInputs();
    updateSound();
    goTitle();
    ui.renderBoard();

    progress(100,"Ready to skim!");
    await nextFrame();
    $("loading").hidden=true;
    last=performance.now();
    requestAnimationFrame(frame);

    if(sessionError){
      ui.toast("Online records unavailable. Throws will retry the connection.",5000);
    }

    if(new URLSearchParams(location.search).has("test")){
      try{diagnostics();}
      catch(error){ui.toast(error.message,6000);}
    }
  }catch{
    stopped=true;
    $("loading").hidden=false;
    $("loadingText").textContent=warmupDone?
      "Could not finish loading. Please try again.":
      "Could not start the river. Enable WebGL and reload.";
    $("loadingProgress").hidden=true;
    $("loadingPercent").hidden=true;
    $("retryLoad").hidden=false;
  }
}

$("retryLoad").addEventListener("click",()=>location.reload());
void boot();
