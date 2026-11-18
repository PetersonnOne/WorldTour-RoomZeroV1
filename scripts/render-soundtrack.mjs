// Original Room Zero score. Write a lossless master to the local artifacts folder.
import { mkdir, writeFile } from 'node:fs/promises';

const sampleRate = 24000;
const seconds = 32;
const frames = seconds * sampleRate;
const action = process.argv.includes('--action');
const samples = Buffer.alloc(44 + frames * 4);
const tau = 2 * Math.PI;
const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
const progression = [
  [38, 53, 57, 64], // D minor add nine
  [34, 50, 57, 60], // B-flat major seven
  [41, 55, 57, 60], // F add nine
  [36, 50, 55, 62], // C suspended
].map(chord => chord.map(frequency));
const melody = [[2,69],[4,64],[7,65],[11,62],[14,60],[17,64],[19,67],[22,69],[26,67],[29,62]]
  .map(([time,note]) => [time,frequency(note)]);
const fade = value => .5 - .5 * Math.cos(Math.PI * value);
const wave = (phase, spread) => .72 * Math.sin(phase + spread) +
  .19 * Math.sin(2 * phase - spread) + .09 * Math.sin(3 * phase);

samples.write('RIFF',0);
samples.writeUInt32LE(samples.length-8,4);
samples.write('WAVEfmt ',8);
samples.writeUInt32LE(16,16);
samples.writeUInt16LE(1,20);
samples.writeUInt16LE(2,22);
samples.writeUInt32LE(sampleRate,24);
samples.writeUInt32LE(sampleRate*4,28);
samples.writeUInt16LE(4,32);
samples.writeUInt16LE(16,34);
samples.write('data',36);
samples.writeUInt32LE(frames*4,40);

for (let frame=0; frame<frames; frame++) {
  const time=frame/sampleRate;
  let left=0, right=0;
  for (const [index,chord] of progression.entries()) {
    const offset=(time+seconds-index*8)%seconds;
    if(offset>=9.5)continue;
    const envelope=offset<1.5?fade(offset/1.5):offset<8?1:fade((9.5-offset)/1.5);
    for (const [part,hz] of chord.entries()){
      const phase=tau*hz*offset;
      const drift=.19*Math.sin(tau*.16*offset+part);
      const amount=envelope*(part===0?.045:.033);
      left+=amount*wave(phase,drift+.24);
      right+=amount*wave(phase,drift-.24);
    }
  }
  for (const [beat,hz] of melody) {
    const offset=time-beat;
    if(offset<0||offset>=2.6)continue;
    const envelope=fade(Math.min(1,offset/.034))*Math.exp(-offset*2.45);
    const tone=.070*envelope*(Math.sin(tau*hz*offset)+.12*Math.sin(tau*hz*2*offset));
    left+=tone*.84;
    right+=tone;
  }
  if (action) {
    // Eight eighth notes per four-second phrase, with a soft bass pulse and ticks.
    const chord = progression[Math.floor(time / 8) % progression.length];
    const eighth = (time * 2) % 1;
    const step = Math.floor(time * 2) % 8;
    const note = chord[[1,2,3,2,1,2,3,2][step]] * 2;
    const pluck = Math.sin(tau * note * eighth / 2) * Math.exp(-eighth * 8) * .045;
    const beat = time % 1;
    const bass = Math.sin(tau * 65 * beat) * Math.exp(-beat * 16) * .06;
    const tick = Math.sin(tau * 3300 * eighth / 2) * Math.exp(-eighth * 55) * .015;
    left = pluck + bass + tick;
    right = pluck * .86 + bass + tick * .8;
  }
  samples.writeInt16LE(Math.round(left*32767),44+frame*4);
  samples.writeInt16LE(Math.round(right*32767),46+frame*4);
}
await mkdir('artifacts',{recursive:true});
await writeFile(`artifacts/room-zero-${action?'action':'score'}-master.wav`,samples);
