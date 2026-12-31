// Run with node tests/venues.cjs from the checkout.
const assert = require('node:assert/strict');
const {readFileSync,readdirSync} = require('node:fs');
const {join} = require('node:path');
const cfg = require('../game/js/config.js');
const {computeLocalFriction, computeCrosswindX, computeSnowDrainRate} = require('../game/js/physics.js');

const levels=cfg.LEVELS;
assert.equal(levels.length,8);
assert.equal(new Set(levels.map(l=>l.props.theme)).size,8);
for (const [i,l] of levels.entries()) {
  assert.equal(i,l.index);
  assert.ok(l.shortName && l.mechanic);
}
const mu=(i,x=0,z=0)=>computeLocalFriction(x,z,1,levels[i].physics,cfg,false);
assert.equal(levels[1].physics.zones.length,2);
assert.equal(levels[2].physics.zones.length,3);
for (const i of [1,2]) {
  for (const zone of levels[i].physics.zones){
    const base=mu(i,0,cfg.SHEET.deliveryZ);
    const atCenter=mu(i,zone.x,zone.z);
    assert.ok(zone.kind==='slick' ? atCenter<base : atCenter>base,zone.label);
    assert.ok(Math.abs(atCenter/base-zone.frictionMult)<1e-6,zone.label);
  }
}
const coast=levels[3].physics;
assert.ok(computeCrosswindX(coast.windPulsePeriod*.25,coast)>computeCrosswindX(0,coast));
assert.ok(computeCrosswindX(coast.windPulsePeriod*.75,coast)>0);
assert.ok(mu(4,-2)<mu(4,2));
assert.ok(levels[5].physics.curlScale>levels[0].physics.curlScale);
const bell=levels[6].physics;
const tick=t=>computeSnowDrainRate(t,bell,cfg);
assert.equal(tick(bell.chimeDuration).chimeSurge,false);
assert.equal(tick(bell.chimePeriod).chimeSurge,true);
assert.ok(Math.abs(tick(0).rate/tick(bell.chimeDuration).rate-bell.chimeDrainMult)<1e-6);
assert.ok(mu(7)<mu(0));
console.log('PASS: venue identifiers, ice patches, drifts, crosswind, lane drag, curl, chime and palace ice.');

const game=join(__dirname,'../game');
for(const path of readdirSync(game,{recursive:true})){
  if(!/\.(js|css|html)$/i.test(path)) continue;
  const src=readFileSync(join(game,path),'utf8');
  assert.doesNotMatch(src,/\b[123] PTS?\b/i,path);
  assert.doesNotMatch(src,/\p{Script=Han}|(?:name|title|label|mechanic)Zh\b/u,path);
}
const html=readFileSync(join(game,'index.html'),'utf8');
assert.match(html,/<html lang="en">/);
assert.ok(html.includes('<title>'+cfg.GAME_META.title+'</title>'));
console.log('PASS: English document, title and source text.');
