export class Sound {
  constructor(enabled=true){
    this.enabled=enabled;
    this.ctx=null;
    this.nextNote=0;
    this.beat=0;
    this.chargeNode=null;
  }
  async unlock(){
    if(!this.enabled)return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return;
    if(!this.ctx){
      this.ctx=new AC();
      this.master=this.ctx.createGain();
      this.master.gain.value=.48;
      this.master.connect(this.ctx.destination);
      this.music=this.ctx.createGain();
      this.music.gain.value=.36;
      this.music.connect(this.master);
      this.nextNote=this.ctx.currentTime+.1;
    }
    if(this.ctx.state==="suspended"){
      try{await this.ctx.resume();}catch{}
    }
  }
  toggle(){
    this.enabled=!this.enabled;
    if(this.enabled)this.unlock();
    if(this.ctx){
      this.master.gain.setTargetAtTime(this.enabled?.48:0,this.ctx.currentTime,.04);
      this.nextNote=this.ctx.currentTime+.1;
    }
    return this.enabled;
  }
  tone(freq,duration,volume,type="sine",delay=0,endFreq=null,bus=null){
    if(!this.ctx||!this.enabled)return;
    const t=this.ctx.currentTime+delay;
    const osc=this.ctx.createOscillator(),gain=this.ctx.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(freq,t);
    if(endFreq)osc.frequency.exponentialRampToValueAtTime(endFreq,t+duration);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),t+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(gain);gain.connect(bus||this.master);
    osc.start(t);osc.stop(t+duration+.02);
  }
  noise(duration,volume,freq){
    if(!this.ctx||!this.enabled)return;
    const ctx=this.ctx,t=ctx.currentTime;
    const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
    const gain=ctx.createGain();
    src.buffer=buffer;
    filter.type="bandpass";filter.frequency.value=freq;
    filter.Q.value=.65;
    gain.gain.setValueAtTime(volume,t);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    src.connect(filter);filter.connect(gain);gain.connect(this.master);
    src.start();
  }
  update(){
    if(!this.ctx||!this.enabled||this.ctx.state!=="running")return;
    const now=this.ctx.currentTime;
    if(this.nextNote<now-.5)this.nextNote=now+.05;
    const tune=[0,7,12,14,16,14,12,7,4,9,12,16,19,16,14,9,
      -3,4,9,12,16,12,9,4,-5,2,7,11,14,11,7,2];
    while(this.nextNote<now+.18){
      const i=this.beat%tune.length;
      const delay=Math.max(0,this.nextNote-now);
      const freq=220*Math.pow(2,tune[i]/12);
      if(i%8!==7)this.tone(freq,1.46,.081,"sine",delay,null,this.music);
      if(i%8===0){
        this.tone(freq*.5,3.7,.115,"sine",delay,null,this.music);
        this.tone(freq*.75,3.2,.046,"triangle",delay,null,this.music);
      }
      if([3,13,20,26].includes(i))
        this.tone(freq*2,1.6,.039,"sine",delay+.17,null,this.music);
      this.nextNote+=.39;
      this.beat++;
    }
  }
  click(){this.tone(570,.11,.15,"sine",0,750);}
  throw(){
    this.noise(.3,.24,900);
    this.tone(240,.24,.12,"triangle",0,100);
  }
  skip(n){
    const f=390*Math.pow(2,Math.min(n,42)/22);
    this.tone(f,.23,.24,"sine",0,f*1.08);
    this.tone(f*1.5,.18,.083,"sine",.025);
    this.noise(.14,.11,2400);
  }
  sink(){
    this.tone(235,.32,.29,"sine",0,65);
    this.tone(125,.32,.15,"sine",.06,55);
    this.noise(.24,.17,500);
  }
  good(){
    [523,659,784,1047].forEach((f,i)=>this.tone(f,.53,.17,"sine",i*.105));
  }
  bad(){
    this.tone(300,.4,.09,"sine",0,250);
    this.tone(220,.46,.1,"sine",.18,170);
  }
  green(){this.tone(880,.13,.09);}
}
