import {RiverScene} from "./scene.js";
import {clamp,rngFor} from "./physics.js";
import {styles} from "./stones.js";

const TAU=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);

function ellipse(c,x,y,rx,ry,color){
  c.fillStyle=color;
  c.beginPath();
  c.ellipse(x,y,rx,ry,0,0,TAU);
  c.fill();
}

export class GameRiver extends RiverScene{
  constructor(world,effects){
    super(world,effects);
    this.world=world;
    this.motionQuery=matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced=this.motionQuery.matches;
    this.motionQuery.addEventListener?.("change",event=>{
      this.reduced=event.matches;
      if(this.reduced){
        this.confetti=[];
        this.shake=0;
        this.resetShake();
      }
    });
    this.confetti=[];
    this.shake=0;
    this.cameraMode="reset";
    this.cameraStep=0;
    this.cameraSpeed=0;
    this.lastStoneX=null;
    this.waterDragStart=0;

    const originalPose=this.character.pose.bind(this.character);
    this.character.pose=options=>{
      originalPose(options);
      this.animateCharacter(options);
    };
  }

  get cam(){
    return this._cameraPosition||0;
  }

  set cam(target){
    if(!Number.isFinite(target))target=0;
    const current=this._cameraPosition||0;
    if(this.cameraMode==="follow"){
      const dt=this.cameraStep||0;
      const response=this.reduced?35:14;
      const factor=1-Math.exp(-dt*response);
      const lead=this.reduced?0:Math.min(this.w*.075,
        Math.max(0,this.cameraSpeed||0)*.055);
      const desired=target>0?target+lead:0;
      this._cameraPosition=mix(current,desired,factor);
      // Protect the visible edge even on an unusually slow device.
      this._cameraPosition=Math.max(
        this._cameraPosition,target-this.w*.28,0
      );
    }else if(this.cameraMode==="return"){
      const dt=this.cameraStep||0;
      const next=current*Math.exp(-dt*(this.reduced?15:5.5));
      this._cameraPosition=next<.6?0:next;
    }else{
      this._cameraPosition=Math.max(0,target);
    }
  }

  resize(){
    super.resize();
    this.waterDragStart=this.h*(this.w<this.h?.54:.57);
  }

  isWaterPoint(x,y){
    if(y<this.waterDragStart||y>this.h)return false;
    const bankRight=this.originX+this.bankWidth*.25;
    if(x<bankRight&&y>this.footY-this.bankHeight*.25)return false;
    return true;
  }

  clearRun(){
    this.cameraMode="reset";
    super.clearRun();
    this.lastStoneX=null;
    this.cameraSpeed=0;
    this.shake=0;
    this.confetti=[];
    this.resetShake();
  }

  resetShake(){
    if(this.world)this.world.style.transform="";
    if(this.effects)this.effects.style.transform="";
  }

  animateCharacter(options){
    const {state,power,progress,time}=options;
    const parts=this.character.parts;
    const arm=parts.arm.group;
    const farArm=parts.farArm.group;
    const body=parts.body.group;
    const head=parts.head.group;
    const tail=parts.tail.group;
    const amplitude=this.reduced?.36:1;

    if(state==="charge"){
      const u=clamp(power,0,1);
      arm.rotation.z=-.46-2.04*smooth(u);
      arm.position.x-=10*u;
      arm.position.y-=5*u;
      farArm.rotation.z=.35+u*.75;
      body.rotation.z=.29*u;
      body.position.x-=13*u*amplitude;
      head.position.x-=10*u*amplitude;
      head.rotation.z=.12*u;
      tail.rotation.z=-.08-.25*u;
      if(u>=1&&!this.reduced){
        arm.rotation.z+=Math.sin(time*22)*.035;
      }
    }

    if(state==="throw"){
      const u=clamp(progress,0,1);
      const swing=smooth(clamp(u/.32,0,1));
      const follow=smooth(clamp((u-.32)/.68,0,1));
      const reach=Math.sin(Math.PI*u);
      arm.rotation.z=mix(-2.5,1.73,swing)+.72*follow;
      arm.position.x+=18*reach*amplitude;
      arm.position.y-=10*reach*amplitude;
      farArm.rotation.z=mix(1.05,-1.35,swing)+.6*follow;
      body.rotation.z=mix(.28,-.38,swing)+.30*follow;
      body.position.x+=(-10+26*swing-13*follow)*amplitude;
      head.position.x+=(-8+21*swing-12*follow)*amplitude;
      head.rotation.z=-.14*reach;
      tail.rotation.z=.25*reach;
      parts.leg.group.rotation.z=-.19*reach;
      parts.farLeg.group.rotation.z=.23*reach;
    }

    if(state==="sad"){
      const shrug=(.5+.5*Math.sin(time*5))*amplitude;
      arm.rotation.z=.95+.55*shrug;
      farArm.rotation.z=-.95-.55*shrug;
      arm.position.y+=7*shrug;
      farArm.position.y+=7*shrug;
      head.rotation.z=.10*Math.sin(time*3)*amplitude;
      head.position.y-=5*amplitude;
    }

    if(state==="happy"&&this.reduced){
      arm.rotation.z=2.36;
      farArm.rotation.z=-2.36;
    }
  }

  splash(x,hit,sink=false){
    super.splash(x,hit,sink);
    if(hit>=10&&!this.reduced){
      this.shake=Math.max(this.shake,Math.min(3.5,1.45+hit*.048));
    }
  }

  celebrate(){
    if(this.reduced)return;
    const colors=["#ffda57","#fff4cd","#8ae6ad","#ef9096","#90d9ff","#c3a1ff"];
    const random=rngFor(Math.floor(performance.now())>>>0);
    for(let i=0;i<76;i++){
      const a=-Math.PI*(.13+random()*.74);
      const speed=110+random()*Math.min(470,this.h*.75);
      this.confetti.push({
        x:this.w*(.28+random()*.44),
        y:this.h*(.38+random()*.12),
        vx:Math.cos(a)*speed,
        vy:Math.sin(a)*speed,
        age:0,
        life:1.3+random()*.95,
        size:3+random()*5,
        rotation:random()*TAU,
        turn:(random()-.5)*15,
        color:colors[Math.floor(random()*colors.length)]
      });
    }
  }

  drawConfetti(dt){
    if(!this.confetti.length)return;
    const c=this.ctx;
    for(const bit of this.confetti){
      bit.age+=dt;
      bit.vy+=460*dt;
      bit.vx*=Math.exp(-dt*.65);
      bit.x+=bit.vx*dt;
      bit.y+=bit.vy*dt;
      bit.rotation+=bit.turn*dt;
      c.save();
      c.globalAlpha=clamp((bit.life-bit.age)*3,0,1);
      c.translate(bit.x,bit.y);
      c.rotate(bit.rotation);
      c.fillStyle=bit.color;
      c.fillRect(-bit.size*.5,-bit.size*.25,bit.size,bit.size*.55);
      c.restore();
    }
    this.confetti=this.confetti.filter(bit=>bit.age<bit.life&&bit.y<this.h+20);
  }

  drawFlyingStone(c,p,t){
    const x=this.worldX(p.x),y=this.worldY(p.y);
    const width=clamp(this.unit*.76,24,52);
    const accent=styles[this.stone.id][2];
    c.save();
    c.lineCap="round";
    c.lineJoin="round";

    if(!this.reduced){
      for(let i=1;i<this.trail.length;i++){
        const a=this.trail[i-1],b=this.trail[i];
        const amount=clamp(1-a.age/.16,0,1);
        c.globalAlpha=amount*.58;
        c.strokeStyle=accent;
        c.lineWidth=1.2+amount*3.4;
        c.beginPath();
        c.moveTo(this.worldX(a.x),this.worldY(a.y));
        c.lineTo(this.worldX(b.x),this.worldY(b.y));
        c.stroke();
      }
    }

    c.globalAlpha=1;
    ellipse(c,x,this.waterY+3,width*.34,3,"#102f485c");
    c.translate(x,y);
    c.rotate(this.reduced?-.08:Math.sin(t*24)*.19);
    c.shadowColor=this.stone.unlock?styles[this.stone.id][0]:"#fff5c2";
    c.shadowBlur=this.stone.unlock?15:7;
    c.drawImage(this.stoneSprite,-width*.5,-width*.30,width,width*.60);
    c.shadowBlur=0;
    c.strokeStyle="#fff6d9";
    c.globalAlpha=.78;
    c.lineWidth=1.4;
    c.beginPath();
    c.moveTo(-width*.22,-width*.08);
    c.quadraticCurveTo(-width*.09,-width*.17,width*.13,-width*.11);
    c.stroke();
    c.restore();
  }

  drawRing(c,ring){
    const x=this.worldX(ring.x),y=this.waterY;
    if(x< -180||x>this.w+180)return;
    const age=ring.age;
    const growth=1+Math.min(30,ring.hit||0)*.022;
    const k=clamp(this.unit/49,.68,1.4)*growth;
    c.save();
    c.lineWidth=ring.hit>=10?2.5:2;

    for(let j=0;j<(ring.hit>=10?3:2);j++){
      const a=age-j*.105;
      if(a<0)continue;
      c.globalAlpha=Math.max(0,1-a)*.88;
      c.strokeStyle=j?"#cbf5ee":"#fff6d1";
      c.beginPath();
      c.ellipse(x,y,(7+58*a)*k,(2+11*a)*k,0,0,TAU);
      c.stroke();
    }

    if(!this.reduced){
      const random=rngFor(ring.seed);
      const count=ring.sink?8:14+Math.min(14,Math.floor(ring.hit*.7));
      for(let i=0;i<count;i++){
        const vx=(random()-.5)*153;
        const vy=32+random()*106;
        const radius=1.1+random()*1.8;
        const dy=(-vy*age+211*age*age)*k;
        if(dy>2)continue;
        c.globalAlpha=Math.max(0,1-age*1.4);
        ellipse(c,x+vx*age*k,y+dy,radius,radius*1.35,
          i%2?"#fff9db":"#aee6dd");
      }
    }
    c.restore();
  }

  update(dt,t,state){
    this.cameraStep=dt;
    if(state.stonePos){
      const sx=state.stonePos.x*this.unit;
      const velocity=this.lastStoneX===null?0:
        (sx-this.lastStoneX)/Math.max(dt,.001);
      this.cameraSpeed=mix(this.cameraSpeed||0,velocity,.28);
      this.lastStoneX=sx;
      this.cameraMode="follow";
    }else if(state.returning){
      this.cameraMode="return";
      this.lastStoneX=null;
    }else{
      this.cameraMode="reset";
      this.lastStoneX=null;
    }

    const view={...state};
    if(this.reduced&&view.pose==="happy")view.pose="idle";
    super.update(dt,t,view);
    this.drawConfetti(dt);

    if(this.shake>.08&&!this.reduced){
      const x=Math.sin(t*103)*this.shake;
      const y=Math.cos(t*89)*this.shake*.68;
      const transform=`translate3d(${x}px,${y}px,0) scale(1.01)`;
      this.world.style.transform=transform;
      this.effects.style.transform=transform;
      this.shake*=Math.exp(-dt*17);
    }else{
      this.shake=0;
      this.resetShake();
    }
  }
}
