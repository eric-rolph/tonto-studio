import {TapePlaybackCore} from './tape-core.js';
import {renderChannels,renderWav} from './wav.js';

self.onmessage=({data:{rate,bits,dither,takes,settings,stem}})=>{
  try{
    if(stem){
      self.postMessage(renderChannels(stem,rate,bits,{dither}));
      return;
    }
    const core=new TapePlaybackCore(rate);
    core.configure(takes,settings);
    core.start();
    // Print one complete pass through the same region used for playback.
    self.postMessage(renderWav({frames:core.renderFrames,channels:2,rate,bits,dither},i=>core.tick(i)));
  }catch(e){self.postMessage({error:e.message});}
};
