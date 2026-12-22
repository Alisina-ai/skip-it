import {STONES,stoneById,inGreen,throwReason} from "./physics.js";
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

function focus(id){
  const el=$(id);
  if(el&&!el.hidden)el.focus({preventScroll:true});
}

export class UI{
  constructor(board){
    this.board=board;
    this.best=board.best;
    this.selected=stoneById(storage.get("stone","slate"))||STONES[0];
    this.screen="title";
    this.boardOpen=false;
    this.aboutOpen=false;
    this.toastTimer=null;
    this.hintTimer=null;
    this.hintShown=storage.get("aimHintSeen",false);
    this.grid=[];
    this.makeGrid();
    this.syncProfile();
    this.renderBoard();
  }

  get modalOpen(){
    return this.boardOpen||this.aboutOpen;
  }

  syncProfile(){
    this.best=this.board.best;
    if(!this.board.unlocked.includes(this.selected.id)){
      this.selected=STONES[0];
    }
    this.updateBest();
    this.activeStone();
    if(this.screen==="select")this.refreshSelection();
  }

  show(screen){
    this.screen=screen;
    for(const id of ["title","select","bank","result"]){
      $(id).hidden=id!==screen;
    }
    $("toolbar").hidden=screen==="select"||screen==="result";
    $("scoresButton").hidden=screen==="bank";
    $("aboutButton").hidden=screen==="bank";
    $("toolbar").classList.toggle("bank-toolbar",screen==="bank");
    document.body.dataset.screen=screen;

    if(screen==="select"){
      this.refreshSelection();
      const selected=this.grid[STONES.indexOf(this.selected)];
      selected?.btn.focus({preventScroll:true});
    }else if(screen==="result"){
      focus("again");
    }else if(screen==="title"){
      focus("play");
    }
  }

  makeGrid(){
    STONES.forEach((stone,i)=>{
      const btn=element("button","stone-tile");
      const art=element("canvas");
      art.width=192;
      art.height=100;
      drawStone(art,stone);
      const title=element("span","stone-caption",stone.name);
      const lock=element("span","lock");
      const rare=element("i","rare-star","✦");
      btn.append(art,title,lock);
      if(stone.unlock)btn.append(rare);
      btn.addEventListener("click",()=>{
        this.selected=stone;
        this.refreshSelection();
        this.onStone?.(stone);
      });
      btn.setAttribute("aria-label",stone.name);
      $("stoneGrid").append(btn);
      this.grid[i]={btn,lock};
    });
  }

  refreshSelection(){
    const s=this.selected;
    let unlocked=0;
    STONES.forEach((item,i)=>{
      const locked=!this.board.unlocked.includes(item.id);
      if(!locked)unlocked++;
      const {btn,lock}=this.grid[i];
      btn.classList.toggle("locked",locked);
      btn.classList.toggle("selected",item===s);
      btn.setAttribute("aria-pressed",String(item===s));
      btn.setAttribute("aria-label",locked?
        `${item.name}, unlock at ${item.unlock} skips`:item.name);
      lock.textContent=locked?"🔒 "+item.unlock:"";
    });
    $("collectionInfo").textContent=
      `${unlocked} / ${STONES.length} collected · Your best: ${this.best}`;
    $("stoneName").textContent=s.name;
    $("rarity").textContent=s.unlock?"✦ RARE":"";
    $("stoneDescription").textContent=getDescription(s.id);
    $("stats").replaceChildren();

    for(const [key,label] of [
      ["flat","Flatness"],["weight","Weight"],
      ["size","Size"],["grip","Spin grip"]
    ]){
      const row=element("div","stat");
      const track=element("div","stat-track");
      const fill=element("div","stat-fill");
      fill.style.width=s[key]+"%";
      track.append(fill);
      row.append(element("span","",label),track,element("b","",s[key]));
      $("stats").append(row);
    }

    const locked=!this.board.unlocked.includes(s.id);
    $("choose").disabled=locked;
    $("choose").textContent=locked?
      `Unlock at ${s.unlock} skips`:"Head to the river →";
  }

  activeStone(){
    const s=this.selected;
    drawStone($("activeStone"),s);
    $("activeName").textContent=s.name;
    $("activeSub").textContent=this.board.name||
      (s.unlock?"✦ Rare stone":"Ready to skim");
    $("bankStone").title=this.board.name?
      `${this.board.name} · ${s.name} · Change stone`:
      `${s.name} · Change stone`;
  }

  updateBest(){
    $("miniBest").textContent=this.best;
    $("titleBest").textContent=this.best?
      `♛  Your best: ${this.best} skips`:"";
    const rank=this.board.you?.rank;
    const name=this.board.name;
    $("boardBest").textContent=
      `${name||"Your best"} · ${this.best} skips`+
      (rank?` · Rank #${rank}`:"");
  }

  updatePower(power){
    const percent=Math.round(power*100);
    const green=inGreen(power);
    const overcharged=power>=1;
    $("powerFill").style.width=(power*100)+"%";
    $("needle").style.left=(power*100)+"%";
    $("powerText").textContent=percent+"%";
    $("powerText").classList.toggle("green",green);
    $("throwButton").classList.toggle("sweet-charge",green);
    $("throwButton").classList.toggle("overcharged",overcharged);
    $("controls").classList.toggle("overcharged",overcharged);
    $("meterHint").textContent=overcharged?"Overcharged!":
      green?"Release now!":power>0?"Release to throw":"Hold SPACE or THROW";
  }

  updateAngle(value){
    $("angle").textContent=Math.round(value)+"°";
    $("angle").classList.toggle("green",value>=15&&value<=25);
  }

  hideHint(){
    clearTimeout(this.hintTimer);
    $("aimHint").hidden=true;
  }

  controls(visible){
    $("controls").hidden=!visible;
    if(!visible){
      this.hideHint();
      return;
    }
    if(!this.hintShown){
      this.hintShown=true;
      storage.set("aimHintSeen",true);
      $("aimHint").hidden=false;
      clearTimeout(this.hintTimer);
      this.hintTimer=setTimeout(()=>this.hideHint(),6500);
    }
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
    $("boardMode").textContent=this.board.online?
      "WORLD RIVER RECORDS":"ON THIS DEVICE";

    rows.slice(0,50).forEach((r,i)=>{
      const rank=r.rank||i+1;
      const stone=stoneById(r.stoneId);
      if(!stone)return;

      const full=element("div","board-row");
      if(this.board.name&&r.name===this.board.name){
        full.classList.add("my-row");
      }
      full.append(
        badge(rank),
        element("b","",r.name),
        element("span","",stone.name),
        element("strong","",r.skips)
      );
      $("boardRows").append(full);

      if(i<5){
        const row=element("div","mini-row");
        const who=element("div","mini-who");
        who.append(
          element("b","",r.name),
          element("small","",stone.name)
        );
        row.append(badge(rank),who,element("strong","",r.skips));
        $("miniRows").append(row);
      }
    });

    if(!rows.length){
      $("miniRows").append(element("div","empty-mini",this.board.error?
        "Unavailable":"Be the first!"));
      $("boardRows").append(element("div","empty-board",this.board.error?
        "Records unavailable":"No ripples yet. Make the first one!"));
    }

    $("boardStatus").textContent=this.board.error||
      (this.board.online?
        "Verified throws · One best per player · Earlier scores win ties.":
        "Saved on this device · Earlier scores win ties.");
    this.updateBest();
  }

  beginModal(id){
    this.previousFocus=document.activeElement;
    $(this.screen).hidden=true;
    $("toolbar").hidden=true;
    $(id).hidden=false;
  }

  endModal(id){
    $(id).hidden=true;
    $(this.screen).hidden=false;
    $("toolbar").hidden=this.screen==="result"||this.screen==="select";
    if(this.previousFocus?.isConnected){
      this.previousFocus.focus({preventScroll:true});
    }
    this.previousFocus=null;
  }

  async openBoard(){
    if(this.modalOpen)return;
    this.boardOpen=true;
    this.beginModal("leaderboard");
    this.renderBoard();
    $("boardRows").scrollTop=0;
    $("boardStatus").textContent="Loading records…";
    focus("closeBoard");
    await this.board.load(50);
    this.renderBoard();
  }

  closeBoard(){
    if(!this.boardOpen)return;
    this.boardOpen=false;
    this.endModal("leaderboard");
  }

  openAbout(){
    if(this.modalOpen)return;
    this.aboutOpen=true;
    this.beginModal("about");
    focus("closeAbout");
  }

  closeAbout(){
    if(!this.aboutOpen)return;
    this.aboutOpen=false;
    this.endModal("about");
  }

  trapFocus(event){
    if(!this.modalOpen||event.key!=="Tab")return;
    const root=$(this.boardOpen?"leaderboard":"about");
    const entries=[...root.querySelectorAll(
      'button:not([disabled]),a[href],input,[tabindex="0"]'
    )].filter(el=>!el.hidden&&el.getClientRects().length);

    if(!entries.length)return;
    const first=entries[0],last=entries[entries.length-1];
    if(event.shiftKey&&document.activeElement===first){
      event.preventDefault();
      last.focus();
    }else if(!event.shiftKey&&document.activeElement===last){
      event.preventDefault();
      first.focus();
    }
  }

  result(skips,inputs,previousBest){
    const newBest=skips>previousBest;
    $("resultTag").textContent=newBest?"✦ NEW PERSONAL BEST ✦":
      skips>=15?"BEAUTIFUL THROW!":
      skips>=5?"NICE THROW!":"ONE MORE RIPPLE?";
    $("resultScore").textContent=skips+(skips===1?" skip!":" skips!");
    $("resultDetails").textContent=
      `${stoneById(inputs.stoneId).name} · ${Math.round(inputs.power*100)}% power · ${inputs.angleDeg}°`;
    $("resultReason").textContent=throwReason(inputs,skips);
    $("personalBest").textContent=`♛ Your best: ${this.best} skips`;
    $("nameForm").hidden=skips<1||!!this.board.name;
    $("nickname").value="";
    $("saveScore").disabled=false;
    $("nameLabel").textContent="Choose your player name";
    $("saveStatus").textContent="";
    $("retrySave").hidden=true;
    this.show("result");
    $("result").querySelector(".panel").scrollTop=0;
  }
}
