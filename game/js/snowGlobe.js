/* Antique wrought-bronze hourglass, snow-draped cap, center-hole powder cascade and macro winter study.
   Art strictly obeys SnowCurling.CONFIG metre-scale bounds; zero render geometry participates in physics. */
(function(T, art, config){
  'use strict';
  const {parts,paint,repeat,move,seeded,color,cedarAtlas}=art.workshops;
  const H=config.HOURGLASS, S=config.SHEET, PI=Math.PI, TAU=PI*2;
  const floor=H.lowerFloorY, top=H.upperDomeTopY, neck=H.neckY, R=H.baseRadius*1.155;
  const lathe=(pairs,n=64)=>new T.LatheGeometry(pairs.map(([r,y])=>new T.Vector2(r,y)),n);

  function place(parent,name,geo,mat,x=0,y=0,z=0){
    const mesh=new T.Mesh(geo,mat);
    mesh.name=name;mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }

  function softSprite(){
    return paint(128,128,ctx=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,63);
      g.addColorStop(0,'rgba(255,255,255,1)');
      g.addColorStop(.32,'rgba(255,250,242,.72)');
      g.addColorStop(.72,'rgba(235,244,255,.18)');
      g.addColorStop(1,'rgba(235,244,255,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
  }

  function warmGlowSprite(){
    return paint(128,128,ctx=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,63);
      g.addColorStop(0,'rgba(255,252,232,1)');
      g.addColorStop(.26,'rgba(255,204,116,.66)');
      g.addColorStop(.62,'rgba(255,142,48,.18)');
      g.addColorStop(1,'rgba(255,120,30,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
  }

  /* Procedural hammered aged-bronze patina texture with rubbed antique gold highlights. */
  function agedBronzeAtlas(){
    const tex=paint(512,512,(ctx,r,w,h)=>{
      const g=ctx.createLinearGradient(0,0,w,h);
      g.addColorStop(0,'#4f3b26');g.addColorStop(.5,'#382819');g.addColorStop(1,'#4a3622');
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      // Hammered metal pits and warm rubbed bronze flecks.
      for(let i=0;i<9500;i++){
        const x=r()*w,y=r()*h,rad=.8+r()*3.4;
        const pick=r();
        ctx.fillStyle=pick<.42?'rgba(20,13,8,.34)':pick<.76?'rgba(154,116,64,.24)':'rgba(218,176,106,.26)';
        ctx.beginPath();ctx.arc(x,y,rad,0,TAU);ctx.fill();
      }
      // Fine lathe turning striations.
      for(let y=0;y<h;y+=3){
        ctx.fillStyle=r()>.5?'rgba(225,185,112,.06)':'rgba(15,10,6,.10)';
        ctx.fillRect(0,y,w,1.5);
      }
      // Subtle verdigris / antique dark oxidation streaks.
      for(let i=0;i<180;i++){
        ctx.fillStyle='rgba(46,54,48,.12)';
        ctx.fillRect(r()*w,r()*h,6+r()*24,2+r()*6);
      }
    });
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    return tex;
  }

  /* Macro crystalline snow texture for the snow-draped cap and lower powder drift. */
  function crystalSnowTex(){
    const tex=paint(512,512,(ctx,r,w,h)=>{
      ctx.fillStyle='#dfe9f5';ctx.fillRect(0,0,w,h);
      for(let i=0;i<24000;i++){
        const x=r()*w,y=r()*h,s=.7+r()*2.4;
        const k=r();
        ctx.fillStyle=k<.45?'rgba(255,255,255,.55)':k<.82?'rgba(148,173,204,.22)':'rgba(255,252,240,.82)';
        ctx.fillRect(x,y,s,s);
      }
    });
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.repeat.set(3,3);
    return tex;
  }

  /* Sculpted continuous snow blanket on the bronze crown plus smooth drifted snow skirt along the base step. */
  function addFrameSnow(root, snowMat){
    // Top cap fluffy undulating snow blanket (compact segment budget).
    const capGeo=new T.CylinderGeometry(R*.95,R*1.035,1.45,48,4,false);
    const p=capGeo.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const rad=Math.hypot(x,z), ang=Math.atan2(z,x);
      const u=Math.min(1,rad/(R*1.035));
      if(y>0){
        const dome=1.42*(1-u*u*.52);
        const puffs=.36*Math.sin(ang*6+rad*.32)+.26*Math.cos(ang*11-rad*.44)+.18*Math.sin(x*.38)*Math.cos(z*.38);
        const overhang=u>.85?-.42*Math.pow((u-.85)/.15,1.6):0;
        p.setY(i,.28+dome+puffs*(.35+.65*u)+overhang);
      }else{
        const lip=.14*Math.sin(ang*9)+.10*Math.cos(ang*15);
        p.setY(i,-.24+lip*u);
      }
    }
    capGeo.computeVertexNormals();
    const cap=place(root,'Crown snow cap',capGeo,snowMat,0,top+1.72,0);
    cap.receiveShadow=false;

    // Continuous sculpted snow collar nestled smoothly along the upper plinth step.
    const skirtGeo=new T.RingGeometry(R*.80,R*1.08,64,5);
    skirtGeo.rotateX(-PI/2);
    const sp=skirtGeo.attributes.position;
    for(let i=0;i<sp.count;i++){
      const x=sp.getX(i), z=sp.getZ(i);
      const rad=Math.hypot(x,z), ang=Math.atan2(x,z);
      const u=Math.max(0,Math.min(1,(rad-R*.80)/(R*.28)));
      const arch=Math.sin(u*PI);
      const frontGap=Math.abs(ang)<.36 ? Math.pow(Math.abs(ang)/.36,2.0) : 1.0;
      const waves=.66+.20*Math.sin(ang*5+1.1)+.14*Math.cos(ang*11-.6)+.08*Math.sin(ang*17);
      const h=arch*waves*frontGap*.98;
      sp.setY(i, -.02+h);
    }
    skirtGeo.computeVertexNormals();
    const skirt=place(root,'Base snow skirt',skirtGeo,snowMat,0,floor-.08,0);
    skirt.receiveShadow=false;
  }

  /* Heavy cast antique-bronze stepped base, top crown and four turned wrought-bronze pillars. */
  function cabinet(root, snowMat){
    const patina=agedBronzeAtlas();
    const bronze=new T.MeshPhongMaterial({
      color:color(0x8c6d46),map:patina,shininess:46,specular:0x8f7148
    });
    const rubbedBrass=new T.MeshPhongMaterial({
      color:color(0xd8a85e),map:patina,shininess:68,specular:0xffe2a4
    });

    // Broad stepped cast-bronze bottom plinth matching the reference silhouette.
    const bottom=lathe([
      [0,-3.55],[R*1.08,-3.55],[R*1.125,-3.38],[R*1.125,-3.08],[R*1.09,-2.88],
      [R*1.065,-2.52],[R*1.055,-1.28],[R*1.085,-.94],[R*1.085,-.58],
      [R*1.035,-.24],[R*.95,-.05],[0,-.05]
    ],64);
    // Thick cast-bronze upper crown rim with beveled molding.
    const crown=lathe([
      [0,-.08],[R*.96,-.08],[R*1.06,.16],[R*1.085,.56],[R*1.085,1.02],
      [R*1.045,1.38],[R*.98,1.62],[0,1.66]
    ],64);
    place(root,'Cast bronze plinth',bottom,bronze,0,floor);
    place(root,'Cast bronze crown',crown,bronze,0,top);

    // Highlighted rubbed-gold bevel rings around base and crown.
    const rimRing=new T.TorusGeometry(R,.14,8,64).rotateX(PI/2);
    repeat(root,'Rubbed brass mouldings',rimRing,rubbedBrass,[
      [floor-3.22,1.118],[floor-2.66,1.072],[floor-.74,1.082],[floor-.22,1.036],
      [top+.34,1.078],[top+1.06,1.078]
    ].map(([y,s])=>move(0,y,0,0,s)));

    // Engraved bronze laurel / scroll band encircling the plinth wall.
    const band=parts();
    for(let i=0;i<64;i++){
      const a=(i/64)*TAU;
      band.add(new T.TorusGeometry(.44,.075,4,10).scale(1.45,.72,1)
        .translate(0,0,R*1.062).rotateY(a).translate(0,floor-1.88,0),0xc99a52);
      band.add(new T.OctahedronGeometry(.20).scale(.85,1.45,.62)
        .translate(0,floor-1.88,R*1.066).rotateY(a),0xe6ba70);
    }
    place(root,'Engraved plinth filigree',band.build(),new T.MeshPhongMaterial({
      vertexColors:true,shininess:42,specular:0xf0c97a
    }));

    // Four turned wrought-bronze pillars positioned wide to frame the glass symmetrically like the reference.
    const pillarAngles=[PI*.405,-PI*.405,PI*.76,-PI*.76];
    const locations=pillarAngles.map(a=>move(Math.sin(a)*(R-.42),0,Math.cos(a)*(R-.42),a));

    const colSpan=top-floor;
    const pPts=[];
    const addPt=(r,y)=>pPts.push([r,y]);
    // Stepped bottom pedestal & lower baluster.
    addPt(1.36,floor-.02); addPt(1.36,floor+.38); addPt(1.16,floor+.62); addPt(1.24,floor+.96);
    addPt(.88,floor+1.35); addPt(.76,floor+2.1);
    // Waist rings aligned with the hourglass neck.
    addPt(.72,neck-2.6); addPt(1.06,neck-2.15); addPt(.84,neck-1.7);
    addPt(1.24,neck-.92); addPt(.98,neck-.35); addPt(1.12,neck); addPt(.98,neck+.35); addPt(1.24,neck+.92);
    addPt(.84,neck+1.7); addPt(1.06,neck+2.15); addPt(.70,neck+2.6);
    // Slender upper shaft rising cleanly to the upper crown collar.
    addPt(.66,top-2.8); addPt(.92,top-1.95); addPt(.78,top-1.35);
    addPt(1.18,top-.82); addPt(1.32,top-.42); addPt(1.32,top+.06);

    const baluster=lathe(pPts,20);
    repeat(root,'Turned bronze pillars',baluster,bronze,locations);

    // Finial ball knobs crowning the top lid above each pillar (reference silhouette detail).
    const finial=parts();
    finial.add(new T.CylinderGeometry(.68,.95,.46,16).translate(0,top+1.72,0),0x9c7642);
    finial.add(new T.SphereGeometry(.66,14,10).translate(0,top+2.26,0),0xc89a56);
    finial.add(new T.TorusGeometry(.96,.12,6,16).rotateX(PI/2).translate(0,neck-.92,0),0xd9ad62);
    finial.add(new T.TorusGeometry(.96,.12,6,16).rotateX(PI/2).translate(0,neck+.92,0),0xd9ad62);
    finial.add(new T.TorusGeometry(1.14,.11,6,16).rotateX(PI/2).translate(0,floor+.65,0),0xc89a56);
    finial.add(new T.TorusGeometry(1.12,.11,6,16).rotateX(PI/2).translate(0,top-.78,0),0xc89a56);
    repeat(root,'Pillar bronze rings & finials',finial.build(),new T.MeshPhongMaterial({
      vertexColors:true,shininess:58,specular:0xffe09c
    }),locations);

    addFrameSnow(root, snowMat);
    void colSpan;
  }

  /* Blown double-bulb crystal glass, three-stage center-hole snow cascade and peaked crystalline snowdrift. */
  function crystal(root, snowMat){
    // Smooth blown-glass spline: snug spherical upper dome monotonically tapering into the bronze lid, slender waist, full lower bulb.
    const waistR=Math.max(S.holeVisualRadius*1.42, 0.96);
    const curvePts=[
      [R*.84, floor-.02],
      [R*.91, floor+2.1],
      [R*.92, floor+5.0],
      [R*.82, floor+7.8],
      [R*.50, neck-3.0],
      [waistR*1.65, neck-1.15],
      [waistR, neck],
      [waistR*1.75, neck+1.15],
      [R*.52, neck+2.9],
      [H.villageRadius+.48, -.4],
      [H.villageRadius+1.25, 2.8],
      [H.villageRadius+1.45, 6.2],
      [H.villageRadius+.65, 9.6],
      [H.villageRadius*.86, 12.2],
      [H.villageRadius*.74, top+.02],
    ].map(([r,y])=>new T.Vector2(r,y));
    const spline=new T.SplineCurve(curvePts);
    const profile=spline.getPoints(64).map(v=>[Math.max(waistR*.96,v.x),v.y]);
    const geo=lathe(profile,56);
    const glass=createHourglassGlassMaterial();
    glass.side=T.FrontSide;
    const shell=place(root,'Hand-blown glass',geo,glass);
    shell.renderOrder=9;

    const inner=glass.clone();
    inner.side=T.BackSide;
    inner.uniforms.uFrostAmount.value=.03;
    place(root,'Inner glass rim',geo,inner).renderOrder=6;

    // Peaked fluffy lower snowdrift filling snugly to the lower glass wall; matches equipment.js placeStone surface contract.
    const moundMaxR=R*.885;
    const moundPeak=8.9;
    const moundSurface=(x,z)=>{
      const d=Math.hypot(x,z);
      const u=Math.min(1,d/moundMaxR);
      const cone=moundPeak*Math.pow(1-u,1.34);
      const bank=.65*(1-u*u);
      const micro=.22*Math.sin(x*1.12)*Math.cos(z*.92)+.09*Math.cos(x*2.4+z*2.1);
      return Math.max(0, cone + bank + micro*(1-u*.7));
    };

    const moundGeo=new T.PlaneGeometry(moundMaxR*2,moundMaxR*2,40,40).rotateX(-PI/2);
    const mp=moundGeo.attributes.position;
    for(let i=0;i<mp.count;i++){
      let x=mp.getX(i), z=mp.getZ(i);
      const d=Math.hypot(x,z);
      if(d>moundMaxR){
        const k=moundMaxR/d;
        x*=k; z*=k;
      }
      mp.setXYZ(i, x, moundSurface(x,z), z);
    }
    moundGeo.computeVertexNormals();
    const mound=place(root,'Lower snowdrift',moundGeo,new T.MeshPhongMaterial({
      color:0xf2f7fd,emissive:0x1b2736,map:snowMat.map,shininess:18,specular:0xa8c5e3
    }),0,floor+.22,0);
    // Keep upper village tree shadows from bleeding downward through the ice deck onto the lower drift.
    mound.receiveShadow=false;
    mound.userData.surface=moundSurface;

    const plate=place(root,'Lower glass bed',new T.CylinderGeometry(R*.89,R*.90,.36,48),
      new T.MeshPhongMaterial({color:0xb8cbe0,emissive:0x16202c,shininess:14}),0,floor+.10);
    plate.receiveShadow=false;

    /* Three-stage center-hole snow cascade:
       1. Rim feed: snow grains slide radially inward into the central rink hole at (0,0)
       2. Center fall stream: dense core + feathery outer grains falling straight from (0,0) through the waist
       3. Peak splash: soft powder mist puffing off the lower snow cone apex */
    const rand=seeded(812);
    const flakeMap=softSprite();

    // Stage 1: Rim feed around (0,0) rink hole.
    const rimCount=240;
    const rimGeo=new T.BufferGeometry();
    const rimPos=new Float32Array(rimCount*3);
    const rimPhase=new Float32Array(rimCount);
    const rimAng=new Float32Array(rimCount);
    for(let i=0;i<rimCount;i++){
      rimPhase[i]=rand();
      rimAng[i]=rand()*TAU;
    }
    rimGeo.setAttribute('position',new T.BufferAttribute(rimPos,3));
    const rimMat=new T.PointsMaterial({
      color:0xf6fbff,map:flakeMap,size:.24,transparent:true,depthWrite:false,opacity:.84
    });
    const rimFeed=new T.Points(rimGeo,rimMat);
    rimFeed.name='Hole rim snow feed';
    rimFeed.renderOrder=7;
    root.add(rimFeed);

    // Stage 2: Center fall stream from rink hole y=0 down through neck to the snowdrift peak.
    const fallCount=1150;
    const fallGeo=new T.BufferGeometry();
    const fallPos=new Float32Array(fallCount*3);
    const fallData=[];
    for(let i=0;i<fallCount;i++){
      const core=i<720;
      const ang=rand()*TAU;
      const spread=core ? Math.pow(rand(),1.4)*S.holeVisualRadius*.48 : S.holeVisualRadius*(.35+rand()*.65);
      fallData.push({
        ang,
        spread,
        phase:rand(),
        speed:.55+rand()*.55,
        swirl:(rand()-.5)*1.2,
        core
      });
    }
    fallGeo.setAttribute('position',new T.BufferAttribute(fallPos,3));
    const fallMat=new T.PointsMaterial({
      color:0xf7fbff,map:flakeMap,size:.34,transparent:true,depthWrite:false,opacity:.92
    });
    const stream=new T.Points(fallGeo,fallMat);
    stream.name='Center hole snow cascade';
    stream.renderOrder=7;
    root.add(stream);

    // Stage 3: Apex splash mist where the falling stream hits the lower snow cone.
    const splashCount=160;
    const splashGeo=new T.BufferGeometry();
    const splashPos=new Float32Array(splashCount*3);
    const splashMeta=[];
    for(let i=0;i<splashCount;i++){
      splashMeta.push({
        ang:rand()*TAU,
        phase:rand(),
        reach:.65+rand()*2.4,
        arc:.45+rand()*1.1
      });
    }
    splashGeo.setAttribute('position',new T.BufferAttribute(splashPos,3));
    const splashMat=new T.PointsMaterial({
      color:0xf2f8ff,map:flakeMap,size:.28,transparent:true,depthWrite:false,opacity:.68
    });
    const splash=new T.Points(splashGeo,splashMat);
    splash.name='Snowdrift apex splash';
    splash.renderOrder=7;
    root.add(splash);

    let flowIntensity=1.0;
    let flowSurge=false;

    function setSnowFlow(level, chimeSurge, flipping){
      flowIntensity=flipping ? 1.15 : Math.max(0,Math.min(1,level));
      flowSurge=chimeSurge;
      const active=flowIntensity>.006 || flipping;
      stream.visible=active;
      rimFeed.visible=active && !flipping;
      splash.visible=active && !flipping;
      const op=chimeSurge ? .98 : .48 + flowIntensity*.46;
      fallMat.opacity=op;
      rimMat.opacity=.32 + flowIntensity*.54;
      splashMat.opacity=.28 + flowIntensity*.42;
    }

    function animate(t, flipping){
      const apexY=mound.position.y + mound.scale.y * moundPeak;
      const dropSpan=Math.max(4.0, -apexY + 0.15);
      const speedMult=(flowSurge ? 1.75 : 1.0) * (flipping ? -1.45 : 1.0);
      const widthScale=flipping ? 1.25 : (.42 + flowIntensity*.68);

      // Update Stage 1: radial snow feed into the central rink hole (0,0).
      if(rimFeed.visible){
        for(let i=0;i<rimCount;i++){
          const p=((rimPhase[i]+t*.42)%1);
          const rad=S.holeVisualRadius*(1.75 - 1.55*p);
          const a=rimAng[i]+p*.65;
          const y=p<.76 ? .04*(1-p) : -.28*((p-.76)/.24);
          rimPos[i*3]=Math.cos(a)*rad;
          rimPos[i*3+1]=y;
          rimPos[i*3+2]=Math.sin(a)*rad;
        }
        rimGeo.attributes.position.needsUpdate=true;
      }

      // Update Stage 2: vertical stream strictly aligned with (0,0) center hole -> neck -> lower drift apex.
      if(stream.visible){
        for(let i=0;i<fallCount;i++){
          const d=fallData[i];
          const raw=(d.phase + t*d.speed*speedMult*.48)%1;
          const u=raw<0 ? raw+1 : raw; // 0 at center hole (y=0), 1 at lower snowdrift peak
          const y= -u*dropSpan;
          // Pinch tightly at the glass waist (near neck) and fan subtly as grains enter the lower bulb.
          const waistDist=Math.abs(y-neck)/Math.max(1,Math.abs(neck));
          const pinch=d.core ? (.36 + .64*Math.min(1,waistDist)) : (.55 + .85*Math.pow(u,1.35));
          const r=d.spread*pinch*widthScale;
          const a=d.ang + d.swirl*u*1.8;
          fallPos[i*3]=Math.cos(a)*r;
          fallPos[i*3+1]=y;
          fallPos[i*3+2]=Math.sin(a)*r;
        }
        fallGeo.attributes.position.needsUpdate=true;
      }

      // Update Stage 3: powder mist splashing off the lower snowdrift peak.
      if(splash.visible){
        for(let i=0;i<splashCount;i++){
          const m=splashMeta[i];
          const u=(m.phase + t*.85)%1;
          const r=m.reach*u;
          const y=apexY + Math.sin(u*PI)*m.arc - u*u*1.45;
          splashPos[i*3]=Math.cos(m.ang)*r;
          splashPos[i*3+1]=y;
          splashPos[i*3+2]=Math.sin(m.ang)*r;
        }
        splashGeo.attributes.position.needsUpdate=true;
      }
    }

    animate(0,false);
    return {
      glassMesh:shell,glassMat:glass,
      neckStream:stream,neckStreamMat:fallMat,
      lowerSnowMound:mound,setSnowFlow,animate
    };
  }

  function buildHourglass(scene){
    const root=new T.Group();
    root.name='Snowglass | wrought bronze and blown crystal';
    const frame=new T.Group();
    frame.name='Frame';
    root.add(frame);

    const snowTex=crystalSnowTex();
    const snowMat=new T.MeshPhongMaterial({
      color:0xf0f6fd,map:snowTex,shininess:14,specular:0x7e9ec2
    });

    cabinet(frame, snowMat);

    // Ornate double-tier front escutcheon raised cleanly on the stepped bronze plinth so both plaques sit comfortably in frame.
    const plaqueGroup=new T.Group();
    plaqueGroup.name='Front Plaque Assembly';
    plaqueGroup.position.set(0, floor+.42, R*1.125);
    plaqueGroup.rotation.x=-.15;
    frame.add(plaqueGroup);

    const setting=parts();
    // Main cast-bronze plaque frame with beveled molding and four brass rivets.
    setting.beam(0,0,0,16.8,4.68,.46,0xa57c41,0,0,false);
    setting.beam(0,0,-.54,17.4,4.95,.98,0x332215,0,0,false);
    for(const x of [-8.08,8.08])for(const y of [-2.02,2.02]){
      setting.round(x,y,.25,.21,.15,0xf2cb7c,PI/2);
    }
    // Lower sub-plaque bar tucked cleanly beneath the main plaque above the tabletop edge.
    setting.beam(0,-3.02,.10,11.8,1.48,.40,0x8c6734,0,0,false);
    setting.beam(0,-3.02,-.34,12.2,1.68,.76,0x271910,0,0,false);

    place(plaqueGroup,'Bronze score surround',setting.build(),
      new T.MeshPhongMaterial({vertexColors:true,shininess:52,specular:0xf3cb84}));

    const refs=crystal(root, snowMat);

    const plaqueRig=createPlaqueCanvasRig(config);
    const subPlaqueRig=createSubPlaqueRig();
    const plaqueMat=new T.MeshBasicMaterial({map:plaqueRig.texture,toneMapped:false});
    const subMat=new T.MeshBasicMaterial({map:subPlaqueRig.texture,toneMapped:false});

    const front=place(plaqueGroup,'Score • cabinet',new T.PlaneGeometry(16.0,4.24),plaqueMat,0,0,.26);
    const subFront=place(plaqueGroup,'Subplaque • cabinet',new T.PlaneGeometry(11.2,1.28),subMat,0,-3.02,.34);

    // Inside-the-globe rink scoreboard mounted behind the north end of the frozen lake.
    const inner=place(root,'Score • lake',new T.PlaneGeometry(8.6,2.24),plaqueMat,0,1.84,-H.villageRadius*.865);
    const posts=parts();
    for(const x of [-3.68,3.68])posts.beam(x,.88,inner.position.z-.16,.28,1.84,.34,0x493221);
    posts.beam(0,1.84,inner.position.z-.153,9.0,2.52,.28,0x5a3e28);
    const supports=place(root,'Score • supports',posts.build(),new T.MeshLambertMaterial({vertexColors:true}));
    const supportGeo=supports.geometry.attributes.position, rest=supportGeo.array.slice();
    function setVenue(lv){
      const rise=lv.props.hasTrain?2.06:0;
      inner.position.y=1.84+rise;
      for(let i=0;i<supportGeo.count;i++){
        const y=rest[3*i+1];
        supportGeo.setY(i,y+(y>0?rise:0));
      }
      supportGeo.needsUpdate=true;
      supports.geometry.computeBoundingSphere();
    }

    // Soft turning-hand silhouette overlay during hourglass flips.
    const shadow=paint(256,256,ctx=>{
      ctx.filter='blur(12px)';ctx.fillStyle='#080409';
      ctx.beginPath();ctx.ellipse(189,113,63,76,-.53,0,PI*2);ctx.fill();
      ctx.lineWidth=25;ctx.lineCap='round';ctx.strokeStyle='#080409';
      for(let i=0;i<4;i++){
        ctx.beginPath();ctx.moveTo(206,70+i*28);ctx.quadraticCurveTo(86,57+i*21,48+Math.abs(i-1)*15,36+i*33);ctx.stroke();
      }
      ctx.beginPath();ctx.moveTo(163,128);ctx.lineTo(128,201);ctx.stroke();
    });
    const handShadowMat=new T.MeshBasicMaterial({map:shadow,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
    const handShadow=place(root,'Turning hand',new T.PlaneGeometry(42,42),handShadowMat,11,neck,R*1.14);
    handShadow.renderOrder=12;

    root.userData={
      ...refs,
      plaqueRig,
      subPlaqueRig,
      handShadow,
      handShadowMat,
      setVenue,
      view(inside,flip){
        frame.visible=front.visible=subFront.visible=refs.glassMesh.visible=!inside;
        handShadow.visible=flip;
      }
    };
    return root;
  }
  art.buildHourglass=buildHourglass;

  /* Soft distant fireplace flames for the blurred macro hearth background. */
  function firelight(root,x,y,z){
    const flame=new T.ShaderMaterial({
      uniforms:{time:{value:1.5}},transparent:true,side:T.DoubleSide,depthWrite:false,
      vertexShader:`
        varying vec2 st;
        void main(){ st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        uniform float time;
        varying vec2 st;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
        float noise(vec2 p){
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main(){
          float y=st.y;
          float x=st.x+sin(time*2.2-9.*y)*(.018+.05*y);
          vec2 p=vec2(x*9.,y*4.-time*2.8);
          float f=.7*noise(p)+.21*noise(2.1*p)+.09*noise(5.*p);
          float heat=1.22-1.46*y+.80*(f-.5)-pow(abs(x-.5)*2.,2.8);
          float a=smoothstep(.16,.46,heat)*smoothstep(.0,.08,y)*smoothstep(0.,.18,min(st.x,1.-st.x));
          vec3 col=mix(vec3(.88,.14,.02),vec3(1.,.54,.10),smoothstep(.32,.76,heat));
          gl_FragColor=vec4(mix(col,vec3(1.,.90,.55),smoothstep(.78,1.15,heat)),a*.88);
        }`
    });
    place(root,'Fire • tongues',new T.PlaneGeometry(21,15),flame,x,y+8,z);
    const glow=new T.Sprite(new T.SpriteMaterial({
      map:warmGlowSprite(),color:0xff6d1c,opacity:.48,blending:T.AdditiveBlending,depthWrite:false,fog:false
    }));
    glow.scale.set(52,42,1);glow.position.set(x,y+6,z+2);root.add(glow);
    return t=>{flame.uniforms.time.value=t;glow.material.opacity=.46+.06*Math.sin(t*7.8);};
  }

  /* Vintage wrought-iron table lantern on the right side (matching the warm macro reference foreground). */
  function buildTableLantern(root, x, y, z){
    const iron=parts(), glow=parts();
    const metal=0x33251a, brass=0x9e743c;
    // Footed octagonal lantern base & roof cap.
    iron.round(0,.55,0,5.2,1.1,metal,0,0,8,4.6);
    iron.round(0,11.6,0,4.9,1.2,metal,0,0,8,3.6);
    iron.round(0,13.1,0,3.6,1.8,metal,0,0,8,1.4);
    iron.round(0,14.5,0,1.2,1.1,brass,0,0,8,.7);
    iron.add(new T.TorusGeometry(1.45,.26,8,20).translate(0,16.1,0),brass);
    // Corner posts and diamond lattice bars.
    for(let i=0;i<4;i++){
      const a=PI*.25+i*PI*.5;
      const cx=Math.cos(a)*4.2, cz=Math.sin(a)*4.2;
      iron.round(cx,6.2,cz,.38,10.8,metal,0,0,6);
      const sideA=i*PI*.5;
      const sx=Math.cos(sideA)*3.9, sz=Math.sin(sideA)*3.9;
      iron.beam(sx,6.2,sz,.24,9.8,.28,metal,0,sideA+.45,false);
      iron.beam(sx,6.2,sz,.24,9.8,.28,metal,0,sideA-.45,false);
      // Warm amber seeded glass panes inside the lattice.
      glow.beam(Math.cos(sideA)*3.4,6.1,Math.sin(sideA)*3.4,.18,9.2,5.6,0xffad42,0,sideA,false);
    }
    const g=new T.Group();
    g.name='Vintage wrought-iron lantern';
    g.position.set(x,y,z);
    g.rotation.y=-.35;
    place(g,'Lantern • ironwork',iron.build(),new T.MeshPhongMaterial({
      vertexColors:true,shininess:38,specular:0x8a6d45
    }));
    place(g,'Lantern • amber glass',glow.build(),new T.MeshBasicMaterial({
      vertexColors:true,color:new T.Color(1.45,1.08,.74),transparent:true,opacity:.88
    }));
    // Soft glowing candle flame & halo inside the lantern.
    const halo=new T.Sprite(new T.SpriteMaterial({
      map:warmGlowSprite(),color:0xffaa38,opacity:.92,blending:T.AdditiveBlending,depthWrite:false,fog:false
    }));
    halo.scale.set(22,24,1);halo.position.set(0,6.2,0);g.add(halo);
    const lampLight=new T.PointLight(0xff9c38,2.2,62,1.65);
    lampLight.position.set(x-3,y+7.5,z+4);
    root.add(g,lampLight);
    return t=>{
      const flicker=.88+.10*Math.sin(t*11.2)+.05*Math.cos(t*17.5);
      halo.material.opacity=flicker;
      lampLight.intensity=2.15*flicker;
    };
  }

  /* Macro foreground snow-dusted pine sprig and sculpted pinecone on the front-left tabletop. */
  function buildForegroundSprig(root, x, y, z){
    const g=new T.Group();
    g.name='Macro pine sprig and pinecone';
    g.position.set(x,y,z);
    const body=parts();
    // Layered pinecone scales.
    for(let row=0;row<6;row++){
      const u=row/5;
      const rad=1.85*Math.sin((.18+u*.78)*PI);
      const count=7+(row%2);
      for(let i=0;i<count;i++){
        const a=(i/count)*TAU+row*.42;
        const scale=new T.ConeGeometry(.55,1.35,5).rotateZ(.95-u*.35).rotateY(a)
          .translate(Math.cos(a)*rad*.55, .9+row*.72, Math.sin(a)*rad*.55);
        body.add(scale,row%2?0x4d3221:0x3c2517);
      }
    }
    // Evergreen needle twigs fanned beside the pinecone with tiny frost dots.
    for(let b=0;b<4;b++){
      const ba=-.5+b*.38;
      for(let k=0;k<16;k++){
        const dist=1.8+k*.68;
        const s=k%2?1:-1;
        body.beam(
          Math.cos(ba)*dist - Math.sin(ba)*s*.55,
          .45+Math.sin(k*.6)*.22,
          Math.sin(ba)*dist + Math.cos(ba)*s*.55,
          1.4,.14,.22, k%3===0?0x274c3b:0x1a382b, 0, ba+s*.72, false
        );
        if(k%4===0){
          body.add(new T.SphereGeometry(.26,6,5).translate(
            Math.cos(ba)*dist, .64, Math.sin(ba)*dist
          ), 0xe6f0fa);
        }
      }
    }
    place(g,'Foreground pinecone & bough',body.build(),new T.MeshLambertMaterial({vertexColors:true}));
    root.add(g);
  }

  /* Dark oak winter study table, soft hearth, snow-dusted stacked books, vintage lantern and night window. */
  function buildCabinInterior(scene){
    const root=new T.Group();
    root.name='Hearth | macro winter study';
    const room=parts(), gold=parts(), masonry=parts(), snowDust=parts(), rand=seeded(6438);
    const y=floor-3.6;

    // Deep tabletop contact shadow directly under the bronze plinth.
    const aoTex=paint(192,192,c=>{
      const g=c.createRadialGradient(96,96,38,96,96,96);
      g.addColorStop(0,'rgba(4,2,1,0.96)');g.addColorStop(.55,'rgba(6,3,2,0.72)');g.addColorStop(1,'rgba(6,3,2,0)');
      c.fillStyle=g;c.fillRect(0,0,192,192);
    });
    place(root,'Table • contact shadow',new T.PlaneGeometry(R*3.1,R*3.1).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false}),0,y+.02,0);

    const atlas=cedarAtlas();
    const darkWood=0x2c1b12, trimWood=0x3c2518, brass=0xa87a3c;
    const wall=-68, fx=-46, fz=-45;

    // Rich dark antique oak planks for the study tabletop & dim background wainscoting.
    for(let i=0;i<24;i++){
      room.beam(0,y+2.5+i*5.14,wall,260,5.08,2,i%2?0x221510:0x271812);
      room.beam(0,y-1.8,-62+i*6.2,240,3.6,6.14,i%3===0?0x3a2417:0x42291a);
    }
    for(let i=-4;i<=4;i++) room.beam(i*28,y+34,wall+2,3.4,108,4.4,0x1a100c);
    for(const h of [6,44,48]) room.beam(0,y+h,wall+3,230,2.2,3.8,darkWood);

    // Subdued distant stone hearth on the left (soft contrast so the hourglass stays hero).
    room.beam(fx,y+20,fz-8,40,56,13,0x1a110e);
    room.beam(fx,y+10,fz,24,21,2,0x090607);
    for(let j=0;j<9;j++){
      for(const s of [-1,1])for(let i=0;i<2;i++){
        const shade=[0x463226,0x523c2e,0x3a281f,0x32241e][Math.floor(rand()*4)];
        masonry.beam(fx+s*(13.4+i*4.4),y+1.65+j*3.2,fz+1,4.3,3.05,5.8+rand(),shade,0,0,false);
      }
      if(j>5)for(let i=-2;i<=2;i++)masonry.beam(fx+i*4.45,y+1.65+j*3.2,fz+1,4.35,3.05,6.1,0x493529,0,0,false);
    }
    room.beam(fx,y+1.25,fz+3.6,41,2.5,14,0x211510);
    room.beam(fx,y+28.8,fz+1,45,2.2,13,0x271811);
    room.beam(fx,y+30.3,fz+1,46,1.15,14,0x4a2f1f);
    for(let i=0;i<6;i++){
      room.round(fx+(i%3-1)*3.3,y+3.3+.62*Math.floor(i/2),fz+5+rand(),1,9.5,0x24130d,0,PI*.5+rand()*.4-.2,8);
    }
    const flame=firelight(root,fx,y+2,fz+3.12);
    const hearthLight=new T.PointLight(0xff7426,2.15,72,1.65);
    hearthLight.position.set(fx+4,y+10,fz+16);
    root.add(hearthLight);

    // Two flat-stacked leather antique books on the left tabletop dusted with snow (matching reference).
    const bookBaseX=-36, bookBaseZ=14;
    // Bottom large leather tome.
    room.beam(bookBaseX,y+2.2,bookBaseZ,18.5,4.2,13.2,0x3a2318,0,.18);
    room.beam(bookBaseX+.4,y+2.2,bookBaseZ+.3,17.4,3.5,12.2,0xd8c6a3,0,.18,false);
    gold.beam(bookBaseX-8.8,y+2.2,bookBaseZ+1.6,.5,4.1,13.2,brass,0,.18,false);
    // Top slightly rotated tome.
    room.beam(bookBaseX-1.5,y+6.1,bookBaseZ-1.2,16.2,3.6,11.6,0x29382e,0,.34);
    room.beam(bookBaseX-1.1,y+6.1,bookBaseZ-.9,15.2,3.0,10.7,0xd9c9a8,0,.34,false);
    // Soft feathered powder-snow dusting across the top antique book cover (no jagged polygon edge).
    const bookDustTex=paint(256,256,(ctx,r)=>{
      const g=ctx.createRadialGradient(128,128,14,128,128,118);
      g.addColorStop(0,'rgba(235,244,252,0.88)');
      g.addColorStop(0.55,'rgba(220,234,248,0.52)');
      g.addColorStop(1,'rgba(210,226,244,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
      for(let i=0;i<1600;i++){
        const a=r()*TAU, d=Math.pow(r(),.65)*112;
        ctx.fillStyle='rgba(255,255,255,'+(.15+r()*.38)+')';
        ctx.fillRect(128+Math.cos(a)*d,128+Math.sin(a)*d,1.5+r()*2.5,1.5+r()*2.5);
      }
    });
    const bookSnow=place(root,'Book snow dusting',new T.PlaneGeometry(15.2,10.6).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:bookDustTex,transparent:true,depthWrite:false}),
      bookBaseX-1.4,y+7.96,bookBaseZ-1.1);
    bookSnow.rotation.y=.34;

    // Distant dim wintry mullioned window on the upper right.
    const windowTex=paint(512,512,(ctx,r,w,h)=>{
      const g=ctx.createLinearGradient(0,0,0,h);
      g.addColorStop(0,'#070f1a');g.addColorStop(.78,'#213649');g.addColorStop(1,'#4c687d');
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      for(let i=0;i<42;i++){
        const x=r()*w,l=r()*260+80;
        ctx.strokeStyle=i<18?'#162838':'#0c1a27';
        for(let k=0;k<120;k++){
          const u=r(),a=h-l+l*u;
          ctx.lineWidth=1+r()*3.2;
          ctx.beginPath();ctx.moveTo(x,a);ctx.lineTo(x+l*(r()-.5)*u*.5,a+3+r()*(6+u*24));ctx.stroke();
        }
      }
    });
    place(root,'Wintry night window',new T.PlaneGeometry(54,42),
      new T.MeshBasicMaterial({map:windowTex,fog:false}),34,y+28,wall+4.5);
    for(let j=0;j<=3;j++) room.beam(8+j*17.5,y+28,wall+6,1.8,43,3.0,0x160f0c);
    for(const h of [7,21,35,49]) room.beam(34,y+h,wall+6,56,1.6,3.0,0x160f0c);
    room.beam(34,y+6,wall+7,60,1.6,6.8,trimWood);

    // Outdoor snow softly falling beyond the window panes.
    const winSnow=new T.BufferGeometry(), wCoords=[];
    for(let i=0;i<320;i++) wCoords.push(9+rand()*50,rand()*40,wall+5.1);
    winSnow.setAttribute('position',new T.Float32BufferAttribute(wCoords,3));
    const flakes=new T.Points(winSnow,new T.PointsMaterial({
      size:.42,map:softSprite(),transparent:true,depthWrite:false,color:0xd8e8f8,opacity:.72
    }));
    root.add(flakes);

    // Right foreground vintage glowing wrought-iron lantern + left macro pine sprig & pinecone.
    const animateLantern=buildTableLantern(root, 34.5, y+.02, 17.5);
    buildForegroundSprig(root, -30.5, y+.15, 29.5);

    place(root,'Room • oak joinery',room.build(),new T.MeshLambertMaterial({map:atlas,vertexColors:true})).receiveShadow=true;
    place(root,'Room • stone hearth',masonry.build(),new T.MeshLambertMaterial({map:atlas,vertexColors:true}));
    place(root,'Room • aged brass',gold.build(),new T.MeshPhongMaterial({vertexColors:true,shininess:40,specular:0x8a6b3e}));
    void snowDust;

    root.userData={
      hearthLight,
      animate(t){
        flame(t);
        animateLantern(t);
        const p=winSnow.attributes.position;
        for(let i=0;i<p.count;i++) p.setY(i,y+48-((wCoords[i*3+1]+t*(1.8+i%5*.42))%40));
        p.needsUpdate=true;
      }
    };
    root.userData.animate(0);
    return root;
  }
  art.buildCabinInterior=buildCabinInterior;
})(THREE,window.SnowHourglassAssets,window.SNOW_CONFIG);
