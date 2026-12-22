// The browser and the Worker run this exact, deterministic simulation.
// Distances are in game metres; time is in seconds.
export const STONES = [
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

export const stoneById = id => STONES.find(s => s.id === id);
export const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
export const inGreen = p => p >= .855 && p <= .945;

export function spinFor(power) {
  return Math.round(power * (inGreen(power) ? 1.10 : .76) * 100000) / 100000;
}

export function rngFor(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15),1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7),61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function validInputs(v) {
  return !!v && !!stoneById(v.stoneId) &&
    Number.isFinite(v.power) && v.power >= 0 && v.power <= 1 &&
    Number.isFinite(v.angleDeg) && v.angleDeg >= 5 && v.angleDeg <= 40 &&
    Number.isFinite(v.spin) && Math.abs(v.spin - spinFor(v.power)) < .000001 &&
    Number.isInteger(v.seed) && v.seed >= 0 && v.seed <= 4294967295;
}

export function simulateThrow({stoneId,power,angleDeg,spin,seed}) {
  const s = stoneById(stoneId);
  if (!s || ![power,angleDeg,spin,seed].every(Number.isFinite))
    throw new TypeError("Invalid throw");

  const random = rngFor(seed);
  const flat = s.flat / 100;
  const weight = s.weight / 100;
  const size = s.size / 100;
  const grip = s.grip / 100;
  const efficiency = s.eff || 1;
  const imbalance = Math.abs(weight - .5);
  const sizePenalty = Math.abs(size - .7);
  const speedLoss = (.033 + .052*(1-flat) + .048*imbalance +
    .022*sizePenalty + .023*Math.max(0,weight-.53)) * efficiency;
  const spinLoss = (.039 + .049*(1-grip) + .027*imbalance +
    .018*sizePenalty) * efficiency;
  const delta = angleDeg - 20;
  const accuracy = Math.exp(-.00285 * delta * delta);
  const overload = 1 - Math.max(0,power-.945)*3.5;
  const launch = clamp(power,0,1) * overload;
  let speed = (5 + 21*launch) * (.66 + .34*accuracy) *
    (1 - .19*imbalance - .09*sizePenalty);
  let rotation = clamp(spin,0,1.1) * (.90 + .12*grip) * accuracy * overload;
  let attack = angleDeg;
  let x = 0;
  let time = 0;
  let skips = 0;
  const path = [];

  function arc(distance,height,duration,startY,hit) {
    path.push({
      x0:x,x1:x+distance,y0:startY,height,
      start:time,end:time+duration,hit
    });
    x += distance;
    time += duration;
  }

  // The first segment descends from the hand to the water.
  const flight = .28 + .21*launch + .004*(angleDeg-20);
  arc(Math.max(1,speed*flight),.10+.012*angleDeg,flight,1.28,0);

  while (skips < 45) {
    const ripple = (random()-.5) * (2.6 - weight);
    const impact = attack + ripple;
    const requiredSpeed = 9.8 + 2.4*Math.max(0,weight-.5) +
      1.4*Math.max(0,.42-weight) + .024*Math.abs(impact-20);
    const requiredSpin = .37 + .019*(1-flat) + .011*Math.abs(impact-20)/10;
    if (speed < requiredSpeed || rotation < requiredSpin ||
        impact < 5.5 || impact > 35 || power < .20) break;

    skips++;
    path[path.length-1].hit = skips;
    const roughness = .91 + random()*.18;
    const misalignment = Math.abs(impact-20);
    speed *= Math.exp(-(speedLoss*roughness + .00055*misalignment));
    rotation *= Math.exp(-(spinLoss*(.92+random()*.16) + .00083*misalignment));
    attack = 20 + (attack-20)*.87 + (random()-.5)*1.9;
    const lift = clamp((speed-7)/17,.10,1);
    const duration = .125 + .173*lift + .015*random();
    const height = (.075+.315*lift)*(.86+.24*random()) *
      (1.09-.15*weight);
    arc(speed*duration,height,duration,0,0);
  }
  return {skips,path};
}

export function sampleArc(segment,t) {
  const u = clamp((t-segment.start)/(segment.end-segment.start),0,1);
  return {
    x:segment.x0+(segment.x1-segment.x0)*u,
    y:segment.y0*(1-u) + 4*segment.height*u*(1-u)
  };
}
