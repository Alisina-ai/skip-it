import * as THREE from "three";
import {STONES,rngFor,clamp} from "./physics.js";

export const styles = {
  slate:["#829ba7","#354955","#c4d2d3","A riverbank classic. Balanced and dependable."],
  shale:["#91a8a1","#455e5c","#d7e1ce","Thin layers, light in the hand."],
  sandstone:["#e4ab70","#925b3c","#ffdda4","A warm, grippy disc of golden sand."],
  basalt:["#697380","#242e39","#b5b8b9","Dense volcanic rock. Flies straight, sinks early."],
  jade:["#62c4a0","#165b53","#bef6c9","Polished green with a steady glide."],
  obsidian:["#625d83","#171c38","#c0bae2","A razor-thin slice of volcanic glass."],
  marble:["#e9e3d9","#888d98","#ffffff","Cool, smooth and a little weighty."],
  quartz:["#efb6c6","#a0607a","#ffe9f2","Cloudy pink crystal with a gentle touch."],
  flint:["#a8a9a0","#485563","#e9e6d6","Sharp edges give excellent spin."],
  fossil:["#d2ad78","#77523d","#ffe5ac","An ancient spiral in a flat slab."],
  heart:["#ef7f80","#9d3e58","#ffdbbc","A little love goes a long way."],
  lucky:["#b8beb2","#586e6b","#f6f0d1","A naturally worn hole for good luck."],
  moon:["#b8e6ff","#5d70bf","#f4ffff","Moonlit mineral with exceptional lift."],
  sun:["#ffbf48","#b74e30","#fff3a3","Captures the last warmth of sunset."],
  aurora:["#54eac8","#31518e","#ebffb3","Northern lights trapped in polished jade."],
  star:["#9789ff","#382d85","#fff5bd","A fragment of the night sky. Unmatched spin."]
};

export const getDescription = id => styles[id][3];

function outline(s) {
  const random = rngFor(1000+STONES.indexOf(s)*37);
  const points = [];
  const count = s.id === "heart" ? 64 : 36;
  const phase = random()*6;
  for(let i=0;i<count;i++) {
    const a = i/count*Math.PI*2;
    if(s.id==="heart") {
      const x = Math.pow(Math.sin(a),3);
      const y = (13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-
        Math.cos(4*a))/17;
      points.push([x,y*.88+.08]);
    } else {
      const r = 1+.045*Math.sin(3*a+phase)+.025*Math.cos(5*a)+
        (random()-.5)*(s.id==="basalt"?.085:.025);
      points.push([Math.cos(a)*r,Math.sin(a)*r*.79]);
    }
  }
  return points;
}

function contour(ctx,points) {
  ctx.beginPath();
  points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
}

function paintFace(ctx,s) {
  const [light,dark,accent] = styles[s.id];
  const random = rngFor(891+STONES.indexOf(s)*887);
  const g = ctx.createLinearGradient(-.5,-1,.7,1);
  g.addColorStop(0,accent);
  g.addColorStop(.30,light);
  g.addColorStop(1,dark);
  ctx.fillStyle=g;
  ctx.fillRect(-1.3,-1.3,2.6,2.6);
  for(let i=0;i<340;i++) {
    ctx.globalAlpha=.05+random()*.22;
    ctx.fillStyle=random()>.5?accent:dark;
    ctx.beginPath();
    ctx.ellipse(random()*2.3-1.15,random()*2.1-1.05,
      .006+random()*.032,.003+random()*.013,random(),0,Math.PI*2);
    ctx.fill();
  }
  ctx.globalAlpha=1;
  if(["slate","shale","marble","jade","flint","aurora","obsidian"].includes(s.id)){
    for(let j=0;j<5;j++){
      ctx.beginPath();
      ctx.moveTo(-1.2,j*.28-.65);
      ctx.bezierCurveTo(-.43,j*.31-.98,.35,j*.24-.15,1.2,j*.27-.54);
      ctx.strokeStyle=j%2?dark:accent;
      ctx.globalAlpha=.23;
      ctx.lineWidth=.014+random()*.029;
      ctx.stroke();
    }
  }
  ctx.globalAlpha=1;
  if(s.id==="fossil"){
    ctx.strokeStyle=dark;
    ctx.lineWidth=.037;
    ctx.beginPath();
    for(let i=0;i<185;i++){
      const a=i*.095,r=i*.0036;
      ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    ctx.stroke();
    for(let i=60;i<185;i+=4){
      const a=i*.095,r=i*.0036;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);
      ctx.lineTo(Math.cos(a+.15)*(r-.18),Math.sin(a+.15)*(r-.18));
      ctx.stroke();
    }
  }
  if(s.unlock){
    ctx.strokeStyle=accent;
    ctx.fillStyle=accent;
    ctx.lineWidth=.025;
    for(let i=0;i<11;i++){
      const x=random()*1.55-.78,y=random()*1.1-.55;
      const r=.025+.05*random();
      ctx.beginPath();
      ctx.moveTo(x-r,y);ctx.lineTo(x+r,y);
      ctx.moveTo(x,y-r);ctx.lineTo(x,y+r);
      ctx.stroke();
    }
    ctx.beginPath();
    if(s.id==="moon"){
      ctx.arc(0,0,.39,0,Math.PI*2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(.15,-.09,.32,0,Math.PI*2);
      ctx.fillStyle=light;
      ctx.fill();
    }else if(s.id==="sun"){
      ctx.arc(0,0,.29,0,Math.PI*2);
      ctx.fill();
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a)*.37,Math.sin(a)*.37);
        ctx.lineTo(Math.cos(a)*.51,Math.sin(a)*.51);
        ctx.stroke();
      }
    }else{
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5-Math.PI/2,r=i%2?.2:.48;
        ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
      }
      ctx.closePath();ctx.fill();
    }
  }
  ctx.globalAlpha=.55;
  ctx.strokeStyle=accent;
  ctx.lineWidth=.045;
  ctx.beginPath();
  ctx.moveTo(-.72,-.29);
  ctx.quadraticCurveTo(-.29,-.66,.26,-.53);
  ctx.stroke();
  ctx.globalAlpha=1;
}

export function drawStone(canvas,s) {
  const ctx=canvas.getContext("2d");
  const w=canvas.width,h=canvas.height;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.translate(w*.5,h*.49);
  ctx.rotate(-.16);
  const scale=Math.min(w*.41,h*.61);
  ctx.scale(scale,scale*.58);
  const points=outline(s);
  const hole=()=>{
    if(s.id==="lucky"){
      ctx.moveTo(.38,0);
      ctx.arc(.12,0,.26,0,Math.PI*2);
    }
  };
  if(s.unlock){
    ctx.shadowColor=styles[s.id][0];
    ctx.shadowBlur=12;
  }
  ctx.translate(0,.18);
  contour(ctx,points);hole();
  ctx.fillStyle=styles[s.id][1];
  ctx.fill("evenodd");
  ctx.shadowBlur=0;
  ctx.translate(0,-.18);
  contour(ctx,points);hole();
  ctx.save();
  ctx.clip("evenodd");
  paintFace(ctx,s);
  ctx.restore();
  ctx.lineWidth=.024;
  ctx.strokeStyle=styles[s.id][2];
  ctx.stroke();
  ctx.restore();
}

function makeModel(s) {
  const shape=new THREE.Shape();
  const pts=outline(s);
  pts.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));
  shape.closePath();
  if(s.id==="lucky"){
    const hole=new THREE.Path();
    hole.absarc(.12,0,.245,0,Math.PI*2,true);
    shape.holes.push(hole);
  }
  const geometry=new THREE.ExtrudeGeometry(shape,{
    depth:.08+(100-s.flat)*.003,
    bevelEnabled:true,bevelSegments:3,steps:1,
    bevelSize:.026,bevelThickness:.025,curveSegments:28
  });
  const pos=geometry.attributes.position;
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(pos.getX(i)+1.2)/2.4,(pos.getY(i)+1.2)/2.4);
  }
  geometry.center();
  const c=document.createElement("canvas");
  c.width=c.height=512;
  const ctx=c.getContext("2d");
  ctx.translate(256,256);ctx.scale(512/2.4,512/2.4);
  paintFace(ctx,s);
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;
  const face=new THREE.MeshStandardMaterial({
    map:tex,roughness:.57,metalness:.08,
    emissive:s.unlock?styles[s.id][0]:0x000000,
    emissiveIntensity:s.unlock?.15:0
  });
  const edge=new THREE.MeshStandardMaterial({color:styles[s.id][1],roughness:.71});
  return new THREE.Mesh(geometry,[face,edge]);
}

export class Preview {
  constructor(canvas){
    this.canvas=canvas;
    this.renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this.scene=new THREE.Scene();
    this.camera=new THREE.PerspectiveCamera(34,1,.1,20);
    this.camera.position.z=4.25;
    this.scene.add(new THREE.HemisphereLight(0xfff8e3,0xc5efff,2));
    const key=new THREE.DirectionalLight(0xfff0c5,2.5);
    key.position.set(-3,5,5);
    this.scene.add(key);
    this.drag=null;
    this.rx=-.78;this.ry=.18;
    canvas.addEventListener("pointerdown",e=>{
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove",e=>{
      if(!this.drag||this.drag.id!==e.pointerId)return;
      this.ry+=(e.clientX-this.drag.x)*.017;
      this.rx+=(e.clientY-this.drag.y)*.017;
      this.drag.x=e.clientX;this.drag.y=e.clientY;
    });
    const stop=()=>this.drag=null;
    canvas.addEventListener("pointerup",stop);
    canvas.addEventListener("pointercancel",stop);
    canvas.addEventListener("lostpointercapture",stop);
  }
  set(s){
    if(this.mesh){
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.material[0].map.dispose();
      this.mesh.material.forEach(m=>m.dispose());
    }
    this.mesh=makeModel(s);
    this.scene.add(this.mesh);
    this.rx=-.78;this.ry=.18;
  }
  update(dt,t){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h||!this.mesh)return;
    if(this.w!==w||this.h!==h){
      this.w=w;this.h=h;
      this.renderer.setSize(w,h,false);
      this.camera.aspect=w/h;
      this.camera.position.z=clamp(3.6/(w/h),3.6,7);
      this.camera.updateProjectionMatrix();
    }
    if(!this.drag)this.ry+=dt*.24;
    this.mesh.rotation.set(this.rx,this.ry,.12);
    this.mesh.position.y=Math.sin(t*1.6)*.045;
    this.renderer.render(this.scene,this.camera);
  }
}
