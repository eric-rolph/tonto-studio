const text=new TextDecoder();
export function parseMidi(buffer){
 const bytes=new Uint8Array(buffer),v=new DataView(buffer);let p=0,events=0;const need=n=>{if(p+n>bytes.length)throw new Error('Truncated MIDI file.');},u8=()=>{need(1);return bytes[p++];},u16=()=>{need(2);const n=v.getUint16(p);p+=2;return n;},u32=()=>{need(4);const n=v.getUint32(p);p+=4;return n;},tag=()=>{need(4);const s=text.decode(bytes.subarray(p,p+4));p+=4;return s;},vlq=()=>{let n=0;for(let i=0;i<4;i++){const b=u8();n=n*128+(b&127);if(!(b&128))return n;}throw new Error('Invalid MIDI variable-length value.');};
 if(bytes.length>8e6||tag()!=='MThd')throw new Error('Choose a Standard MIDI File smaller than 8 MB.');const header=u32();if(header<6)throw new Error('Invalid MIDI header.');const format=u16(),count=u16(),division=u16();if(format>1||!count||(!format&&count!==1)||!division||(division&0x8000)||count>128)throw new Error('Use a type 0 or 1 MIDI file with musical tick timing.');need(header-6);p+=header-6;const tracks=[];let tempo=120;
 for(let t=0;t<count;t++){if(tag()!=='MTrk')throw new Error('Missing MIDI track.');const end=p+4+u32();if(end>bytes.length)throw new Error('Truncated MIDI track.');let ticks=0,running=0,name='Track '+(t+1);const held=new Map(),parts=new Map();while(p<end){ticks+=vlq();if(++events>200000)throw new Error('MIDI event limit exceeded.');let status=u8();if(status<128){p--;if(!running)throw new Error('Invalid MIDI running status.');status=running;}if(status===255){const type=u8(),length=vlq();need(length);if(type===3)name=text.decode(bytes.subarray(p,p+length)).slice(0,80);if(type===81&&length===3&&ticks===0){const us=bytes[p]*65536+bytes[p+1]*256+bytes[p+2];if(us)tempo=60e6/us;}if(p+length>end)throw new Error('MIDI metadata exceeds its track.');p+=length;running=0;if(type===47)break;continue;}if(status===240||status===247){const length=vlq();need(length);if(p+length>end)throw new Error('MIDI system data exceeds its track.');p+=length;running=0;continue;}if(status>=240)throw new Error('Unsupported MIDI event.');running=status;const type=status&240,channel=status&15,a=u8(),b=type===192||type===208?0:u8();if(p>end)throw new Error('MIDI event exceeds its track.');if(a>127||b>127)throw new Error('Invalid MIDI data byte.');const key=channel+':'+a;
  if(type===144&&b){const queue=held.get(key)||{notes:[],first:0};queue.notes.push({at:ticks/division,note:a,velocity:b/127});held.set(key,queue);}else if(type===128||type===144){const queue=held.get(key);if(queue){const n=queue.notes[queue.first++];if(queue.first===queue.notes.length)held.delete(key);n.length=Math.max(1/division,ticks/division-n.at);if(!parts.has(channel))parts.set(channel,[]);parts.get(channel).push(n);}}}
  for(const [key,queue]of held)for(const n of queue.notes.slice(queue.first)){n.length=Math.max(1/division,ticks/division-n.at);const channel=+key.split(':')[0];if(!parts.has(channel))parts.set(channel,[]);parts.get(channel).push(n);}for(const [channel,notes]of parts)tracks.push({name,channel,beats:ticks/division,notes:notes.sort((a,b)=>a.at-b.at)});p=end;
 }if(!tracks.length)throw new Error('No note events in this MIDI file.');return {tempo,tracks};
}
// Preserve silent beats after the last note. Parts can chain only 1, 2, 4 or 8 bar clips.
export function midiClipBars(track){
 const end=track.notes.reduce((time,n)=>Math.max(time,n.at+n.length),track.beats||0);
 let remaining=Math.max(1,Math.ceil(end/4-1e-9));
 if(!Number.isFinite(remaining)||remaining>8*16)throw new Error('This track is longer than 128 bars. Import a shorter region.');
 const bars=[];
 for(const length of [8,4,2,1])while(remaining>=length){bars.push(length);remaining-=length;}
 return bars;
}

export function writeMidi(tracks,tempo=120){
 const out=[],ppq=960;
 const push32=(a,n)=>a.push((n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255);
 const push16=(a,n)=>a.push((n>>8)&255,n&255);
 const encoder=new TextEncoder(),str=(a,s)=>a.push(...encoder.encode(s));
 function vlq(a,n){
  if(!Number.isInteger(n)||n<0||n>0x0fffffff)throw new Error('MIDI timing is out of range.');
  const bytes=[n&127];
  while(n>>>=7)bytes.unshift((n&127)|128);
  a.push(...bytes);
 }
 function chunk(bytes){
  str(out,'MTrk');push32(out,bytes.length);
  for(const byte of bytes)out.push(byte);
 }
 str(out,'MThd');push32(out,6);push16(out,1);push16(out,tracks.length+1);push16(out,ppq);
 const us=Math.round(60e6/Math.max(1,tempo));
 chunk([0,255,81,3,(us>>16)&255,(us>>8)&255,us&255,0,255,88,4,4,2,24,8,0,255,47,0]);
 for(const [index,t]of tracks.entries()){
  const data=[0,255,3],name=encoder.encode((t.name||'Part '+(index+1)).slice(0,80)),events=[];
  vlq(data,name.length);data.push(...name);
  for(const n of t.notes){
   const channel=(t.channel||0)&15,note=Math.max(0,Math.min(127,Math.round(n.note)));
   const tick=Math.round(n.at*ppq),end=Math.max(tick+1,Math.round((n.at+n.length)*ppq));
   events.push({tick,bytes:[144|channel,note,Math.max(1,Math.min(127,Math.round(n.velocity*127)))]},
               {tick:end,bytes:[128|channel,note,0]});
  }
  events.sort((a,b)=>a.tick-b.tick||(a.bytes[0]&240)-(b.bytes[0]&240));
  let tick=0;
  for(const e of events){vlq(data,e.tick-tick);data.push(...e.bytes);tick=e.tick;}
  vlq(data,Math.max(0,Math.round((t.beats||0)*ppq)-tick));
  data.push(255,47,0);chunk(data);
 }
 return new Uint8Array(out);
}
