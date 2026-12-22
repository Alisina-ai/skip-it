import {STONES,stoneById,inGreen} from "./physics.js";
import {drawStone,getDescription} from "./stones.js";
import {storage} from "./leaderboard.js";

export const $=id=>document.getElementById(id);

function element(tag,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!==undefined)el.textContent=text;
  return el;
}
function badge(rank){
  return element("span","rank rank-"+rank,rank);
}

export class UI {
  constructor(board){
    this.board=board;
    this.best=Number(storage.get("best",0))||0;
    this.selected=stoneById(storage.get("stone","slate"))||STONES[0];
    if(this.selected.unlock>this.best)this.selected=STONES[0];
    this.screen="title";
    this.boardOpen=false;
    this.toastTimer=null;
    this.grid=[];
    this.makeGrid();
    this.updateBest();
    this.renderBoard();
  }
  show(screen){
    this.screen=screen;
    for(const id of ["title","select","bank","result"]){
      $(id).hidden=id!==screen;
    }
    $("toolbar").hidden=screen==="select"||screen==="result";
    $("scoresButton").hidden=screen==="bank";
    $("toolbar").classList.toggle("bank-toolbar",screen==="bank");
    document.body.dataset.screen=screen;
    if(screen==="select")this.refreshSelection();
  }
  makeGrid(){
    STONES.forEach((s,i)=>{
      const btn=element("button","stone-tile");
      const art=element("canvas");
      art.width=192;art.height=100;
      drawStone(art,s);
      const title=element("span","stone-caption",s.name);
      const lock=element("span","lock");
      const rare=element("i","rare-star","✦");
      btn.append(art,title,lock);
      if(s.unlock)btn.append(rare);
      btn.addEventListener("click",()=>{
        this.selected=s;
        this.refreshSelection();
        this.onStone?.(s);
      });
      btn.setAttribute("aria-label",s.name);
      $("stoneGrid").append(btn);
      this.grid[i]={btn,lock};
    });
  }
  refreshSelection(){
    const s=this.selected;
    let unlocked=0;
    STONES.forEach((item,i)=>{
      const locked=(item.unlock||0)>this.best;
      if(!locked)unlocked++;
      const {btn,lock}=this.grid[i];
      btn.classList.toggle("locked",locked);
      btn.classList.toggle("selected",item===s);
      btn.setAttribute("aria-pressed",String(item===s));
      lock.textContent=locked?"🔒 "+item.unlock:"";
    });
    $("collectionInfo").textContent=`${unlocked} / ${STONES.length} collected · Your best: ${this.best}`;
    $("stoneName").textContent=s.name;
    $("rarity").textContent=s.unlock?"✦ RARE":"";
    $("stoneDescription").textContent=getDescription(s.id);
    $("stats").replaceChildren();
    for(const [key,label] of [["flat","Flatness"],["weight","Weight"],
      ["size","Size"],["grip","Spin grip"]]){
      const row=element("div","stat");
      const track=element("div","stat-track");
      const fill=element("div","stat-fill");
      fill.style.width=s[key]+"%";
      track.append(fill);
      row.append(element("span","",label),track,element("b","",s[key]));
      $("stats").append(row);
    }
    const locked=(s.unlock||0)>this.best;
    $("choose").disabled=locked;
    $("choose").textContent=locked?`Unlock at ${s.unlock} skips`:"Head to the river →";
  }
  activeStone(){
    const s=this.selected;
    drawStone($("activeStone"),s);
    $("activeName").textContent=s.name;
    $("activeSub").textContent=s.unlock?"✦ Rare stone":"Ready to skim";
  }
  updateBest(){
    $("miniBest").textContent=this.best;
    $("titleBest").textContent=this.best?`♛  Your best: ${this.best} skips`:"";
    $("boardBest").textContent=`Your best: ${this.best} skips`;
  }
  updatePower(p){
    const percent=Math.round(p*100);
    $("powerFill").style.width=percent+"%";
    $("needle").style.left=percent+"%";
    $("powerText").textContent=percent+"%";
    $("powerText").classList.toggle("green",inGreen(p));
    $("throwButton").classList.toggle("sweet-charge",inGreen(p));
    $("meterHint").textContent=inGreen(p)?"Release now!":
      p>0?"Release to throw":"Hold SPACE or THROW";
  }
  updateAngle(a){
    $("angle").textContent=Math.round(a)+"°";
    $("angle").classList.toggle("green",Math.abs(a-20)<=2);
  }
  controls(visible){
    $("controls").hidden=!visible;
    $("aimHint").hidden=!visible;
  }
  count(n,slow=false){
    $("counter").hidden=false;
    $("countValue").textContent=n;
    $("countLabel").textContent=slow?"SLOW MOTION":n===1?"SKIP":"SKIPS";
    $("counter").classList.remove("bump");
    void $("counter").offsetWidth;
    $("counter").classList.add("bump");
  }
  feedback(text){
    $("feedback").textContent=text;
    $("feedback").hidden=!text;
  }
  toast(text,duration=2300){
    clearTimeout(this.toastTimer);
    $("toast").textContent=text;
    $("toast").hidden=false;
    this.toastTimer=setTimeout(()=>$("toast").hidden=true,duration);
  }
  renderBoard(){
    const rows=this.board.rows;
    $("miniRows").replaceChildren();
    $("boardRows").replaceChildren();
    $("boardMode").textContent=this.board.online?"WORLD TOP 50":"LOCAL TOP 50";
    rows.forEach((r,i)=>{
      const full=element("div","board-row");
      full.append(badge(i+1),element("b","",r.name),
        element("span","",stoneById(r.stoneId).name),element("strong","",r.skips));
      $("boardRows").append(full);
      if(i<5){
        const row=element("div","mini-row");
        const who=element("div","mini-who");
        who.append(element("b","",r.name),element("small","",stoneById(r.stoneId).name));
        row.append(badge(i+1),who,element("strong","",r.skips));
        $("miniRows").append(row);
      }
    });
    if(!rows.length){
      $("miniRows").append(element("div","empty-mini",this.board.error?
        "Records unavailable":"Be the first!"));
      $("boardRows").append(element("div","empty-board",this.board.error?
        "Records unavailable":"No ripples yet. Make the first one!"));
    }
    $("boardStatus").textContent=this.board.error||
      (this.board.online?"Verified throws · Earlier scores win ties.":
        "Saved on this device · Earlier scores win ties.");
    this.updateBest();
  }
  async openBoard(){
    this.boardOpen=true;
    $("leaderboard").hidden=false;
    this.renderBoard();
    $("boardStatus").textContent="Loading records…";
    await this.board.load();
    this.renderBoard();
  }
  closeBoard(){
    this.boardOpen=false;
    $("leaderboard").hidden=true;
  }
  result(skips,inputs,previousBest,ask){
    const newBest=skips>previousBest;
    $("resultTag").textContent=newBest?"✦ NEW PERSONAL BEST ✦":
      skips>=15?"BEAUTIFUL THROW!":skips>=5?"NICE THROW!":"ONE MORE RIPPLE?";
    $("resultScore").textContent=skips+(skips===1?" skip!":" skips!");
    $("resultDetails").textContent=`${stoneById(inputs.stoneId).name} · ${Math.round(inputs.power*100)}% power · ${inputs.angleDeg}°`;
    $("personalBest").textContent=`♛ Your best: ${this.best} skips`;
    $("nameForm").hidden=!ask;
    $("nickname").value=storage.get("nickname","");
    $("saveScore").disabled=false;
    $("nameLabel").textContent=this.board.online?"Add your name to the leaderboard":
      "Save to this device’s leaderboard";
    $("saveStatus").textContent="";
    this.show("result");
  }
}
