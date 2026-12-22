import * as THREE from "three";
import {Character} from "./character.js";
import {rngFor,clamp} from "./physics.js";
import {drawStone,styles} from "./stones.js";

const TAU=Math.PI*2;
const palettes=[
  {
    sky:["#85c9d9","#bee3dc","#ffe4a9"],
    clouds:"#fff0cf",sun:"#fff9c9",glow:"#fff4ab",
    hills:["#a9c5bc","#7fa9a0","#53877d","#356b62"],
    tree:"#225748",water:"#277789",glint:"#fff7c3"
  },{
    sky:["#6aa8ba","#f3b28b","#ffdf92"],
    clouds:"#ffe0a8",sun:"#fff5c0",glow:"#ffdb79",
    hills:["#b69b96","#947f86","#596f71","#365c5c"],
    tree:"#214c48",water:"#226373",glint:"#ffe5a1"
  },{
    sky:["#101b40","#344d79","#a78da0"],
    clouds:"#7683a9",sun:"#eaf5ea",glow:"#b1d7ff",
    hills:["#485a7a","#384b67","#293f53","#1b3644"],
    tree:"#102c38",water:"#122e4e",glint:"#c4e8ff"
  }
];

function canvas(w,h){
  const c=document.createElement("canvas");
  c.width=w;c.height=h;return c;
}
function ellipse(c,x,y,rx,ry,color){
  c.fillStyle=color;c.beginPath();
  c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();
}
function polygon(c,points,color){
  c.fillStyle=color;c.beginPath();
  points.forEach(([x,y])=>c.lineTo(x,y));
  c.closePath();c.fill();
}
function pine(c,x,y,h,color,lean=0){
  c.save();c.translate(x,y);c.rotate(lean);
  c.fillStyle=color;
  c.fillRect(-h*.023,-h,h*.046,h);
  for(let j=0;j<5;j++){
    const yy=-h+j*h*.14,w=h*(.10+j*.028);
    polygon(c,[[0,yy],[-w,yy+h*.32],[-w*.35,yy+h*.282],
      [-w*.57,yy+h*.33],[w*.6,yy+h*.33],[w*.35,yy+h*.28],
      [w,yy+h*.315]],color);
  }
  c.restore();
}
function buildLandscape(p,night){
  const w=2048,h=760;
  const el=canvas(w,h),c=el.getContext("2d");
  const random=rngFor(991);
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,p.sky[0]);g.addColorStop(.59,p.sky[1]);
  g.addColorStop(1,p.sky[2]);
  c.fillStyle=g;c.fillRect(0,0,w,h);
  const sx=w*.72,sy=h*.57;
  if(night){
    for(let i=0;i<290;i++){
      c.globalAlpha=.25+random()*.65;
      ellipse(c,random()*w,random()*h*.72,1.1,1.1,"#f6f6d8");
    }
    c.globalAlpha=1;
  }
  const glow=c.createRadialGradient(sx,sy,18,sx,sy,315);
  glow.addColorStop(0,p.glow+"b8");
  glow.addColorStop(1,p.glow+"00");
  c.fillStyle=glow;c.fillRect(0,0,w,h);
  ellipse(c,sx,sy,night?47:84,night?47:84,p.sun);
  if(night){
    ellipse(c,sx-15,sy-12,12,9,"#c8dbe0");
    ellipse(c,sx+16,sy+13,8,8,"#c8dbe0");
  }
  for(let i=0;i<33;i++){
    const x=random()*w,y=55+random()*410;
    const width=50+random()*255;
    c.globalAlpha=.12+random()*.19;
    for(let j=0;j<8;j++){
      ellipse(c,x+random()*width,y+random()*20,
        width*(.12+random()*.22),3+random()*12,p.clouds);
    }
  }
  c.globalAlpha=1;
  for(let layer=0;layer<4;layer++){
    const color=p.hills[layer];
    const ridge=[];
    const base=h*(.73+layer*.078);
    const height=x=>base-
      (Math.sin(x*.0045+layer*1.7)*39+
       Math.sin(x*.009+layer)*20+
       Math.sin(x*.016+layer*2)*8)*(1-layer*.16)
      -Math.pow(Math.abs(x/w-.65)*1.6,2)*(100-layer*9);
    for(let x=-15;x<w+20;x+=5){
      const y=height(x)+random()*4;
      ridge.push([x,y]);
      if(layer>0){
        const treeH=(7+random()*22)*layer*.66;
        pine(c,x,y+5,treeH,color,(random()-.5)*.12);
      }
    }
    polygon(c,[...ridge,[w,h],[0,h]],color);
  }
  for(let i=0;i<210;i++){
    const x=random()*w;
    const y=h-6-random()*12;
    const ht=(16+random()*55)*(.37+Math.abs(x/w-.65));
    pine(c,x,y,ht,p.tree,(random()-.5)*.1);
  }
  c.fillStyle=p.tree;c.fillRect(0,h-9,w,9);
  c.globalAlpha=.26;
  for(let i=0;i<11000;i++){
    c.fillStyle=random()>.5?"#fff6d4":"#31394a";
    c.fillRect(random()*w,random()*h,random()*1.8,.75);
  }
  c.globalAlpha=1;
  const tex=new THREE.CanvasTexture(el);
  tex.colorSpace=THREE.NoColorSpace;
  tex.generateMipmaps=false;
  tex.minFilter=THREE.LinearFilter;
  return tex;
}

const vertex=`
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=vec4(position.xy,0.0,1.0);
}`;
const fragment=`
precision highp float;
varying vec2 vUv;
uniform sampler2D morning;
uniform sampler2D sunset;
uniform sampler2D night;
uniform float t;
uniform float phase;
uniform float pan;
uniform float horizon;
uniform float aspect;
float hash(vec2 p){
  return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
    mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
vec3 landscape(vec2 uv){
  vec3 a=texture2D(morning,uv).rgb;
  vec3 b=texture2D(sunset,uv).rgb;
  vec3 c=texture2D(night,uv).rgb;
  if(phase<1.)return mix(a,b,smoothstep(0.,1.,phase));
  if(phase<2.)return mix(b,c,smoothstep(1.,2.,phase));
  return mix(c,a,smoothstep(2.,3.,phase));
}
void main(){
  vec2 uv=vUv;
  float span=clamp(aspect*.49,.42,.94);
  float x=(uv.x-.5)*span+.55+pan;
  float sy=(uv.y-horizon)/(1.-horizon);
  vec3 col;
  if(sy>=0.){
    col=landscape(vec2(x,sy));
  }else{
    float d=-sy;
    float band=floor(d*225.);
    float ripple=noise(vec2(x*48.+t*.55,band+t*.58));
    float fine=noise(vec2(x*110.-t*.9,d*350.+t*.37));
    float ry=clamp(d*.89+(ripple-.5)*(.022+d*.11),0.,.99);
    vec3 reflected=landscape(vec2(x+(fine-.5)*.014,ry));
    float darkness=1.-min(abs(phase-2.),1.);
    vec3 deep=mix(vec3(.105,.37,.405),vec3(.04,.13,.235),darkness);
    col=mix(reflected,deep,clamp(.32+d*.56,0.,.91));
    float stripe=smoothstep(.71,.88,ripple)*smoothstep(.3,.82,fine);
    float sun=exp(-abs(x-.72)*16./(.38+d));
    vec3 glint=mix(vec3(1.,.87,.55),vec3(.65,.82,1.),darkness);
    col+=glint*stripe*(.11+sun*.87);
    col+=vec3(.09,.14,.13)*smoothstep(.82,.97,fine)*.65;
    col+=glint*sun*.13*(1.-d*.6);
  }
  float grain=hash(gl_FragCoord.xy)*.018-.009;
  col+=grain;
  col*=1.-.075*dot(uv-.5,uv-.5);
  gl_FragColor=vec4(col,1.);
}`;

function paintBank(){
  const el=canvas(1200,560),c=el.getContext("2d");
  const random=rngFor(83);
  const edge=x=>65+Math.pow(x/1040,2.4)*190+Math.sin(x*.013)*9;
  const bankPath=offset=>{
    c.beginPath();c.moveTo(0,560);
    for(let x=0;x<=1080;x+=15)c.lineTo(x,edge(x)+offset);
    c.quadraticCurveTo(1210,336+offset,927,385+offset);
    c.lineTo(760,560);c.closePath();
  };
  bankPath(22);c.fillStyle="#173f45a6";c.fill();
  bankPath(7);c.fillStyle="#694e42";c.fill();
  bankPath(0);
  const grad=c.createLinearGradient(0,60,0,515);
  grad.addColorStop(0,"#9c8754");grad.addColorStop(.48,"#d0a16b");
  grad.addColorStop(1,"#887346");
  c.fillStyle=grad;c.fill();
  c.save();bankPath(0);c.clip();
  for(let i=0;i<2400;i++){
    const x=random()*1200,y=random()*550;
    const r=1+random()*5;
    ellipse(c,x,y,r,r*.46,random()>.5?"#fff1b62c":"#583c3429");
  }
  const rocks=["#88816e","#b4a787","#726e62","#d9b889","#7f8580","#9e8a71"];
  for(let i=0;i<170;i++){
    const x=random()*1150;
    const y=edge(x)+random()*255;
    const r=3+random()*20;
    ellipse(c,x+3,y+4,r*1.1,r*.52,"#493b343f");
    ellipse(c,x,y,r,r*.49,rocks[Math.floor(random()*rocks.length)]);
    ellipse(c,x-r*.15,y-r*.17,r*.59,r*.14,"#f9e7be63");
  }
  c.restore();
  for(let i=0;i<500;i++){
    const x=random()*830,y=edge(x)+random()*90;
    const length=(12+random()*43)*(1.22-x/1100);
    const colors=["#3c6641","#627b40","#879346","#c5aa4c","#345b3e"];
    const col=colors[Math.floor(random()*colors.length)];
    polygon(c,[[x-3,y],[x+(random()-.5)*39,y-length],[x+4,y]],col);
  }
  for(let i=0;i<36;i++){
    const x=random()*650,y=edge(x)-random()*15;
    ellipse(c,x,y,3.2,3.2,random()>.5?"#ffe6a4":"#fff9d3");
  }
  return el;
}

function paintFrame(){
  const el=canvas(1600,900),c=el.getContext("2d");
  const random=rngFor(112);
  function branch(x,y,angle,len,width,depth){
    const ex=x+Math.cos(angle)*len,ey=y+Math.sin(angle)*len;
    c.strokeStyle=depth>2?"#233e3b":"#344c3b";
    c.lineCap="round";c.lineWidth=width;
    c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo((x+ex)/2,(y+ey)/2-12,ex,ey);c.stroke();
    if(depth>0){
      branch(ex,ey,angle-.48+random()*.26,len*.73,width*.67,depth-1);
      branch(ex,ey,angle+.42+random()*.32,len*.68,width*.62,depth-1);
    }else{
      for(let i=0;i<18;i++){
        const px=ex+(random()-.5)*105,py=ey+(random()-.5)*48;
        c.save();c.translate(px,py);c.rotate(random()*1.8);
        ellipse(c,0,0,5+random()*12,3+random()*5,
          ["#234b40","#315c43","#4b7145","#6c8240"][Math.floor(random()*4)]);
        c.restore();
      }
    }
  }
  branch(-40,-5,.24,191,29,4);
  branch(1640,-44,2.78,146,27,4);
  branch(-25,146,-.28,99,14,3);
  return el;
}

function stickerPlane(source,order){
  const tex=new THREE.CanvasTexture(source);
  tex.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({
      map:tex,transparent:true,depthWrite:false,depthTest:false
    }));
  m.renderOrder=order;
  return m;
}

export class RiverScene {
  constructor(world,effects){
    this.renderer=new THREE.WebGLRenderer({
      canvas:world,antialias:true,alpha:false,powerPreference:"high-performance"
    });
    this.scene=new THREE.Scene();
    this.camera=new THREE.OrthographicCamera(0,1,1,0,.01,100);
    this.camera.position.z=20;
    this.uniforms={
      morning:{value:buildLandscape(palettes[0],false)},
      sunset:{value:buildLandscape(palettes[1],false)},
      night:{value:buildLandscape(palettes[2],true)},
      t:{value:0},phase:{value:1},pan:{value:0},
      horizon:{value:.43},aspect:{value:1}
    };
    const bg=new THREE.Mesh(new THREE.PlaneGeometry(2,2),
      new THREE.ShaderMaterial({
        uniforms:this.uniforms,vertexShader:vertex,fragmentShader:fragment,
        depthWrite:false,depthTest:false
      }));
    bg.frustumCulled=false;bg.renderOrder=-100;
    this.scene.add(bg);
    this.bank=stickerPlane(paintBank(),2);
    this.frame=stickerPlane(paintFrame(),60);
    this.scene.add(this.bank,this.frame);
    this.character=new Character(this.scene);
    this.effects=effects;
    this.ctx=effects.getContext("2d");
    this.rings=[];this.trail=[];
    this.stoneSprite=canvas(144,84);
    this.cam=0;
    this.phase=1;
    this.resize();
  }
  setStone(s){
    this.stone=s;
    drawStone(this.stoneSprite,s);
  }
  resize(){
    const w=this.w=innerWidth,h=this.h=innerHeight;
    const dpr=Math.min(devicePixelRatio,1.65);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w,h,false);
    this.effects.width=Math.round(w*dpr);
    this.effects.height=Math.round(h*dpr);
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    this.camera.right=w;this.camera.top=h;
    this.camera.updateProjectionMatrix();
    this.uniforms.aspect.value=w/h;
    this.uniforms.horizon.value=w<h?.46:.43;
    this.frame.scale.set(w,h,1);
    this.frame.position.set(w/2,h/2,0);
    this.unit=clamp(Math.min(w/17,h/9),22,86);
    this.charScale=clamp(Math.min(h/760,w/850),.49,1.18);
    if(w<h)this.charScale=clamp(w/670,.49,.78);
    this.waterY=h*(w<h?.69:.715);
    this.footY=this.waterY-7;
    this.originX=w*(w<h?.245:.245);
    this.handX=this.originX+this.charScale*48;
    this.bankWidth=Math.max(w*.47,this.charScale*470);
    this.bankHeight=this.bankWidth*560/1200;
  }
  worldX(x){return this.handX+x*this.unit-this.cam;}
  worldY(y){return this.waterY-y*this.unit;}
  clearRun(){this.rings=[];this.trail=[];this.cam=0;}
  splash(x,hit,sink=false){
    this.rings.push({x,age:0,hit,sink,seed:(hit+1)*143});
  }
  update(dt,t,state){
    const w=this.w,h=this.h;
    const title=state.screen==="title";
    const selecting=state.screen==="select";
    if(title)this.phase=1;
    else this.phase=(this.phase+dt/85)%3;
    const night=1-Math.min(1,Math.abs(this.phase-2));
    this.uniforms.t.value=t;
    this.uniforms.phase.value=this.phase;
    if(state.stonePos){
      const target=Math.max(0,this.handX+state.stonePos.x*this.unit-w*.56);
      this.cam=target;
    }else if(state.returning){
      this.cam*=Math.exp(-dt*6);
      if(this.cam<.6)this.cam=0;
    }else if(!state.keepCamera)this.cam=0;
    this.uniforms.pan.value=Math.min(.035,this.cam*.000008);
    const bx=this.originX-this.bankWidth*.75-this.cam;
    const by=this.footY-this.bankHeight*.38;
    this.bank.scale.set(this.bankWidth,this.bankHeight,1);
    this.bank.position.set(bx+this.bankWidth/2,h-by-this.bankHeight/2,0);
    this.bank.material.color.setRGB(1-night*.62,1-night*.51,1-night*.39);
    this.frame.material.color.setRGB(1-night*.59,1-night*.51,1-night*.35);
    let charX=this.originX-this.cam;
    if(state.walk!==undefined)charX-=(1-state.walk)*Math.min(w*.32,320);
    const footY=this.footY;
    this.character.root.visible=charX>-160 && !selecting;
    this.character.pose({
      x:charX,y:h-footY,scale:this.charScale,time:t,
      state:state.pose,progress:state.poseProgress||0,power:state.power||0
    });
    this.renderer.render(this.scene,this.camera);
    const c=this.ctx;
    c.clearRect(0,0,w,h);
    this.drawAtmosphere(c,t,night);
    if(state.aim)this.drawGuide(c,state.angle);
    if(state.stonePos){
      const p=state.stonePos;
      this.trail.push({x:p.x,y:p.y,age:0});
      this.drawFlyingStone(c,p,t);
    }
    for(const bit of this.trail)bit.age+=dt;
    this.trail=this.trail.filter(p=>p.age<.16);
    for(const ring of this.rings){
      ring.age+=dt;
      this.drawRing(c,ring);
    }
    this.rings=this.rings.filter(r=>r.age<1.15);
    if(state.pose==="happy"){
      const x=charX,y=footY-188*this.charScale;
      for(let i=0;i<8;i++){
        const a=i*TAU/8+t*.5;
        const r=(66+Math.sin(t*6+i)*13)*this.charScale;
        this.spark(c,x+Math.cos(a)*r,y+Math.sin(a)*r,
          (3+Math.sin(t*7+i)*1.5)*this.charScale,"#ffec7e");
      }
    }
  }
  spark(c,x,y,r,color){
    polygon(c,[[x,y-r*1.8],[x+r*.36,y-r*.35],[x+r*1.5,y],
      [x+r*.36,y+r*.35],[x,y+r*1.8],[x-r*.36,y+r*.35],
      [x-r*1.5,y],[x-r*.36,y-r*.35]],color);
  }
  drawAtmosphere(c,t,night){
    const w=this.w,h=this.h;
    c.save();
    c.globalAlpha=.35*(1-night);
    c.strokeStyle="#304b50";c.lineWidth=1.8;c.lineCap="round";
    for(let i=0;i<5;i++){
      const x=((t*10+i*26)%(w+220))-100;
      const y=h*.26+Math.sin(i*1.3)*19+Math.sin(t+i)*4;
      const flap=Math.sin(t*3+i)*4;
      c.beginPath();c.moveTo(x-7,y-flap);
      c.quadraticCurveTo(x-3,y-3,x,y+2);
      c.quadraticCurveTo(x+3,y-3,x+7,y-flap);c.stroke();
    }
    if(night>.05){
      for(let i=0;i<34;i++){
        const x=(Math.sin(i*65.3)*.5+.5)*w+Math.cos(t*.5+i)*22;
        const y=(.49+Math.cos(i*32.41)*.26)*h+Math.sin(t*.7+i)*14;
        c.globalAlpha=night*(.4+.38*Math.sin(t*2+i*2));
        ellipse(c,x,y,5.5,5.5,"#f6ed7140");
        ellipse(c,x,y,1.8,1.8,"#fff6a5");
      }
    }
    c.restore();
  }
  drawGuide(c,angle){
    const ox=this.handX;
    const oy=this.footY-86*this.charScale;
    const distance=Math.min(this.w*.43,this.unit*8.8)*(1-(angle-20)*.012);
    const lift=Math.tan(angle*Math.PI/180)*distance*.35;
    c.save();
    for(let i=0;i<=20;i++){
      const u=i/20,x=ox+u*distance;
      const y=oy+(this.waterY-oy)*u-4*lift*u*(1-u);
      c.globalAlpha=.85-.35*u;
      ellipse(c,x,y,i%4===0?3:1.8,i%4===0?3:1.8,
        Math.abs(angle-20)<3?"#fff29b":"#fff7d5");
    }
    c.globalAlpha=.8;c.strokeStyle="#fff4c7";c.lineWidth=2;
    c.beginPath();c.ellipse(ox+distance,this.waterY,17,4,0,0,TAU);c.stroke();
    c.restore();
  }
  drawFlyingStone(c,p,t){
    const x=this.worldX(p.x),y=this.worldY(p.y);
    c.save();
    for(const bit of this.trail){
      c.globalAlpha=(1-bit.age/.16)*.32;
      ellipse(c,this.worldX(bit.x),this.worldY(bit.y),3.5,1.5,"#fff2cf");
    }
    c.globalAlpha=1;
    ellipse(c,x,this.waterY+3,10,2.5,"#133a4a50");
    c.translate(x,y);
    c.rotate(Math.sin(t*22)*.21);
    const width=clamp(this.unit*.47,15,34);
    if(this.stone?.unlock){
      c.shadowColor=styles[this.stone.id][0];
      c.shadowBlur=12;
    }
    c.drawImage(this.stoneSprite,-width*.5,-width*.3,width,width*.6);
    c.restore();
  }
  drawRing(c,ring){
    const x=this.worldX(ring.x),y=this.waterY;
    const age=ring.age;
    if(x<-150||x>this.w+150)return;
    const k=clamp(this.unit/50,.64,1.35);
    c.save();
    c.lineWidth=2;
    for(let j=0;j<2;j++){
      const a=age-j*.13;
      if(a<0)continue;
      c.globalAlpha=Math.max(0,1-a)*.85;
      c.strokeStyle=j?"#d0f7ed":"#fff5d3";
      c.beginPath();c.ellipse(x,y,(6+56*a)*k,(2+11*a)*k,0,0,TAU);c.stroke();
    }
    const random=rngFor(ring.seed);
    for(let i=0;i<(ring.sink?6:13);i++){
      const vx=(random()-.5)*146,vy=23+random()*93;
      const dy=(-vy*age+204*age*age)*k;
      if(dy>2)continue;
      c.globalAlpha=Math.max(0,1-age*1.5);
      ellipse(c,x+vx*age*k,y+dy,1.3+random()*1.8,1.5+random()*2.3,
        i%2?"#fff9db":"#aee6dd");
    }
    c.restore();
  }
}
