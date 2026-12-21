const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const help = { hidden: true, textContent: '' };
const ticker = { textContent: '' };
const listeners = {};
const audio = {
  paused: true, autoplay: false, volume: 0, currentTime: 0, src: '',
  pause() { this.paused = true; },
  load() { this.currentTime = 0; },
  removeAttribute(name) { if (name === 'src') this.src = ''; },
  addEventListener(name, fn, options) { (listeners[name] ||= []).push({fn, once: options?.once}); },
  play: async function() { this.paused = false; }
};
function dispatch(name) {
  const entries = [...(listeners[name] || [])];
  listeners[name] = entries.filter(x => !x.once);
  entries.forEach(x => x.fn());
}
let now = new Date(2026, 11, 21, 12, 0).getTime();
class MockDate extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
const context = vm.createContext({
  Date: MockDate, URL, console: { warn() {}, error: console.error },
  document: {getElementById: id => id === 'background-music' ? audio : id === 'bgm-help' ? help : id === 'upcoming-events-text' ? ticker : null, addEventListener() {}},
  window: { location: { href: 'https://example.test/' }, addEventListener() {} },
  templeContent: {bgmVolume: 0.3, bgmSheetURL: 'bgm', weeklyScheduleSheetURL: 'weekly', specialEventsSheetURL: 'special', upcomingEventsSheetURL: 'upcoming', separator: ' | '},
  setInterval() {}
});
const source = readFileSync('script.js', 'utf8').split('initializeTempleTV().finally')[0];
vm.runInContext(source, context);
const run = code => vm.runInContext(code, context);
let checks = 0;
function eq(actual, expected, name) { assert.equal(actual, expected, name); checks++; }
function setTime(day, hour, minute, second=0) { now = new Date(2026, 11, day, hour, minute, second).getTime(); }
function silence(day,hour,minute,expected, name, second=0) {
  setTime(day,hour,minute,second);
  eq(!!run('getActiveNoBGMWindow()'),expected,name);
}
async function main() {
  run(`loadBGMMirrorMap = async () => {};
    fetchCSV = async (url) => ({
      bgm: [
        ['MusicURL','Type','Active','DisplayOrder','Weekday','Start Time','End Time'],
        ['https://drive.google.com/file/d/test123/view?resourcekey=key123','SCHEDULED','YES','1','MONDAY','7:15 PM','8:00 PM'],
        ['https://example.test/default.mp3','DEFAULT','YES','2','ALL','',''],
        ['music/disabled.mp3','SPECIAL','NO','3','MONDAY','6:00 PM','8:00 PM'],
        ['','NO BGM','YES','4','MONDAY','9:00 PM','9:15 PM']
      ],
      weekly: [
        ['Weekday','WeekNumber','Program','Time','EndTime','Active','StartDate','EndDate'],
        ['MONDAY','ALL','Shiva Abhishekam','6:30 PM','6:45 PM','YES','',''],
        ['TUESDAY','ALL','Disabled','6:30 PM','7:15 PM','NO','',''],
        ['SATURDAY','3','Hanuman Abhishekam','9:30 AM','10:00 AM','YES','',''],
        ['SATURDAY','3','Sundarakanda Parayanam','10:00 AM','12:15 PM','YES','','']
      ],
      special: [
        ['Date','Event','Program','Time','Active','End Time'],
        ['12/21/2026','Festival','Chanting','6:40 PM','YES','7:05 PM'],
        ['12/22/2026','Other','Long Puja','9 AM','YES','10 AM'],
        ['12/22/2026','Other','No End Puja','11:00 AM','YES',''],
        ['12/23/2026','Other','Untimed','Day 3','YES',''],
        ['12/23/2026','Other','Disabled special','8:00 AM','NO','9:00 AM'],
        ['12/24/2026','Other','Early','12:02 AM','YES','12:20 AM']
      ],
      upcoming: [
        ['Date','Event','Time','Active','DisplayOrder','EndTime'],
        ['12/21/2026','Festival - Chanting','6:40 PM','YES','1',''],
        ['12/22/2026','Upcoming Puja','2:00 PM','YES','2','2:45 PM'],
        ['12/22/2026','Upcoming overnight','11:55 PM','YES','3','12:30 AM'],
        ['12/23/2026','Disabled upcoming','12:00 PM','NO','4','1:00 PM']
      ]
    })[url];`);
  await run('loadWeeklySchedule()');
  await run('loadSpecialEvents()');
  await run('loadUpcomingEvents()');
  await run('loadBGMPlaylist()');
  eq(run('specialBGMTracks.length'),1,'disabled special BGM filtered');
  eq(run('defaultBGMPlaylist.length'),1,'default BGM retained');
  eq(run('specialBGMTracks[0].url'),'https://drive.usercontent.google.com/download?id=test123&export=download&confirm=t&resourcekey=key123','Drive URLs unchanged');
  eq(run("weekdayMatches('SATURDAY-2', new Date(2026,9,10))"),true);
  eq(run("timeWindowMatches('6:00 PM','8:00 PM',new Date(2026,9,12,20,0))"),false);
  eq(run("getProgramsForDate(new Date(2026,11,21)).length"),2,'ticker duplicate suppressed');
  silence(21,18,24,false,'before five-minute cutoff',59);
  silence(21,18,25,true,'five-minute cutoff');
  silence(21,18,45,true,'overlapping event extends silence');
  silence(21,19,4,true,'special end not reached',59);
  silence(21,19,5,false,'resume at latest end');
  silence(21,21,1,true,'manual silence still honored');
  silence(22,8,55,true,'hour-only time');
  silence(22,10,0,false,'explicit special end');
  silence(22,10,55,true,'missing end - start');
  silence(22,12,29,true,'missing end - 90 minute estimate');
  silence(22,12,30,false,'missing end - estimated end');
  silence(22,13,55,true,'ticker event prebuffer');
  silence(22,14,45,false,'ticker event end');
  silence(22,18,25,false,'inactive weekly program ignored');
  silence(22,23,50,true,'overnight start');
  setTime(23,0,15);
  await run('loadUpcomingEvents()');
  eq(ticker.textContent.includes('Upcoming overnight'),false,'previous day omitted from ticker');
  silence(23,0,15,true,'previous day retained during overnight reload');
  silence(23,0,30,false,'overnight end');
  silence(23,8,0,false,'untimed or inactive rows ignored');
  silence(23,23,57,true,'tomorrow prebuffer crosses midnight');
  silence(24,0,20,false,'early event end');
  eq(run("getProgramMinutes('9:30 – 10:30 AM', '').end"),630);
  eq(run("getProgramMinutes('11:30 - 1 PM', '').start"),690);
  eq(run("getProgramMinutes('9:30 AM','10:00 AM').end"),600);
  eq(run("getProgramMinutes('2:66 PM','3 PM')"),null);
  // Default playback pauses, remains silent across playlist refresh and canplay,
  // and resumes the exact saved track/time after the overlapping programs.
  setTime(21,18,24); run('evaluateBGMSchedule()');
  audio.currentTime = 42; audio.paused = false;
  setTime(21,18,25); run('evaluateBGMSchedule()');
  eq(run('currentBGMMode'),'NO_BGM');
  eq(audio.paused,true);
  eq(audio.autoplay,false);
  eq(run('savedNoBGMState.time'),42);
  await run('loadBGMPlaylist()');
  dispatch('canplay'); dispatch('ended'); dispatch('error');
  eq(audio.paused,true);
  eq(run('savedNoBGMState.time'),42);
  setTime(21,19,5); run('evaluateBGMSchedule()'); dispatch('loadedmetadata');
  eq(run('currentBGMMode'),'DEFAULT');
  eq(audio.currentTime,42,'resume same playback position');
  eq(audio.paused,false);
  setTime(21,19,15); run('evaluateBGMSchedule()');
  eq(run('currentBGMMode'),'SPECIAL','scheduled BGM still works');
  setTime(21,20,0); run('evaluateBGMSchedule()'); dispatch('loadedmetadata');
  eq(run('currentBGMMode'),'DEFAULT','default restored after special');
  eq(audio.currentTime,42);
  // A new activity arrives while a SPECIAL track is playing.
  setTime(21,19,20); run('evaluateBGMSchedule()');
  audio.currentTime=17;
  run("specialEvents.push({date:'2026-12-21',program:'Extra Puja',time:'7:25 PM',endTime:'7:35 PM'})");
  run('evaluateBGMSchedule()');
  eq(run('currentBGMMode'),'NO_BGM');
  setTime(21,19,35); run('evaluateBGMSchedule()'); dispatch('loadedmetadata');
  eq(run('currentBGMMode'),'SPECIAL');
  eq(audio.currentTime,17,'special track resumes');
  // Existing signage deliberately hides autoplay diagnostics.
  audio.play = async () => { throw Object.assign(new Error('blocked'), {name:'NotAllowedError'}); };
  await run('tryPlayBGM()');
  eq(help.hidden,true);
  eq(run('bgmAutoplayBlockedLogged'),true);
  audio.play = async function() { this.paused = false; };
  await run('tryPlayBGM()');
  eq(run('bgmAutoplayBlockedLogged'),false);
  // Remote music player uses one reserved inactive command row.
  const marker=(paused,track='')=> {
    const url=new URL('https://techmrk1-hub.github.io/temple-tv/');
    url.searchParams.set('bgm-control','v1');url.searchParams.set('paused',paused?'1':'0');
    if(track)url.searchParams.set('track',track);
    return url.href;
  };
  const song='https://example.test/selected.mp3';
  function apply(paused,track=''){
    context.rows=[['MusicURL','Type','Active'],[marker(paused,track),'DEFAULT','NO'],[song,'SPECIAL','NO'],['https://example.test/default.mp3','DEFAULT','YES']];
    run('applyRemoteMusicRows(rows);evaluateBGMSchedule()');
  }
  setTime(21,17,0); run('evaluateBGMSchedule()'); dispatch('loadedmetadata');
  audio.currentTime=68; apply(true);
  eq(run('remoteMusicControl.paused'),true,'remote pause stored');
  eq(run('currentBGMMode'),'NO_BGM');eq(audio.paused,true);
  dispatch('canplay');eq(audio.paused,true,'no autoplay during manual pause');
  apply(false);dispatch('loadedmetadata');
  eq(run('currentBGMMode'),'DEFAULT');eq(audio.currentTime,68,'remote play resumes position');
  apply(false,song);eq(run('currentBGMMode'),'MANUAL');eq(run('currentBGMPlaylist[0].originalUrl'),song,'inactive library track manually selected');
  dispatch('ended');eq(run('currentBGMMode'),'MANUAL','selected song repeats');
  audio.currentTime=28;apply(true,song);apply(false,song);dispatch('loadedmetadata');
  eq(audio.currentTime,28,'manual track resumes exactly');
  setTime(21,18,25);run('evaluateBGMSchedule()');
  eq(run('currentBGMMode'),'NO_BGM','puja still pauses manually selected file');
  apply(false,song);eq(audio.paused,true,'Play cannot override puja silence');
  setTime(21,19,5);run('evaluateBGMSchedule()');dispatch('loadedmetadata');
  eq(run('currentBGMMode'),'MANUAL','manual selection resumes after puja');eq(audio.currentTime,28);
  apply(false);dispatch('loadedmetadata');eq(run('currentBGMMode'),'DEFAULT','Auto playlist restores schedule');eq(audio.currentTime,68);
  setTime(21,19,15);run('evaluateBGMSchedule()');eq(run('currentBGMMode'),'SPECIAL','auto still honors special playlist');
  apply(true);run('fetchCSV = async () => { throw Error("temporary network issue") }');await run('pollRemoteMusicControl()');eq(run('remoteMusicControl.paused'),true,'failed polling cannot clear manual pause');
  apply(false,song);apply(false,'https://example.test/removed.mp3');eq(audio.paused,true,'removed selection stays silent until changed');
  apply(false);eq(run('currentBGMMode'),'SPECIAL','auto recovers removed selection');
  context.rows=[['MusicURL','Type','Active'],[marker(false),'DEFAULT','NO'],[marker(false),'DEFAULT','NO']];
  run('applyRemoteMusicRows(rows);evaluateBGMSchedule()');eq(audio.paused,true,'ambiguous control records fail safe');
  // A stray play event while paused is actively muted and stopped.
  audio.paused=false; audio.muted=false; dispatch('play'); eq(audio.paused,true); eq(audio.muted,true);
  // Older TVs receive the formula-driven row; new TVs prioritize the command.
  setTime(21,17,0);
  run("noBGMWindows=[{compatibility:true,weekday:'ALL',startTime:'00:00',endTime:'24:00'}]");
  apply(false); dispatch('loadedmetadata'); eq(audio.muted,false,'Play ignores stale compatibility window'); eq(audio.paused,false);
  console.log(`Passed ${checks} BGM/schedule/player regression checks.`);
}
main().catch(error => { console.error(error); process.exitCode=1; });
