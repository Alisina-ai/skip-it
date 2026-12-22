function silentWav(){
  const sampleRate=8000;
  const samples=sampleRate;
  const buffer=new ArrayBuffer(44+samples);
  const view=new DataView(buffer);

  function writeText(offset,text){
    for(let i=0;i<text.length;i++){
      view.setUint8(offset+i,text.charCodeAt(i));
    }
  }

  writeText(0,"RIFF");
  view.setUint32(4,36+samples,true);
  writeText(8,"WAVE");
  writeText(12,"fmt ");
  view.setUint32(16,16,true);
  view.setUint16(20,1,true);
  view.setUint16(22,1,true);
  view.setUint32(24,sampleRate,true);
  view.setUint32(28,sampleRate,true);
  view.setUint16(32,1,true);
  view.setUint16(34,8,true);
  writeText(36,"data");
  view.setUint32(40,samples,true);

  // Unsigned 8-bit PCM uses 128 for silence.
  new Uint8Array(buffer,44).fill(128);

  const bytes=new Uint8Array(buffer);
  let binary="";
  for(let i=0;i<bytes.length;i++){
    binary+=String.fromCharCode(bytes[i]);
  }
  return "data:audio/wav;base64,"+btoa(binary);
}

export class Sound {
  constructor(enabled=true){
    this.enabled=enabled;
    this.ctx=null;
    this.master=null;
    this.music=null;
    this.compressor=null;
    this.silentAudio=null;
    this.nextNote=0;
    this.beat=0;
    this.chargeNode=null;
    this.masterVolume=.9;
  }

  activatePlayback(){
    // Safari 17+ can explicitly request playback audio, including
    // when the iPhone's ring/silent switch is set to silent.
    try{
      if(navigator.audioSession&&navigator.audioSession.type!=="playback"){
        navigator.audioSession.type="playback";
      }
    }catch{}

    // Keep a real HTML media element playing silent PCM on iOS.
    // Do not mute it or set volume to zero: the media playback
    // category is what allows Web Audio to remain audible.
    try{
      if(!this.silentAudio){
        const audio=document.createElement("audio");
        audio.setAttribute("playsinline","");
        audio.setAttribute("webkit-playsinline","");
        audio.setAttribute("aria-hidden","true");
        audio.preload="auto";
        audio.loop=true;
        audio.muted=false;
        audio.volume=1;
        audio.src=silentWav();
        audio.style.display="none";
        document.body.appendChild(audio);
        this.silentAudio=audio;
      }

      if(this.silentAudio.paused||this.silentAudio.ended){
        const playing=this.silentAudio.play();
        if(playing&&typeof playing.catch==="function"){
          playing.catch(()=>{});
        }
      }
    }catch{}
  }

  unlock(){
    if(!this.enabled)return;

    // All playback and resume calls must happen synchronously in
    // the user gesture, before any promise or await boundary.
    this.activatePlayback();

    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return;

    try{
      if(!this.ctx||this.ctx.state==="closed"){
        this.ctx=new AC();

        this.master=this.ctx.createGain();
        this.master.gain.value=this.masterVolume;

        this.compressor=this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value=-18;
        this.compressor.knee.value=18;
        this.compressor.ratio.value=4;
        this.compressor.attack.value=.003;
        this.compressor.release.value=.18;

        this.master.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);

        this.music=this.ctx.createGain();
        this.music.gain.value=.27;
        this.music.connect(this.master);

        this.nextNote=this.ctx.currentTime+.1;
      }

      // Safari can report "interrupted" after a phone call,
      // backgrounding the page or changing the audio output.
      if(this.ctx.state!=="running"&&this.ctx.state!=="closed"){
        const resumed=this.ctx.resume();
        if(resumed&&typeof resumed.catch==="function"){
          resumed.catch(()=>{});
        }
        this.nextNote=this.ctx.currentTime+.1;
      }
    }catch{
      // A later touchend, click or keydown can retry initialization.
    }
  }

  toggle(){
    this.enabled=!this.enabled;

    if(this.enabled){
      this.unlock();
    }else if(this.silentAudio){
      try{this.silentAudio.pause();}catch{}
    }

    if(this.ctx&&this.master&&this.ctx.state!=="closed"){
      const now=this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(
        this.enabled?this.masterVolume:0,now,.025
      );
      this.nextNote=now+.1;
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
    this.noise(.3,.32,900);
    this.tone(240,.24,.17,"triangle",0,100);
  }

  skip(n){
    const f=390*Math.pow(2,Math.min(n,42)/22);
    this.tone(f,.23,.30,"sine",0,f*1.08);
    this.tone(f*1.5,.18,.11,"sine",.025);
    this.noise(.14,.18,2400);
  }

  sink(){
    this.tone(235,.32,.35,"sine",0,65);
    this.tone(125,.32,.19,"sine",.06,55);
    this.noise(.24,.25,500);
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
