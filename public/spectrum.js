// Log-frequency display. Read each output independently so wide or
// opposite-phase signals remain visible. No new audio nodes are required.
export function spectrumDisplay(context) {
  let bins = new Float32Array(0), combined = new Float32Array(0);
  return ({engine, width, height, ratio, running, active, rate}) => {
    const fftSize = engine.micAnalyser?.fftSize || 2048;
    if (bins.length !== fftSize/2) {
      bins = new Float32Array(fftSize/2);
      combined = new Float32Array(bins.length);
    }
    const lo = Math.max(20,rate/fftSize), hi = Math.min(20000,rate/2);
    const plot = height-18*ratio;
    const x = hz=>Math.log(hz/lo)/Math.log(hi/lo)*width;
    const y = db=>Math.min(1,Math.max(0,-db/90))*plot;
    context.save();
    context.font=`${10*ratio}px monospace`;
    context.strokeStyle='#41525888';
    context.fillStyle='#a5babf';
    context.lineWidth=ratio;
    context.textAlign='center';
    context.beginPath();
    for (const hz of [50,100,200,500,1000,2000,5000,10000]) {
      if (hz<lo || hz>=hi) continue;
      context.moveTo(x(hz),0);
      context.lineTo(x(hz),plot);
      context.fillText(hz>=1000?hz/1000+'k':String(hz),x(hz),height-5*ratio);
    }
    context.textAlign='left';
    for (const db of [-18,-36,-54,-72,-90]) {
      context.moveTo(0,y(db));
      context.lineTo(width,y(db));
      context.fillText(String(db),4*ratio,y(db)-3*ratio);
    }
    context.stroke();
    function trace(data, color) {
      context.beginPath();
      context.moveTo(0,plot);
      for (let i=1;i<data.length;i++) {
        const hz=i*rate/fftSize;
        if (hz>hi) break;
        context.lineTo(x(hz),y(data[i]));
      }
      context.lineTo(width,plot);
      context.lineWidth=1.5*ratio;
      context.strokeStyle=color;
      context.stroke();
      context.fillStyle=color+'30';
      context.fill();
    }
    if (running) {
      combined.fill(-Infinity);
      for (const analyser of engine.monitorAnalysers.slice(0,active)) {
        analyser.getFloatFrequencyData(bins);
        for (let i=0;i<bins.length;i++) combined[i]=Math.max(combined[i],bins[i]);
      }
      trace(combined,'#e7b477');
      engine.micAnalyser.getFloatFrequencyData(bins);
      trace(bins,'#87bfb2');
    }
    context.restore();
  };
}
