// Shared deterministic simulation. Production seeds are generated exclusively
// by the Vercel throw endpoint. Distances are metres and times are seconds.
export const STONES=[
  {id:"slate",name:"Slate",flat:94,weight:49,size:68,grip:87},
  {id:"shale",name:"River shale",flat:91,weight:42,size:62,grip:83},
  {id:"sandstone",name:"Sandstone disc",flat:86,weight:57,size:78,grip:94},
  {id:"basalt",name:"Basalt chip",flat:83,weight:78,size:54,grip:82},
  {id:"jade",name:"Jade",flat:94,weight:56,size:65,grip:89},
  {id:"obsidian",name:"Obsidian",flat:98,weight:39,size:56,grip:75},
  {id:"marble",name:"Marble",flat:88,weight:66,size:73,grip:79},
  {id:"quartz",name:"Rose quartz",flat:85,weight:53,size:64,grip:86},
  {id:"flint",name:"Flint",flat:91,weight:47,size:59,grip:90},
  {id:"fossil",name:"Ammonite slab",flat:88,weight:64,size:82,grip:91},
  {id:"heart",name:"Sweetheart",flat:87,weight:44,size:70,grip:86},
  {id:"lucky",name:"Lucky stone",flat:93,weight:38,size:66,grip:88},
  {id:"moon",name:"Moonstone",flat:96,weight:47,size:69,grip:94,unlock:5,eff:.88},
  {id:"sun",name:"Sunstone",flat:98,weight:51,size:72,grip:95,unlock:10,eff:.80},
  {id:"aurora",name:"Aurora jade",flat:99,weight:48,size:70,grip:98,unlock:15,eff:.72},
  {id:"star",name:"Starfall",flat:100,weight:50,size:70,grip:100,unlock:20,eff:.65}
];

export const stoneById=id=>STONES.find(s=>s.id===id);
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const inGreen=p=>p>=.855&&p<=.945;
export const MAX_SKIPS=40;
export const CHARGE_SECONDS=1.2;

export function spinFor(power){
  const p=clamp(power,0,1);
  const bonus=inGreen(p)?1.19:1;
  const overcharge=1-.14*clamp((p-.945)/.055,0,1);
  return Math.round(p*bonus*overcharge*100000)/100000;
}

export function rngFor(seed){
  let a=seed>>>0;
  return ()=>{
    a=(a+0x6D2B79F5)|0;
    let t=Math.imul(a^(a>>>15),1|a);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

export function validInputs(v){
  return !!v&&!!stoneById(v.stoneId)&&
    Number.isFinite(v.power)&&v.power>=0&&v.power<=1&&
    Number.isFinite(v.angleDeg)&&v.angleDeg>=5&&v.angleDeg<=40&&
    Number.isFinite(v.spin)&&Math.abs(v.spin-spinFor(v.power))<.000001&&
    Number.isInteger(v.seed)&&v.seed>=0&&v.seed<=4294967295;
}

export function throwReason(inputs,skips){
  const {power,angleDeg}=inputs;
  if(power<.25)return "Too weak";
  if(angleDeg>30)return "Too steep";
  if(angleDeg<10)return "Too flat";
  if(power>.945)return "Overcharged";
  if(inGreen(power)&&skips>0)return "Perfect spin";
  if(angleDeg>25)return "Too steep";
  if(angleDeg<15)return "Too flat";
  return "Not enough spin";
}

export function simulateThrow(inputs){
  if(!validInputs(inputs))throw new TypeError("Invalid throw");
  const {stoneId,power,angleDeg,spin,seed}=inputs;
  const stone=stoneById(stoneId);
  const random=rngFor(seed);
  const flat=stone.flat/100;
  const grip=stone.grip/100;
  const imbalance=Math.abs(stone.weight/100-.5);
  const sizePenalty=Math.abs(stone.size/100-.7);
  const deviation=Math.abs(angleDeg-20);

  // The energy budget is continuous with power. Shape, grip and balance
  // determine how much energy is retained between water contacts.
  const quality=clamp(
    .49+.30*flat+.21*grip-.48*imbalance-.20*sizePenalty,
    .58,1
  );
  const retention=1/(stone.eff||1);
  const angleFactor=Math.exp(-.0038*deviation*deviation);
  const extreme=clamp((deviation-10)/10,0,1);
  const stability=angleFactor*(1-.87*extreme);
  const energy=clamp((power-.18)/.765,0,1);
  const spinFactor=power>0?spin/power:0;

  const baseCapacity=20.9*quality*quality*retention;
  const rareLift=stone.unlock?1+.045*(retention-1):1;
  const variation=.94+random()*.12;
  let budget=baseCapacity*Math.pow(energy,1.36)*
    spinFactor*stability*rareLift*variation;

  // A controlled minimum first bounce makes ordinary throws forgiving
  // without handing out skips for very weak or near-vertical launches.
  const guaranteed=power>=.25&&angleDeg>=10&&angleDeg<=30;
  const viable=power>=.18&&angleDeg>=6&&angleDeg<=37;
  if(!viable)budget=0;
  if(guaranteed)budget=Math.max(1.08,budget);

  let speed=(5.4+21.6*power)*(.78+.22*angleFactor)*
    (1-.19*imbalance-.09*sizePenalty);
  let x=0,time=0,skips=0;
  const path=[];

  function arc(distance,height,duration,startY){
    const segment={
      x0:x,x1:x+distance,y0:startY,height,
      start:time,end:time+duration,hit:0
    };
    path.push(segment);
    x=segment.x1;
    time=segment.end;
  }

  const flight=.31+.19*power+.004*(angleDeg-20);
  arc(Math.max(1,speed*flight),.09+.013*angleDeg,flight,1.28);

  while(skips<MAX_SKIPS){
    const cost=.94+random()*.12;
    if(budget<cost&&!(guaranteed&&skips===0))break;
    budget-=cost;
    skips++;
    path[path.length-1].hit=skips;

    const roughness=.90+random()*.20;
    const drag=(.036+.025*(1-flat)+.022*imbalance)*
      (stone.eff||1)*roughness;
    speed*=Math.exp(-drag);

    const lift=clamp((speed-4)/20,.12,1);
    const remaining=clamp(budget/5,0,1);
    const duration=.14+.175*lift+.017*random();
    const height=(.095+.345*lift)*(.86+.25*random())*
      (.76+.24*remaining)*(1.08-.13*imbalance);

    arc(Math.max(.48,speed*duration),height,duration,0);
  }

  return {skips,path};
}

export function sampleArc(segment,t){
  const u=clamp((t-segment.start)/(segment.end-segment.start),0,1);
  return {
    x:segment.x0+(segment.x1-segment.x0)*u,
    y:segment.y0*(1-u)+4*segment.height*u*(1-u)
  };
}
