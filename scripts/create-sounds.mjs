import { mkdirSync, writeFileSync } from 'node:fs'

// Short original chimes. Durations and pitches are independent of client timing.
const cues = { join:[523,659], countdown:[392], start:[392,523,784], correct:[523,784], wrong:[349,294], rank:[494,622,740], bamboo:[440,660], finish:[523,659,784,1047] }
const directory = 'apps/web/public/assets/audio'
mkdirSync(directory,{recursive:true})
for (const [name, notes] of Object.entries(cues)) {
  const rate = 22050
  const length = Math.round(rate * 0.14)
  const bytes = notes.length * length * 2
  const wav = Buffer.alloc(44 + bytes)
  wav.write('RIFF'); wav.writeUInt32LE(36+bytes,4); wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28); wav.writeUInt16LE(2,32)
  wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(bytes,40)
  notes.forEach((frequency,index) => {
    for(let i=0;i<length;i++) {
      const envelope = Math.sin(Math.PI*i/length)**2 * Math.exp(-2*i/length)
      const sample = Math.sin(2*Math.PI*frequency*i/rate) * envelope * 9000
      wav.writeInt16LE(Math.round(sample),44+2*(index*length+i))
    }
  })
  writeFileSync(directory+'/'+name+'.wav',wav)
}
