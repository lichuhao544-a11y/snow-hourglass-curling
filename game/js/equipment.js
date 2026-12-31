/* Arena equipment: all player meshes are presentation only. */
(function(T,art,config){
  'use strict';
  const shop=art.workshops, S=config.SHEET;
  const {parts,paint,color}=shop;
  const PI=Math.PI;
  const v=(...xyz)=>new T.Vector3(...xyz);
  const kit={player:0x16487c,ai:0x9c3028};
  const R=S.stoneRadius, h=S.stoneHeight;
  function profile(points){
    return new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(R*x,h*y)),24);
  }
  function templates(granite){
    const body=profile([[0,.025],[.62,.025],[.78,.06],[.94,.18],[1,.38],[1,.56],[.97,.71],[.84,.88],[.61,.975],[0,.975]]);
    const rock=new T.MeshPhongMaterial({map:granite,specular:0x565151,shininess:32});
    const paintwork=parts();
    paintwork.add(profile([[0,.90],[.69,.90],[.66,1.01],[.46,1.055],[.21,1.09],[0,1.09]]),0xffffff);
    const line=new T.CatmullRomCurve3([[.28,.99],[.34,1.31],[.28,1.47],[.03,1.5],[-.45,1.48]].map(([x,y])=>v(x*R,y*h,0)));
    paintwork.add(new T.TubeGeometry(line,10,R*.104,8),0xffffff);
    paintwork.add(new T.SphereGeometry(R*.104,8,4).translate(-.45*R,1.48*h,0),0xffffff);
    const handle=paintwork.build();
    const contact=new T.PlaneGeometry(2.9*R,2.9*R).rotateX(-PI/2);
    const shadow=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:paint(64,64,c=>{
      const g=c.createRadialGradient(32,32,10,32,32,32);
      g.addColorStop(0,'#030811fa');g.addColorStop(.43,'#0a142595');g.addColorStop(1,'#101e3500');
      c.fillStyle=g;c.fillRect(0,0,64,64);
    })});
    const enamel={};
    for(const team of Object.keys(kit)){
      const tint=color(team==='player'?0x1276c2:0xd52c23);
      enamel[team]=new T.MeshPhongMaterial({color:tint,emissive:tint,emissiveIntensity:.15,shininess:15,specular:0x262222});
    }
    return team=>{
      const group=new T.Group();
      const base=new T.Mesh(body,rock),cap=new T.Mesh(handle,enamel[team]);
      const patch=new T.Mesh(contact,shadow);
      patch.position.y=.015;
      base.receiveShadow=true;
      group.add(base,cap,patch);
      group.userData.contact=patch;
      return group;
    };
  }
  shop.stone=templates;

  function wool(){
    return paint(128,128,c=>{
      c.fillStyle='#faf8f3';c.fillRect(0,0,128,128);
      c.strokeStyle='#a9a6a0';c.lineWidth=1.2;
      for(let y=0;y<=128;y+=8)for(let x=0;x<128;x+=6){
        c.beginPath();c.moveTo(x,y);c.lineTo(x+3,y+6);c.lineTo(x+6,y);c.stroke();
      }
    });
  }
  // A shared knitted fabric with separately posed arms for each job.
  function athlete(team,role,side,material){
    const m=parts(),coat=kit[team],pants=0x202335,boot=0x362621,cream=0xf5ebd5;
    const delivery=role==='deliver',sweep=role==='sweep';
    const bend=delivery?.97:sweep?.55:.08, hip=delivery?.332:.49;
    const headZ=Math.sin(bend)*.46,headY=hip+Math.cos(bend)*.46+.113;
    function oval(x,y,z,a,b,d,c){
      m.add(new T.SphereGeometry(1,a<.065?6:9,a<.065?4:6).scale(a,b,d).translate(x,y,z),c);
    }
    function link(a,b,r,c,t=r){
      const axis=b.clone().sub(a),mid=a.clone().lerp(b,.5);
      m.add(new T.CylinderGeometry(t,r,axis.length(),8)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.normalize())).translate(...mid.toArray()),c);
    }
    for(const sign of [-1,1]){
      const x=.093*sign,z=delivery?(sign<0?-.42:.15):.127*sign;
      const knee=v(x,.255,z*.67+(delivery?.109:.068));
      link(v(x*.8,hip,0),knee,.103,pants,.086);
      link(knee,v(x,.088,z),.085,pants,.069);
      oval(x,.075,z+.04,.086,.071,.156,boot);
      oval(x,.03,z+.04,.084,.026,.157,0x14161c);
      m.beam(x,.124,z+.081,.112,.018,.041,cream,0,0,false);
      const shoulder=v(sign*.157,headY-.185,headZ*.72);
      const hand=delivery?v(sign*.185,.295,sign>0?.658:.42):
        sweep?v(sign*.14-side*.169,.45+sign*side*.136,.428):v(sign*.27,sign>0?.519:.94,sign>0?.1:.596);
      const elbow=shoulder.clone().lerp(hand,.5).add(v(sign*.047,-.068,-.039));
      link(shoulder,elbow,.087,coat,.074);link(elbow,hand,.073,coat,.052);
      oval(hand.x,hand.y,hand.z,.062,.08,.064,boot);
      oval(sign*.047,headY+.012,headZ+.111,.013,.018,.014,0x211912);
    }
    link(v(0,hip-.06,0),v(0,headY-.147,headZ*.8),.178,coat,.202);
    m.round(0,hip+.018,.027,.183,.035,cream,bend);
    oval(0,headY-.109,headZ-.024,.168,.077,.17,team==='ai'?0xe6b252:0x96b9c8);
    oval(0,headY,headZ,.128,.149,.126,0xde9c75);
    oval(0,headY-.014,headZ+.123,.025,.027,.024,0xca8058);
    oval(0,headY+.126,headZ-.009,.149,.133,.149,coat);
    m.round(0,headY+.086,headZ,.157,.06,cream,0,0,14);
    oval(0,headY+.271,headZ-.02,.051,.055,.055,coat);
    if(sweep){
      link(v(-side*.61,.058,.428),v(side*.21,.844,.428),.019,0xdaaa62);
      m.beam(-side*.61,.056,.428,.148,.061,.308,0xe49932);
      m.beam(-side*.61,.019,.428,.147,.031,.312,boot);
    }else if(!delivery){
      link(v(-.27,.94,.596),v(-.31,.072,.975),.019,cream);
      m.beam(-.31,.034,.975,.272,.058,.129,coat);
    }
    const mesh=new T.Mesh(m.build(),material);mesh.name=role;
    return mesh;
  }
  shop.crew=function(){
    const root=new T.Group(),squads={};
    const fabric=new T.MeshLambertMaterial({vertexColors:true,map:wool()});
    for(const team of Object.keys(kit)){
      const dir=team==='player'?1:-1;
      const skip=athlete(team,'skip',dir,fabric);
      skip.position.set(dir*(S.halfWidth+.24),0,-dir*S.outerRingRadius*.78);
      const thrower=athlete(team,'deliver',dir,fabric);
      thrower.rotation.y=PI;
      const pair=new T.Group();
      for(const s of [-1,1]){
        const person=athlete(team,'sweep',s,fabric);
        person.position.x=s*.72;
        pair.add(person);
      }
      root.add(skip,thrower,pair);
      squads[team]={skip,thrower,pair,dir};
    }
    // One soft contact pass for all skaters, independent of cached scenery shadows.
    const stamp=new T.InstancedMesh(new T.PlaneGeometry(.87,.64).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:paint(64,64,c=>{
        const g=c.createRadialGradient(32,32,4,32,32,32);
        g.addColorStop(0,'#101826b0');g.addColorStop(1,'#16254000');
        c.fillStyle=g;c.fillRect(0,0,64,64);
      }),transparent:true,depthWrite:false}),5);
    stamp.name='Rink • skate shadows';root.add(stamp);
    // Anchor two small fans of powder to the moving broom heads, in crew space.
    const grains=new T.InstancedMesh(new T.OctahedronGeometry(1),
      new T.MeshBasicMaterial({color:0xf8fcff,toneMapped:false,transparent:true,opacity:.99,depthWrite:false}),96);
    grains.name='Brushed powder';
    grains.frustumCulled=false;
    grains.renderOrder=5;
    root.add(grains);
    // A fine low plume sits under the larger airborne grains at each brush.
    const mist=new T.InstancedMesh(new T.PlaneGeometry(.84,.54),
      new T.MeshBasicMaterial({map:paint(64,64,c=>{
        const g=c.createRadialGradient(32,32,0,32,32,32);
        g.addColorStop(0,'#faffffae');
        g.addColorStop(.45,'#e6f7ff62');
        g.addColorStop(1,'#d9efff00');
        c.fillStyle=g;c.fillRect(0,0,64,64);
      }),toneMapped:false,transparent:true,depthWrite:false}),2);
    mist.frustumCulled=false;
    mist.renderOrder=4;
    root.add(mist);
    const dustMatrix=new T.Matrix4(),contact=v(0,0,0);
    function dust(body,pair,side,t){
      body.updateMatrix();
      pair.updateMatrix();
      contact.set(-side*.61,.034,.428).applyMatrix4(body.matrix).applyMatrix4(pair.matrix);
      dustMatrix.makeRotationX(-.84);
      dustMatrix.setPosition(contact.x,.075,contact.z+.126);
      mist.setMatrixAt(side<0?0:1,dustMatrix);
      for(let j=0;j<48;j++){
        const u=(t*3.15+j*.618034)%1;
        const size=(.012+.021*(.5+.5*Math.sin(j*31)))*(1-u*.46);
        dustMatrix.makeScale(size,size*.87,size);
        dustMatrix.setPosition(contact.x+Math.sin(j*45)*(.1+.26*u)+side*u*.14,
          .04+u*(1-u)*(.32+.72*(.5+.5*Math.sin(j*11))),
          contact.z+Math.cos(j*23)*.135+u*.42);
        grains.setMatrixAt(grains.count++,dustMatrix);
      }
    }
    const feet=new T.Matrix4();
    let age=0,last=null;
    function update(phase,active,sweeping,t,dt,stones=[]){
      const sliding=phase.startsWith('sliding');
      const current=sliding?active?.team:phase==='ai-think'?'ai':phase==='player-aim'?'player':null;
      if(last!==active){age=0;last=active;}
      if(sliding)age+=dt;
      stamp.count=0;
      grains.count=0;
      for(const [team,{skip,thrower,pair,dir}] of Object.entries(squads)){
        const own=team===current;
        skip.visible=!!current;
        skip.rotation.y=-dir*1.25+(own?.23*Math.sin(t*3.6):0);
        skip.rotation.z=own?.054*Math.cos(t*4):0;
        thrower.visible=own&&(!sliding||age<1.21);
        const push=sliding?Math.min(1,age/.65):0;
        const rise=sliding?T.MathUtils.smoothstep(age,.65,1.4):0;
        thrower.rotation.y=PI+.66;
        thrower.position.set(.56,0,S.deliveryZ+.42+2*(1-push)**2-rise*.9);
        thrower.rotation.x=.06*(1-push)-rise*.52;
        thrower.scale.y=.96+.26*rise;
        pair.visible=!!(own&&sliding&&age>.65&&active.state==='active'&&active.z>-.6);
        if(pair.visible){
          // Pull the runners to the boards before the first stationary rock.
          const front=stones.reduce((z,s)=>s!==active && s.state==='active'?Math.max(z,s.z):z,0);
          const clear=1-T.MathUtils.smoothstep(active.z-front,2.4,5.4);
          pair.position.set(active.x*(1-clear),0,active.z);
          pair.rotation.y=PI+Math.atan2(-active.vx,-active.vz)*(1-clear);
          pair.children.forEach((body,i)=>{
            const s=i===0?-1:1;
            body.position.z=.94+s*.14*Math.sin(13*t);
            body.position.y=.035*Math.abs(Math.sin(12*t));
            body.position.x=s*T.MathUtils.lerp(sweeping?1.01:1.19,4.36,clear);
            body.rotation.x=sweeping?0:-.28;
            body.rotation.z=s*.074*Math.cos(t*25);
            body.rotation.y=s*(sweeping?.36:.04)*Math.sin(t*25);
            if(sweeping&&clear<.15)dust(body,pair,s,t);
          });
        }
        for(const skater of [skip,thrower,...pair.children]){
          if(!skater.visible||(skater.parent===pair&&!pair.visible))continue;
          const p=skater.position;
          feet.makeTranslation(p.x,.017,p.z);
          if(skater.parent===pair){
            pair.updateMatrix();
            feet.premultiply(pair.matrix);
          }
          stamp.setMatrixAt(stamp.count++,feet);
        }
      }
      stamp.instanceMatrix.needsUpdate=true;
      grains.visible=grains.count>0;
      mist.visible=grains.visible;
      if(grains.visible){
        grains.instanceMatrix.needsUpdate=true;
        mist.instanceMatrix.needsUpdate=true;
      }
    }
    root.userData.update=update;
    return root;
  };
  shop.placeStone=function(mesh,s,mound){
    mesh.visible=s.state!=='out';
    const falling=s.state==='sinking'||s.state==='sunk';
    mesh.userData.contact.visible=!falling;
    mesh.rotation.set(0,s.angle||0,0);
    mesh.position.set(s.x,s.y||0,s.z);
    if(!falling)return;
    const p=s.sinkAnimProgress, k=T.MathUtils.smoothstep(p,.77,1);
    const x=s.sinkLandX,z=s.sinkLandZ;
    const y=mound.position.y+mound.scale.y*mound.userData.surface(x,z);
    mesh.position.set(x*k,y*p*p,z*k);
    mesh.rotation.z=PI*2*p-.23*k*Math.sign(x);
    mesh.rotation.x=.35*k;
  };
})(THREE,window.SnowHourglassAssets,window.SNOW_CONFIG);
