const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const audios=Array.from({length:2},()=>({paused:true,muted:false,src:"",volume:0,currentTime:0,play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},getAttribute(k){return this[k]||null},removeAttribute(k){this[k]=""},load(){},addEventListener(){}}));
let now=Date.parse('2026-12-21T23:24:00Z');
class MockDate extends Date {constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
const ctx=vm.createContext({URL,Intl,Date:MockDate,console,window:{TEMPLE_TV_V2_CONFIG:{defaults:{Timezone:"America/New_York",BgmVolume:0.3},assets:{fallbackMusic:"../music/music1.mp3"},feeds:{bgm:"https://example.test/bgm?"}},setInterval(){return 1},clearInterval(){}},document:{getElementById(id){return id==="audio-a"?audios[0]:id==="audio-b"?audios[1]:null}},clearInterval(){}});
const src=fs.readFileSync('v2/script.js','utf8').replace('  init();','  window.test = {state,chooseBgmPlaylist,checkBgmSchedule,manualMusicState,isProgramSilence};');
vm.runInContext(src,ctx);
const p=ctx.window.test, song="https://example.test/default.mp3",manual="https://example.test/selected.mp3", marker=(paused,track='')=>({MusicURL:'https://techmrk1-hub.github.io/temple-tv/?bgm-control=v1&paused='+(paused?1:0)+(track?'&track='+encodeURIComponent(track):''),Type:'DEFAULT',Active:'NO'}),rows=[{MusicURL:song,Type:'DEFAULT',Active:'YES',Weekday:'ALL'},{MusicURL:manual,Type:'SPECIAL',Active:'NO'}],compat={MusicURL:"https://techmrk1-hub.github.io/temple-tv/?bgm-compat=v1",Type:"NO BGM",Active:"YES",Weekday:"ALL","Start Time":"00:00","End Time":"24:00"};
(async()=>{
 assert.equal(p.chooseBgmPlaylist().length,0);
 p.state.bgmReady=p.state.scheduleReady=true;p.state.bgmRows=[...rows,marker(false),compat];
 assert.deepEqual(Array.from(p.chooseBgmPlaylist()),[song]);
 p.checkBgmSchedule();await new Promise(setImmediate);
 const active=audios.find(a=>!a.paused);assert(active);active.currentTime=48;
 p.state.bgmRows=[...rows,marker(true)];p.checkBgmSchedule();assert(audios.every(a=>a.paused&&a.muted));
 p.state.bgmRows=[...rows,marker(false),compat];p.checkBgmSchedule();await new Promise(setImmediate);assert.equal(active.paused,false);assert.equal(active.muted,false);assert.equal(active.currentTime,48);
 p.state.weeklySchedule=[{Weekday:"MONDAY",WeekNumber:"ALL",Program:"Shiva Abhishekam",Time:"6:30 PM",EndTime:"7:00 PM",Active:"YES"}];
 assert.equal(p.isProgramSilence(),false);now=Date.parse("2026-12-21T23:25:00Z");assert.equal(p.isProgramSilence(),true);
 p.checkBgmSchedule();assert(audios.every(a=>a.paused&&a.muted));
 now=Date.parse("2026-12-22T00:00:00Z");assert.equal(p.isProgramSilence(),false);
 p.checkBgmSchedule();await new Promise(setImmediate);assert.equal(active.paused,false);
 p.state.bgmRows=[...rows,marker(false,manual)];assert.deepEqual(Array.from(p.chooseBgmPlaylist()),[manual]);p.checkBgmSchedule();await new Promise(setImmediate);assert(audios.some(a=>a.src===manual&&!a.paused));
 p.state.bgmRows=[...rows,marker(false,"https://example.test/unknown.mp3")];assert.equal(p.chooseBgmPlaylist().length,0);
 p.state.bgmRows=[...rows,marker(true)];p.checkBgmSchedule();assert(audios.every(a=>a.paused&&a.muted));
 p.state.bgmRows=rows;assert.equal(p.manualMusicState().paused,true);
 console.log("V2 command, hard mute, resume and selection checks passed");
})().catch(e=>{console.error(e);process.exitCode=1});
