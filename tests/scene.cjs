// Exercise real Three.js scene construction without a GPU. Canvas paint calls are stubs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const THREE = require('../game/vendor/three.min.js');
const ctx = new Proxy({}, { get: (o,k) => o[k] || (() => ctx) });
const env = vm.createContext({
  THREE, console, Path2D: function(){return ctx;},
  document:{createElement:()=>({getContext:()=>ctx})}
});
env.window=env;
env.addEventListener=()=>{};
for (const file of ['config','rng','physics','rules','ai','assets','pineLodge','venues','equipment','assetLoader','camera','ui','neckReplay','main']) {
  const name = __dirname+'/../game/js/'+file+'.js';
  vm.runInContext(fs.readFileSync(name,'utf8'),env,{filename:name});
}
const cfg=env.SNOW_CONFIG;
const art=env.SnowHourglassAssets;
for (const level of cfg.LEVELS) {
  const group=art.buildVillage(new THREE.Scene(),level);
  assert.ok(group.userData.lane.children.length>40);
  group.userData.setSnow(.45);
  group.userData.animators.forEach(fn=>fn(1,{snowLevel:.45}));
  group.updateMatrixWorld();
  group.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),node.name));
}
const crew=art.workshops.crew();
const camera=new env.SnowCurling.HourglassCameraController(new THREE.PerspectiveCamera(),cfg);
for (const team of ['ai','player']) {
  const stone={team,x:0,z:25,state:'active',vx:0,vz:-9};
  for (const z of [25,22,14,7,3,0]) {
    stone.z=z;
    crew.userData.update('sliding-'+team,stone,z<20,1,.28);
    const pose=camera.getPresetPose('follow',{activeStone:stone});
    assert.ok(pose.pos.z>z);
    if(z<4) assert.ok(pose.pos.y>=9);
  }
}
console.log('PASS: eight scene graphs, crew and follow cameras');

// Drive the production turn handlers with rendering, sound and dialogs disconnected.
const SC=env.SnowCurling;
const game=vm.runInContext('Object.create(SnowHourglassGame.prototype)',env);
const physics=new SC.CurlingPhysicsEngine(cfg);
physics.resetWorld(0,1);
const noop=()=>{};
Object.assign(game,{
  config:cfg,physics,ai:new SC.CurlingAiSkip(physics,cfg),cameraCtrl:camera,
  rules:new SC.MatchRulesController(cfg),rng:new SC.SeededRng(17),skipIndex:2,
  audio:ctx, hud:{isAnyModalOpen:()=>false,tickToast:noop,showToast:noop,showSettlementModal:noop},
  syncVisualsAndPlaque:noop,ensureStoneMesh:noop,spawnSnowBurst:noop,levelIndex:0,
  trajTargetRing:{},trajLine:{geometry:{setDrawRange:noop}},
  input:{aim:{},setAimParams(aim){this.aim=aim;}}
});
env.WinterCollection={award:noop};
const settlements=[];
game.hud.showSettlementModal=(summary,complete,winner)=>{
  assert.equal(summary.endNumber,settlements.length+1);
  assert.equal(complete,Boolean(winner));
  settlements.push({summary,complete,winner});
};
for(let end=1;end<=16;end++){
  game.beginCurrentTurn();
  for(let n=0;n<16 && game.phase!=='settle';n++){
    if(game.rules.getCurrentTurnTeam()==='ai'){
      assert.equal(game.phase,'ai-think');
      game.executeAiTurn();
    }else{
      assert.equal(game.phase,'player-aim');
      game.launchPlayerStone(game.input.aim);
    }
    assert.equal(camera.mode,'follow');
    while(physics.isAnyStoneMoving())game.processPhysicsEvents(physics.stepFrame(1/60));
    game.handleTurnCompletelySettled();
  }
  assert.equal(game.phase,'settle');
  assert.equal(settlements.length,end);
  assert.equal(game.rules.match.endHistory.length,end);
  if(settlements.at(-1).complete)break;
  game.handleAdvanceAfterSettle(false);
  assert.equal(camera.mode,'flip');
  game.levelIndex=game.pendingNextLevelIndex;
  game.rules.advanceToNextEnd(game.levelIndex);
  physics.resetWorld(game.levelIndex,1);
}
assert.ok(settlements.length>=8 && settlements.at(-1).complete);
assert.equal(settlements.at(-1).winner,game.rules.match.matchWinner);
assert.deepEqual(settlements.at(-1).summary.cumulative,game.rules.match.matchScore);
console.log('PASS: game settlement dialogs',settlements.length,game.rules.match.matchScore);

const shots=require('../shots.json');
const bracket=new SC.TournamentBracket(cfg,new SC.SeededRng(1));
Object.assign(game,{
  loadLevelVisuals:noop,resetBoardForEnd:s=>physics.resetWorld(game.levelIndex,s),
  updateDynamicMeshes:noop,
});
let modal;
const panel={};
env.document.getElementById=()=>null;
Object.assign(game.hud,{el:{hudRoot:{style:{}}},updateIntroVisuals:noop,
  toggleModal:name=>{modal=name;}});
// Also exercise the original follow preset independently of the R3 plates.
for(const {name,query} of [...shots,{name:'follow regression',query:'?shot=cover&seed=1&level=0'}]){
  const params=new URLSearchParams(query);
  game.query={seed:params.get('seed')};
  game.levelIndex=Number(params.get('level'));
  const shot=params.get('shot');
  let settled=0,collisions=0;
  game.rules=new SC.MatchRulesController(cfg);
  const settle=game.rules.onTurnSettled.bind(game.rules);
  game.rules.onTurnSettled=w=>{
    assert.ok(!physics.isAnyStoneMoving());
    settled++;
    return settle(w);
  };
  const events=game.rules.handlePhysicsEvents.bind(game.rules);
  game.rules.handlePhysicsEvents=batch=>{
    collisions+=batch.filter(e=>e.type==='stoneHit').length;
    events(batch);
  };
  const launches=[];
  const launch=physics.launchStone.bind(physics);
  physics.launchStone=input=>{
    assert.equal(input.team,launches.length%2?'player':'ai');
    assert.equal(launches.length,settled);
    launches.push(input);
    return launch(input);
  };
  env.document.body={classList:{add:noop}};
  game.camera=camera.camera;
  game.setupScreenshotMode(shot);
  physics.launchStone=launch;
  const w=physics.world;
  const board=w.stones.filter(s=>s.state==='active');
  console.log(name,camera.mode,'settled',settled,'hits',collisions,'snow',w.snowLevel.toFixed(3),
    board.map(s=>s.team[0]+':'+s.x.toFixed(1)+','+s.z.toFixed(1)).join(' '));
  if(shot==='cup'){
    assert.equal(modal,'bracket');
    const snapshot=bracket.getSnapshot();
    assert.equal(snapshot.playIn.length,4);
    SC.HourglassHudController.prototype.renderTournamentModal.call(
      {config:cfg,el:{bracketContent:panel}},snapshot);
    assert.equal((panel.innerHTML.match(/class="b-card/g)||[]).length,11);
    assert.ok(snapshot.playIn.every(m=>m.winner));
    continue;
  }
  if(shot==='neck'||shot==='sink'){
    assert.equal(game.rules.match.currentEnd,6);
    assert.equal(game.rules.match.endHistory.length,5);
    if(shot==='neck'){
      assert.equal(w.sunkHistory.length,0);
      assert.ok(w.sweepActive && w.brushTrail.filter(p=>p.intensity>.6).length>10);
      assert.equal(w.stones.at(-1).state,'active');
      assert.equal(camera.mode,'coverA');
      assert.equal(w.stones.length,8);
      continue;
    }
    assert.equal(Math.round(100*w.snowLevel),53);
    assert.equal(settled,7);
    assert.equal(launches.length,8);
    assert.equal(w.sunkHistory.length,1);
    assert.equal(w.stones.at(-1).state,'sinking');
    assert.equal(w.stones.at(-1).team,'player');
    assert.ok(w.stones.at(-1).sinkAnimProgress>0&&w.stones.at(-1).sinkAnimProgress<.1);
    assert.ok(board.filter(s=>s.team==='ai').length>=3&&board.filter(s=>s.team==='player').length>=3);
    assert.ok(board.some(s=>s.z>cfg.SHEET.outerRingRadius&&s.z<cfg.SHEET.hogLineZ));
    continue;
  }
  assert.equal(settled,7);
  assert.ok(collisions>0);
  const cam=camera.camera;
  cam.aspect=1.6;cam.fov=45;cam.updateProjectionMatrix();cam.updateMatrixWorld();
  const pixels=(x,y,z)=>{
    const p=new THREE.Vector3(x,y,z).project(cam);
    return [Math.round(640*(1+p.x)),Math.round(400*(1-p.y))];
  };
  console.log('Projected centers',board.map(s=>pixels(s.x,.18,s.z).join(',')).join(' '));
  assert.ok(w.snowLevel<1 && w.snowLevel>0);
  for(const team of ['ai','player']){
    assert.ok(board.some(s=>s.team===team && Math.hypot(s.x,s.z)<3.79));
    if(shot==='cover')assert.ok(board.some(s=>s.team===team && s.z>4 && s.z<8));
  }
  if(shot==='cover'){
    assert.ok(w.sweepActive && w.brushTrail.filter(pt=>pt.intensity>.6).length>20);
    assert.equal(w.stones.at(-1).team,'player');
    const rock=w.stones.at(-1);
    const [x,y]=pixels(rock.x,.18,rock.z);
    assert.ok(x>440 && x<840 && y>430 && y<565);
    assert.ok(board.every(s=>pixels(s.x,.18,s.z)[1]>108));
    const visible=w.brushTrail.filter(pt=>pixels(pt.x,.046,pt.z)[1]<665);
    assert.ok(visible.length>4);
    const [tx,ty]=pixels(0,.019,0).map(n=>Math.round(n*.6));
    console.log('Neck at 768 px',tx,ty);
    assert.ok(Math.abs(ty-112)<=3);
    const centers=board.map(s=>pixels(s.x,.18,s.z));
    for(let i=0;i<centers.length;i++)for(let j=0;j<i;j++){
      assert.ok(Math.hypot(centers[i][0]-centers[j][0],centers[i][1]-centers[j][1])>32);
    }
    const squad=art.workshops.crew();
    squad.userData.update('sliding-player',rock,true,1.55,1.81,w.stones);
    squad.updateMatrixWorld();
    let runners=0;
    squad.traverseVisible(node=>{
      if(node.name!=='sweep')return;
      const bounds=new THREE.Box3().setFromObject(node);
      assert.ok(bounds.max.z<rock.z-.34);
      runners++;
    });
    assert.equal(runners,2);
    console.log('Visible sweep samples',visible.length);
  }
}
