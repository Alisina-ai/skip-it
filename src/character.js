import * as THREE from "three";

const ink="#272443", cream="#fff0c4", yellow="#ffda42";
const purple="#8060b8", violet="#a88adc", suit="#403664";
const dark="#22213e", pale="#e8d8ff";

function path(c,d,fill,stroke=ink,width=4){
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
}
function oval(c,x,y,w,h,fill,stroke=ink,width=4){
  c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function line(c,d,color,width=4){path(c,d,null,color,width);}
function round(c,x,y,w,h,r,fill,stroke=ink,width=4){
  c.beginPath();c.roundRect(x,y,w,h,r);
  c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function socket(c,x,y,rx,ry){
  c.beginPath();
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,r=i%2?.84:1;
    c.lineTo(x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r);
  }
  c.closePath();
  c.fillStyle="#17172c";c.fill();
  oval(c,x-4,y-7,3,4,"#4d4761",null);
}

function head(c,view){
  if(view==="side"){
    path(c,"M-41 39Q-77 24-74-16Q-71-62-26-69Q12-76 30-39Q75-34 84-2Q92 28 75 34L66 33Q75 49 61 53Q28 54-41 39Z",cream);
    path(c,"M-67 3Q-66 35-28 40L56 51Q69 52 69 44Q17 39-7 24Q-45 26-67 3Z","#e4c892",null);
    path(c,"M-7 7Q27 22 76 26L64 43Q28 37-7 7Z",dark,ink,2);
    path(c,"M4 13L12 24L19 18L26 30L33 23L40 35L47 27L54 38L61 30L67 39L73 28Q33 25 4 13Z",cream,null);
    line(c,"M-6 7Q19 19 75 26",ink,3);
    socket(c,3,-21,19,22);
    oval(c,61,4,6,9,dark,null);
    line(c,"M-7-59Q-39-45-29-25L-35-15L-29-7","#b49c79",2.5);
    line(c,"M-55-29L-49-14","#c6ad87",2.5);
    line(c,"M-42-52Q-17-69 3-58","#fffbe7",5);
  }else if(view==="front"){
    path(c,"M-58 29Q-72 5-62-23Q-54-69 0-70Q54-69 62-23Q72 5 58 29Q44 60 0 60Q-44 60-58 29Z",cream);
    path(c,"M-58 24Q-42 56 0 57Q44 55 58 24Q38 42 0 41Q-38 42-58 24Z","#e4c78e",null);
    socket(c,-31,-19,15,23);
    socket(c,31,-19,15,23);
    oval(c,-9,4,4,7,dark,null);
    oval(c,9,4,4,7,dark,null);
    path(c,"M-50 18Q0 49 50 18Q29 51 0 52Q-29 51-50 18Z",ink);
    path(c,"M-45 22L-33 35L-27 28L-16 42L-8 34L0 45L9 34L18 42L26 28L34 35L45 22Q0 43-45 22Z",cream,null);
    line(c,"M-22-63L-26-51L-21-44","#c8ad84",2);
    line(c,"M-34-53Q-5-71 25-56","#fffbe9",5);
  }else{
    path(c,"M-60 28Q-76-5-56-39Q-40-68 0-68Q45-68 60-31Q75 9 55 35Q36 56 0 56Q-42 57-60 28Z",cream);
    path(c,"M-60 17Q-49 49 0 54Q42 53 58 18Q16 39-60 17Z","#e2c58f",null);
    line(c,"M-55 7Q-3-12 57 7M-38-50L-42-20L-36-13L-47 2","#b59b76",2.7);
    line(c,"M-27-55Q-4-67 24-53","#fffceb",5);
  }
}

function torso(c,view){
  path(c,"M-34-37Q0-48 34-37L43 17Q43 48 0 49Q-43 48-43 17Z",purple);
  path(c,"M-29-32Q0-41 29-32L33 19Q31 37 0 39Q-31 37-33 19Z",suit,pale,3);
  if(view==="front"){
    round(c,-18,-16,36,33,6,dark,"#b99adb",3);
    for(let i=-1;i<=1;i++){
      line(c,`M${i*10} -21v6M${i*10} 16v6M-23 ${i*9}h6M17 ${i*9}h6`,"#ffcf57",3);
    }
    path(c,"M0-10L10 0L0 10L-10 0Z","#f8bd56",null);
    path(c,"M0-5L5 0L0 5L-5 0Z",dark,null);
  }else if(view==="back"){
    const nodes=[[-17,-17],[-4,-23],[15,-12],[-21,12],[18,17],[3,8]];
    line(c,"M-17-17V-5H-5V18M-4-23V-8H9V7M15-12V-3H20V17M-21 12H-12V21M3 8V27","#cbb6ef",2.7);
    nodes.forEach(([x,y],i)=>oval(c,x,y,3.7,3.7,i%2?"#f5ad46":"#f8dd74",null));
  }else{
    line(c,"M12-28L20-2L21 19","#ad8bd6",3);
    round(c,13,-10,9,15,2,"#f4c85f",null);
    line(c,"M-24 20Q-5 31 24 21",violet,3);
  }
  line(c,"M-29-32Q0-43 29-32",pale,4);
}
function arm(c){
  oval(c,0,0,15,16,purple,pale,3);
  oval(c,0,0,7,8,suit,null);
  path(c,"M-10 6Q-17 24-12 36L-10 44L12 44Q18 21 10 8Z",dark,pale,3);
  round(c,-16,31,32,28,10,purple,pale,3);
  path(c,"M-13 49Q-7 61 9 55L13 46Q1 51-13 49Z","#674796",null);
  line(c,"M0 39H10M1 45H12","#4b386e",2.4);
}
function leg(c){
  path(c,"M-14-3L-13 28L14 28L15-3Z",dark);
  round(c,-16,5,33,19,8,suit,"#a48acb",3);
  path(c,"M-14 22Q-4 17 14 22Q35 25 33 42Q32 50 12 50H-13Q-24 46-14 22Z",purple);
  path(c,"M-17 40Q-3 43 30 39L31 46Q25 51-12 49Z","#4c397a",null);
  for(let i=0;i<3;i++)oval(c,9+i*8,35-i*.6,5,8,cream,ink,1.8);
  line(c,"M-10 25L4 23",violet,3);
}
function tail(c){
  path(c,"M0-14Q-30-13-57-31Q-74-38-64-19Q-48 11-7 15Z",purple,pale,3);
  path(c,"M-11-8Q-39-13-57-23Q-40-2-13 7Z",suit,null);
  for(let i=0;i<3;i++)oval(c,-20-i*10,-4-i*4,2.5,2.5,"#f4c667",null);
}

const cache=new Map();

function textures(key,draw){
  if(cache.has(key))return cache.get(key);
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=512;
  const c=canvas.getContext("2d");
  c.translate(256,256);c.scale(2.5,2.5);
  c.lineCap="round";c.lineJoin="round";
  draw(c);
  const border=document.createElement("canvas");
  border.width=border.height=512;
  const b=border.getContext("2d");
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    b.drawImage(canvas,Math.cos(a)*15,Math.sin(a)*15);
  }
  b.drawImage(canvas,0,0);
  b.globalCompositeOperation="source-in";
  b.fillStyle=yellow;b.fillRect(0,0,512,512);
  const result=[canvas,border].map(source=>{
    const tex=new THREE.CanvasTexture(source);
    tex.colorSpace=THREE.SRGBColorSpace;
    return tex;
  });
  cache.set(key,result);
  return result;
}

export class Character {
  constructor(scene){
    this.root=new THREE.Group();
    scene.add(this.root);
    this.parts={};
    this.view="side";
    this.geometry=new THREE.PlaneGeometry(204.8,204.8);
    this.add("tail",tail,1);
    this.add("farLeg",leg,2);
    this.add("farArm",arm,3);
    this.add("body",c=>torso(c,"side"),4);
    this.add("leg",leg,5);
    this.add("arm",arm,6);
    this.add("head",c=>head(c,"side"),7);
  }
  add(name,draw,order){
    const group=new THREE.Group();
    const maps=textures(name,draw);
    const make=(map,z)=>{
      const mat=new THREE.MeshBasicMaterial({
        map,transparent:true,depthWrite:false,depthTest:false,
        side:THREE.DoubleSide
      });
      const m=new THREE.Mesh(this.geometry,mat);
      m.renderOrder=z;group.add(m);return m;
    };
    const edge=make(maps[1],10+order);
    const face=make(maps[0],30+order);
    this.root.add(group);
    this.parts[name]={group,edge,face};
  }
  setView(view){
    if(view===this.view)return;
    this.view=view;
    for(const [name,fn] of [["head",head],["body",torso]]){
      const maps=textures(name+view,c=>fn(c,view));
      this.parts[name].face.material.map=maps[0];
      this.parts[name].edge.material.map=maps[1];
    }
  }
  pose({x,y,scale,time,state="idle",progress=0,power=0}){
    const walk=state==="walk";
    const charge=state==="charge";
    const throwing=state==="throw";
    const happy=state==="happy";
    const sad=state==="sad";
    this.setView(happy||sad?"front":"side");
    const swing=walk?Math.sin(time*12):0;
    const jump=happy?Math.abs(Math.sin(time*6))*23:0;
    const sway=Math.sin(time*2.8)*2.5;
    const crouch=charge?power*22:0;
    const follow=throwing?Math.sin(Math.min(1,progress)*Math.PI):0;
    const bob=sway+Math.abs(swing)*6+jump-crouch;
    const front=this.view!=="side";
    this.root.position.set(x,y,1);
    this.root.scale.setScalar(scale);
    const put=(name,px,py,r=0,sx=1,sy=1)=>{
      const g=this.parts[name].group;
      g.position.set(px,py,0);
      g.rotation.z=r;
      g.scale.set(sx,sy,1);
    };
    put("tail",-26,64+bob,-.08+swing*.13,front?.44:1);
    this.parts.tail.group.visible=!happy&&!sad;
    put("farLeg",front?-16:-13,48+jump+Math.max(0,swing)*7,
      -swing*.69+(charge?.25:0),front?-1:.91,1-crouch*.009);
    put("leg",front?16:11,48+jump+Math.max(0,-swing)*7,
      swing*.69-(charge?.22:0),1,1-crouch*.009);
    put("body",follow*10,83+bob,-follow*.25+(charge?power*.25:0));
    let armRot=.5-swing*.7;
    if(charge)armRot=-1.2-power*1.1;
    if(throwing)armRot=1.65+follow*.78;
    if(happy)armRot=2.45+Math.sin(time*11)*.18;
    put("farArm",front?-35:-19,104+bob,
      happy?-armRot:front?-.4:-.47+swing*.64,-1,1);
    put("arm",front?35:1,106+bob,armRot);
    put("head",front?0:13+follow*14,156+bob,
      sad?Math.sin(time*14)*.19:
      (charge?.15*power:-follow*.21)+Math.sin(time*2.8)*.025);
    this.parts.head.face.material.color.setRGB(
      1,happy?1.13:1,happy?.74:1
    );
  }
}
