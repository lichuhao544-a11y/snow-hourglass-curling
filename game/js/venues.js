/* Miniatures around the rink. Positions use the sheet and globe coordinates.
   Themes share carpentry, cloth, lanterns and frost. Moving parts have their
   own pivots; no scenery enters the stone simulation. */
(function(T,shop,cfg){
  'use strict';
  const {SHEET:S,HOURGLASS:H}=cfg;
  const {parts,move,repeat,color,paint,seeded}=shop;
  const P=Math.PI,R=H.villageRadius,W=S.halfWidth,L=S.halfLength;
  const wood=0x855032,oak=0xb67a47,iron=0x253141,gold=0xd5a054,snow=0xe3effd,
    ember=0xffae4b,ivory=0xffefbe,teal=0x22646b,scarlet=0x983637,ink=0x253444;
  const v=(...xyz)=>new T.Vector3(...xyz);
  const foot=(s,z,d=3.96)=>[s*(W+d),.11,L*z];
  // Leave two back corners for the main landmarks. Vary height and orientation.
  const houses={
    fishery:[[-1,-.80,4.54,.69],[1,.39,6.24,.78],[-1,.42,6.58,.72]],
    market:[[-1,-.89,4.42,.58],[-1,.54,5.8,.76],[1,.57,5.29,.74],[-1,.12,8.38,.68],[1,.07,8.38,.67]],
    lighthouse:[[-1,-.79,4.42,.78],[1,.4,6.54,.74]],
    station:[[-1,.37,6.88,.65],[1,.46,6.22,.67],[-1,-.79,6.21,.6]],
    aurora:[[-1,.53,5.34,.64],[1,.59,5.19,.64]],
    clocktower:[[-1,-.72,4.68,.78],[-1,-.26,6.87,.78],[-1,.24,6.49,.74],[1,.09,7.25,.89],[1,.55,5.88,.69]],
    palace:[[-1,.54,6.13,.64],[1,.57,5.97,.61],[-1,.08,8.72,.55]]
  };
  shop.layout=(lv,trees,lamps)=>{
    const props=lv.props,r=seeded(900+lv.index);
    const sites=houses[props.theme].map(([side,z,d,k])=>
      move(...foot(side,z,d),-side*(z<-.5?.58:1.34),k));
    // Alternate sides even when there are fewer lamps or fir trees.
    const rows=[[-.947,1.35],[-.35,1.79],[.393,1.8],[.86,1.17],[.685,2.77]];
    for(let i=0;i<props.lanternCount;i++){
      const [z,d]=rows[i>>1],s=i%2?1:-1;
      lamps.push({x:s*(W+d),y:.132,z:z*L,yaw:s===1?P-.22:.24,height:3.02+.44*r()});
    }
    const ring=[[.36,-.82],[.59,-.71],[.82,-.4],[.87,-.22],[.84,.32],[.48,.76],
      [.68,.58],[.32,.85],[.57,.68],[.74,-.49],[.9,.14],[.53,-.75],[.78,.43],[.23,.88],[.72,-.36]];
    for(let i=0;i<props.firCount;i++){
      const [x,z]=ring[i>>1],side=i%2?1:-1;
      const size=(.46+r()*.34)*(props.hasTrain&&z<-.5?.66:1);
      trees.push(move(side*(R*x+r()*.22),.138,R*z+r()*.18,r()*2*P,size,.082*(r()-.5)));
    }
    return sites;
  };
  shop.iceDetail=(c,lv,X,Y,D)=>{
    const rand=seeded(538),{zones,asymmetryX}=lv.physics;
    c.save();
    for(const zone of zones){
      const slick=zone.kind==='slick',r=D(zone.rx);
      c.save();c.translate(X(zone.x),Y(zone.z));c.scale(1,zone.rz/zone.rx);
      c.beginPath();c.arc(0,0,r,0,2*P);c.clip();
      const fill=c.createRadialGradient(0,0,0,0,0,r);
      fill.addColorStop(0,slick?'#26bbdb77':'#ffffffad');
      fill.addColorStop(1,slick?'#70efff24':'#ffffff33');
      c.fillStyle=fill;c.fill();
      c.strokeStyle=slick?'#337d99af':'#fcffff';c.lineWidth=6;c.setLineDash([14,11]);c.stroke();
      c.rotate(-.61);
      for(let i=0;i<(slick?53:1380);i++){
        c.fillStyle=slick?'#f6ffff62':'#ffffffa2';
        c.fillRect((rand()*2-1)*r,(rand()*2-1)*r,slick?rand()*130:1+rand()*6,1+rand()*3);
      }
      c.restore();
    }
    if(asymmetryX){
      for(const s of [-1,1]){
        c.fillStyle=s<0?'#329dc733':'#cb916b42';
        c.fillRect(X(s<0?-W:0),0,D(W),Y(L));
        for(const dir of [-1,1]){
          c.save();c.translate(X(s*W*.68),Y(dir*L*.66));
          c.fillStyle=s<0?'#235582bd':'#883f26bd';
          c.textAlign='center';c.font='bold 39px Georgia';
          c.fillText(s<0?'FAST':'SLOW',0,0);c.restore();
        }
      }
    }
    c.restore();
  };
  // The same tapered rods serve as spars, rigging, wheel spokes and seams.
  function rod(b,a,z,r,c,top=r,n=7){
    const start=v(...a),end=v(...z),axis=end.clone().sub(start);
    const q=new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.clone().normalize());
    b.add(new T.CylinderGeometry(top,r,axis.length(),n).applyQuaternion(q)
      .translate(...start.lerp(end,.5).toArray()),c);
  }
  function ring(b,x,y,z,r,w,c,n=24){
    b.add(new T.TorusGeometry(r,w,5,n).translate(x,y,z),c);
  }
  function oval(b,x,y,z,w,h,d,c){
    b.add(new T.SphereGeometry(1,w<.15?6:9,w<.15?4:6).scale(w,h,d).translate(x,y,z),c);
  }
  function patch(b,points,c){
    const g=new T.PlaneGeometry(1,1);
    points.forEach((p,i)=>g.attributes.position.setXYZ(i,...p));
    g.computeVertexNormals();b.add(g,c);
  }
  function lathe(b,x,z,pairs,c,n=18){
    b.add(new T.LatheGeometry(pairs.map(([a,h])=>new T.Vector2(a,h)),n).translate(x,0,z),c);
  }
  function arch(b,x,y,z,w,h,d,c){
    const s=new T.Shape(),r=w/2;
    s.moveTo(-r,0);s.lineTo(-r,h-r);s.absarc(0,h-r,r,P,0,true);s.lineTo(r,0);
    b.add(new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,curveSegments:6}).translate(x,y,z),c);
  }
  function star(b,x,y,z,r,c){
    const s=new T.Shape();
    for(let i=0;i<10;i++){
      const a=i*P/5,k=r*(i%2?.46:1);
      s[i?'lineTo':'moveTo'](Math.sin(a)*k,Math.cos(a)*k);
    }
    s.closePath();b.add(new T.ExtrudeGeometry(s,{depth:.048,bevelEnabled:false}).translate(x,y,z),c);
  }
  function shopfront(b,l,x,y,z,w,h){
    arch(b,x,y,z,w,h,.10,iron);arch(l,x,y+.06,z+.11,w*.77,h-.16,.023,ember);
    b.beam(x,y+h*.51,z+.15,.057,h-.16,.06,wood);
    b.beam(x,y+h*.55,z+.15,w*.84,.06,.06,wood);
    b.beam(x,y,z+.09,w+.18,.09,.26,snow);
  }
  function construct(root,lv,mats,animations){
    const solid=mats.solid.clone(), light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide});
    solid.side=T.DoubleSide;
    const bodies=parts(),lights=parts(),ice=parts(),halos=[],shadows=[],cold=[];
    const animate=f=>animations.push(f);
    const shape=(name,g,m,parent=root)=>{
      const mesh=new T.Mesh(g,m);mesh.name=lv.id+' • '+name;parent.add(mesh);return mesh;
    };
    const hang=(name,b,m=solid,parent=root)=>shape(name,b.build(),m,parent);
    const circle=(x,y,z,size,blue=false)=>(blue?cold:halos).push(move(x,y,z,0,size));
    const shadow=(x,z,size)=>shadows.push(move(x,.198,z,0,size));
    function model(name,where,yaw,f,scale=1){
      // Transform into one set of static buffers for the entire venue.
      const mat=move(...where,yaw,scale);
      const at=batch=>({add:(g,c,grain)=>batch.add(g.applyMatrix4(mat),c,grain),
        beam(x,y,z,w,h,d,c,rz=0,ry=0,grain=true){
          this.add(new T.BoxGeometry(w,h,d).rotateZ(rz).rotateY(ry).translate(x,y,z),c,grain);
        },
        round(x,y,z,r,h,c,ax=0,az=0,n=10,top=r){
          this.add(new T.CylinderGeometry(top,r,h,n).rotateX(ax).rotateZ(az).translate(x,y,z),c);
        }});
      const lamp=(x,y,z,r,blue=false)=>circle(...v(x,y,z).applyMatrix4(mat).toArray(),r*scale,blue);
      f(at(bodies),at(lights),lamp,at(ice));shadow(where[0],where[2],2.84*scale);
      root.userData.features.push(name);
    }
    function finish(){
      const body=hang('craft',bodies);body.receiveShadow=body.castShadow=true;
      hang('lights',lights,light);
      if(lv.props.hasIceSpires){
        const frosted=new T.MeshPhongMaterial({vertexColors:true,shininess:48,specular:0x98dfff,side:T.DoubleSide});
        hang('crystal',ice,frosted);
      }
      const glow=paint(96,96,c=>{
        const g=c.createRadialGradient(48,48,0,48,48,48);
        g.addColorStop(0,'white');g.addColorStop(.26,'#ffffff7d');g.addColorStop(1,'#ffffff00');
        c.fillStyle=g;c.fillRect(0,0,96,96);
      });
      for(const [list,tint,flat] of [[halos,0xff9637,false],[cold,0x92edff,false],[shadows,0x0b1528,true]]){
        if(!list.length)continue;
        const mat=new T.MeshBasicMaterial({map:glow,color:tint,transparent:true,depthWrite:false,opacity:flat?.89:.62,
          blending:flat?T.NormalBlending:T.AdditiveBlending,toneMapped:false});
        const plane=new T.PlaneGeometry(2,2);if(flat)plane.rotateX(-P/2);
        repeat(root,flat?'Contact':'Bloom',plane,mat,list);
      }
    }
    root.userData.features=[];
    return {root,lv,solid,light,model,shape,hang,circle,shadow,animate,finish};
  }

  function tent(f,side,z,d,hue,k){
    f.model('Canvas tent',foot(side,z,d),-side*.56,(b,l,lamp)=>{
      for(let i=0;i<12;i++){
        const a=(i-1)*P/6;
        const point=(u,y,r)=>[Math.sin(u)*r,y,Math.cos(u)*r];
        const quad=(lo,hi,r1,r2,c,mesh=b)=>patch(mesh,[point(a,lo,r1),point(a+P/6,lo,r1),point(a,hi,r2),point(a+P/6,hi,r2)],c);
        quad(.04,1.16,1.96,1.63,i<2?0xffb950:hue,i<2?l:b);
        quad(1.16,2.83,1.63,.18,i%2?hue:0xcc935c);
        quad(.04,.26,1.99,1.95,ink);
        quad(1.08,1.18,1.69,1.65,ivory);
        quad(2.41+.08*Math.sin(i*2),2.84,.61,.185,snow);
        rod(b,point(a,1.16,1.64),point(a,2.93,.12),.03,wood);
        if(i%2)rod(b,point(a,1.18,1.64),point(a,.06,2.41),.018,oak);
      }
      for(const side of [-1,1])rod(b,[side*.99,0,1.74],[side*.8,1.19,1.41],.059,wood);
      b.round(0,2.91,0,.17,.25,iron);lamp(0,.8,1.96,1.37);
    },k);
  }

  function boat(f,side,z,d,k){
    f.model('Clinker hull',foot(side,z,d),-side*.37,(b,l,lamp)=>{
      for(const s of [-1,1]){
        const pt=(x,t)=>[x,.12+t*.91+.4*(x/2.83)**4,s*(.28+t*.55)*(1-.97*(x/2.83)**2)];
        for(let j=0;j<6;j++)for(let i=-7;i<7;i++){
          const a=i*2.83/7,h=j/6;
          patch(b,[pt(a,h),pt(a+.405,h),pt(a,h+.17),pt(a+.405,h+.17)],[iron,scarlet,scarlet,ivory,teal,teal][j]);
          if(j===5)rod(b,pt(a,1),pt(a+.405,1),.064,snow);
        }
      }
      for(const x of [-1.46,0,1.46])b.beam(x,.89,0,.36,.08,1.32,oak);
      b.round(-.8,2.19,0,.061,4.31,wood);
      for(const x of [-2.74,2.74])rod(b,[x,1.41,0],[-.8,4.21,0],.018,iron);
      patch(b,[[-.73,4.19,0],[.28,3.91,0],[-.73,3.63,0],[.28,3.91,0]],scarlet);
      ring(b,.88,1,.826,.317,.089,0xda5d33);
      for(const s of [-1,1])b.beam(.88+s*.315,1,.83,.19,.14,.2,ivory);
      for(let j=0;j<4;j++)ring(b,-1.67,.96+j*.04,.56,.22,.029,oak);
      l.round(-.81,2.52,.12,.127,.28,ember);lamp(-.81,2.56,.15,.88);
      for(let j=0;j<2;j++){
        const x=2.04+j*.77;
        b.round(x,.46,.88,.38,.85,wood);
        for(const y of [.18,.67])b.round(x,y,.88,.39,.075,iron);
        b.round(x,.92,.88,.398,.109,snow);
      }
    },k);
  }
  function fishery(f){
    boat(f,1,-.682,4.39,1.05);boat(f,-1,.032,4.68,.84);
    tent(f,1,-.116,4.63,scarlet,1.07);tent(f,-1,-.367,4.05,teal,.72);
    f.model('Timber landing',foot(-1,-.362,5.86),.41,b=>{
      for(let i=0;i<16;i++)b.beam(0,.093,(i-8)*.32,1.93,.12,.303,i%2?oak:wood);
      for(const x of [-.97,.97])for(const z of [-2.28,-.26,2.08]){
        b.round(x,.48,z,.125,1.17,wood);b.round(x,1.08,z,.135,.13,snow);
      }
    });
  }
  function market(f){
    for(const side of [-1,1])for(const z of [-.41,.07]){
      const hue=side*z>0?0xa53333:0x1b604d;
      f.model('Market stall',foot(side,z,5.06),-side*.91,(b,l,lamp)=>{
        for(let i=0;i<12;i++)b.beam(i*.28-1.54,.65,0,.267,1.23,1.88,i%2?oak:wood);
        b.beam(0,1.26,.72,3.75,.144,.9,wood);
        l.beam(0,1.825,-.66,3.15,1.09,.11,0xffab46);
        for(const x of [-1.59,0,1.59])b.beam(x,1.72,.94,.115,2.31,.115,wood);
        for(let i=0;i<15;i++){
          const x=(i-7)*.26,c=i%2?hue:ivory;
          b.beam(x,2.73,0,.259,.094,2.82,c,0,0,false);
          b.beam(x,2.55,1.39,.259,.39,.095,c,0,0,false);
          oval(b,x,2.35,1.39,.13,.116,.058,c);
          if(i%2)oval(l,x,2.176,1.391,.06,.06,.05,ivory);
          b.beam(x,2.84,0,.264,.154+.052*Math.cos(i),2.83,snow);
          b.beam(x*.732,1.49,.875,.145,.27+.103*Math.sin(i*2),.21,[teal,scarlet,gold][i%3]);
        }
        star(l,0,2.95,1.44,.49,ember);lamp(0,2.9,1.49,1.04);
      },.98);
    }
    const [x,y,z]=foot(1,-.753,3.48);
    const radius=2.04,cy=y+radius+.64;
    f.model('Ferris wheel',[x,y,z],0,b=>{
      for(const s of [-1,1])for(const t of [-1,1]){
        rod(b,[s*1.73,0,t*.45],[0,cy,t*.45],.112,teal);
        b.beam(s*1.73,.194,t*.45,.64,.319,.74,wood);
      }
    });
    const wheel=parts(), bulbs=parts(),cabin=parts(),n=12;
    for(const d of [-.198,.198])for(const r of [radius,radius*.82])ring(wheel,0,0,d,r,.054,gold,42);
    wheel.round(0,0,.32,.49,.36,scarlet,P/2,0,24); star(bulbs,0,0,.54,.402,ivory);
    for(let i=0;i<n;i++){
      const a=i*2*P/n,px=radius*Math.cos(a),py=radius*Math.sin(a);
      rod(wheel,[0,0,0],[px,py,0],.043,scarlet);
      rod(wheel,[px,py,0],[py*.16,-px*.16,0],.022,teal);
      for(let j=0;j<4;j++){
        const u=a+j*P/24;
        oval(bulbs,radius*Math.cos(u),radius*Math.sin(u),.265,.068,.068,.068,j%2?ivory:ember);
      }
    }
    cabin.beam(0,-.367,0,.65,.345,.52,scarlet);
    cabin.beam(0,-.199,0,.69,.09,.55,gold);
    cabin.beam(0,.087,0,.75,.112,.61,snow);
    for(const s of [-1,1])cabin.round(s*.26,-.08,0,.031,.39,iron);
    const rotor=new T.Group();rotor.position.set(x,cy,z);f.root.add(rotor);
    f.hang('Rim',wheel,f.solid,rotor);f.hang('Running lights',bulbs,f.light,rotor);
    const cars=repeat(f.root,'Gondolas',cabin.build(),f.solid,Array.from({length:n},()=>move(0,0,0)));
    f.animate(t=>{
      rotor.rotation.z=t*.26;
      for(let i=0;i<n;i++){
        const a=i*2*P/n+rotor.rotation.z;
        cars.setMatrixAt(i,move(x+radius*Math.cos(a),cy+radius*Math.sin(a),z+.34,0,1,.034*Math.sin(i+t*3)));
      }
      cars.instanceMatrix.needsUpdate=true;
    });
    f.model('Festoon lights',[0,0,-L-.61],0,(b,l,lamp)=>{
      for(const s of [-1,1])b.round(s*5.76,2.64,0,.072,5.28,wood);
      const pt=i=>[(i-14)*.41,3.32+.971*((i-14)/14)**2,0];
      for(let i=0;i<28;i++){
        rod(b,pt(i),pt(i+1),.019,iron);
        const [x,y]=pt(i);
        oval(l,x,y-.099,0,.079,.115,.079,[ember,0xe85449,ivory,0x75dfaf][i%4]);
        lamp(x,y-.09,.06,.336);
      }
    });
  }
  function lighthouse(f){
    const [x,y,z]=foot(-1,-.373,3.57);
    f.model('Harbour light',[x,y,z],.26,(b,l,lamp)=>{
      for(let i=0;i<4;i++)b.round(0,.655+i*1.051,0,1.176-i*.117,1.055,i%2?scarlet:ivory,0,0,28,1.059-i*.117);
      lathe(b,0,0,[[1.4,0],[1.34,.32],[1.19,.48],[1.18,.5]],iron);
      lathe(b,0,0,[[.67,4.19],[1.13,4.48],[1.13,4.63],[.49,4.64]],iron);
      b.round(0,4.66,0,1.12,.082,snow,0,0,24);
      for(let i=0;i<16;i++){
        const a=i*P/8,u=Math.sin(a),w=Math.cos(a);
        b.round(1.087*u,4.935,w*1.087,.026,.54,iron);
        if(i%2===0)b.round(u*.703,5.26,w*.703,.052,1.32,iron);
      }
      for(const h of [4.91,5.18])b.add(new T.TorusGeometry(1.087,.026,4,24).rotateX(P/2).translate(0,h,0),iron);
      l.round(0,5.254,0,.689,1.113,ivory,0,0,18);
      b.round(0,6.023,0,1.032,.615,scarlet,0,0,22,.231);
      b.round(0,6.166,0,.79,.48,snow,0,0,22,.209);
      b.round(0,6.576,0,.05,.49,gold);lamp(0,5.39,.756,2.057);
      for(let i=0;i<3;i++)shopfront(b,l,0,.524+i*1.198,1.12-i*.125,.39,.641);
      for(let j=0;j<13;j++){
        const a=j*P/6.5;
        oval(b,1.68*Math.cos(a),.251,1.58*Math.sin(a),.69,.41+.19*Math.sin(a*3),.59,0x556375);
        oval(b,1.68*Math.cos(a),.524,1.58*Math.sin(a),.58,.185,.47,snow);
      }
    },.775);
    boat(f,1,-.682,4.76,.924);
    const cone=new T.CylinderGeometry(.315,2.14,14,28,1,true).translate(0,-7,0).rotateZ(P/2);
    const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:'varying float a;void main(){a=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying float a;void main(){gl_FragColor=vec4(1.,.81,.5,.126*a*a);}'});
    const beam=f.shape('Light through coastal fog',cone,mat);
    beam.position.set(x,y+5.27*.775,z);beam.rotation.order='YXZ';beam.rotation.z=-.391;
    f.animate(t=>beam.rotation.y=-.16+.81*Math.sin(t*.785));
  }

  function station(f){
    const z=-L-1.26,span=Math.sqrt(R*R-(z-.49)**2)-.3;
    f.model('Alpine railway',[0,.138,z],0,(b,l,lamp)=>{
      for(const s of [-1,1]){
        b.beam(0,.165,s*.32,span*2,.117,.097,iron);
        const x=s*(span-1.525);
        // A pair of snowbound cuttings hides the ends of the line.
        for(let j=0;j<4;j++){
          const px=x+s*(j*.69-1);
          arch(b,px,.023,.76,1.634,2.75+Math.sin(j*1.1)*.6,.43,0x4c5566);
          oval(b,px,2.48+Math.sin(j*1.1)*.61,1,.822,.428,.563,snow);
        }
        b.beam(s*(W+1.05),.217,1.67,1.32,.24,1.62,wood);
      }
      for(let i=-21;i<=21;i++)b.beam(i*span/21,.069,0,.19,.128,.968,wood);
      for(const s of [-1,1]){
        const sx=s*(W+2.68);
        b.round(sx,1.728,2.773,.084,3.362,iron);
        b.round(sx,.53,2.773,.214,1.152,iron);
        b.beam(sx,3.23,2.773,.76,1.623,.433,ink);
        b.beam(sx,4.088,2.773,.94,.147,.59,snow);
        for(const j of [-1,1]){
          const y=3.23+j*.36;
          ring(b,sx,y,3.045,.241,.043,gold);
          l.round(sx,y,3.057,.211,.068,s===j?(s===1?0xff5136:0x75ffbc):0x2c3943,P/2,0,16);
          if(s===j)lamp(sx,y,3.118,.671);
        }
      }
    });
    for(const side of [-1,1])f.model('Platform',foot(side,-.357,4.947),-side*1.31,(b,l,lamp)=>{
      for(let i=0;i<20;i++)b.beam((i-9.5)*.291,.226,0,.278,.341,2.719,i%2?wood:oak);
      for(let i=-1;i<=1;i++){
        const x=i*2.45;
        b.round(x,1.82,-.16,.105,3.24,teal);
        for(const s of [-1,1])rod(b,[x,2.194,-.16],[x+s*.908,3.188,-.16],.057,gold);
      }
      for(const s of [-1,1]){
        b.beam(0,3.374,s*.79,6.061,.24,1.762,teal);
        b.beam(0,3.551,s*.79,6.104,.153,1.79,snow);
        l.beam(s*1.247,3.12,1.214,1.57,.074,.132,ivory);lamp(s*1.247,3.11,1.21,.821);
        for(let j=0;j<3;j++)b.beam(s*(1.02+j*.53),.678,1.038,.49,.57,.43,[scarlet,teal,wood][j]);
      }
      b.beam(0,2.71,1.55,2.683,.641,.147,iron);
      for(const x of [-1,1])star(l,.967*x,2.71,1.643,.193,ember);
      ring(b,0,2.71,1.636,.393,.071,gold);
      l.round(0,2.71,1.638,.39,.041,ivory,P/2,0,22);
      b.beam(.074,2.735,1.686,.28,.045,.035,ink,.52);
      b.beam(0,2.84,1.688,.04,.235,.033,ink);
    });
    const cars=[],end=span-1.48;
    for(let i=0;i<4;i++){
      const carriage=new T.Group(),b=parts(),l=parts();
      f.root.add(carriage);cars.push(carriage);
      b.beam(0,.517,0,2.39,.25,1.03,iron);
      for(const x of [-.77,.77]){
        b.round(x,.347,0,.343,1.029,iron,P/2,0,14);
        ring(b,x,.347,.542,.263,.053,scarlet,12);b.round(x,.347,.581,.084,.068,gold,P/2);
      }
      if(!i){
        b.round(.365,1.048,0,.485,1.636,teal,0,P/2,18);
        b.round(1.169,1.048,0,.444,.15,iron,0,P/2,18);
        b.round(.81,1.803,0,.157,.851,iron,0,0,12,.294);
        b.round(.81,2.221,0,.338,.106,gold);
        b.beam(-.739,1.236,0,.878,1.416,.992,scarlet);
        l.beam(-.736,1.523,.517,.567,.506,.052,ember);
        b.beam(-.761,1.965,0,1.079,.14,1.221,ink);
        l.round(1.169,1.61,0,.147,.246,ivory,0,P/2);
        for(const x of [.161,.727])b.round(x,1.048,0,.491,.069,gold,0,P/2,18);
      }else{
        b.beam(0,1.175,0,2.274,1.073,1.048,i%2?scarlet:teal);
        for(let j=-2;j<=2;j++)l.beam(j*.418,1.302,.531,.316,.467,.04,ember);
        b.beam(0,.923,.536,2.271,.059,.063,gold);
        b.beam(0,1.753,0,2.397,.156,1.21,iron);
        b.beam(0,1.87,0,2.338,.136,1.154,snow);
      }
      f.hang('Train',b,f.solid,carriage);f.hang('Carriage windows',l,f.light,carriage);
    }
    const steam=repeat(f.root,'Steam',new T.SphereGeometry(.24,7,4),
      new T.MeshBasicMaterial({color:0xd8e7ee,transparent:true,opacity:.43,depthWrite:false}),
      Array.from({length:10},()=>move(0,0,0)));
    f.animate(t=>{
      const x=(t*2.77+end+1)%(end*2+12)-end-1;
      cars.forEach((car,i)=>{
        car.position.set(x-2.519*i,.344,z);
        car.visible=Math.abs(car.position.x)<end;
      });
      steam.visible=cars[0].visible;
      for(let i=0;i<10;i++){
        const u=(i*.1+t*.72)%1;
        steam.setMatrixAt(i,move(x+.81-u*2.9,2.68+u*1.34,z,0,.51+u*.74));
      }
      steam.instanceMatrix.needsUpdate=true;
    });
  }
  function camp(f){
    for(const s of [-1,1]){
      tent(f,s,-.644,4.49,s===1?0xc06a32:teal,1.275);
      tent(f,s,.028,6.52,0xbc8250,.84);
    }
    const [x,y,z]=foot(-1,-.129,4.02);
    f.model('Hearth',[x,y,z],0,(b,l,lamp)=>{
      for(let i=0;i<12;i++){
        const a=i*P/6;
        oval(b,Math.cos(a),.204,Math.sin(a),.318,.256,.359,0x575662);
        if(i%2)rod(b,[.83*Math.cos(a),.265,.83*Math.sin(a)],[.26*Math.cos(a),1.236,.26*Math.sin(a)],.125,wood);
      }
      l.round(0,.27,0,.796,.25,0xff6832);
      lamp(0,.95,.28,2.697);
    });
    const flame=parts();
    for(let i=0;i<11;i++){
      const a=2*P*i/11;
      flame.round(.373*Math.cos(a),.887,.398*Math.sin(a),.232,1.09+.41*Math.cos(a*4),
        i%2?ember:0xff6b26,0,.22*Math.sin(a),8,.013);
    }
    const fire=f.hang('Campfire',flame,f.light);
    fire.position.set(x,y,z);
    const curtain=new T.PlaneGeometry(1,1,80,12),pos=curtain.attributes.position;
    for(let i=0;i<pos.count;i++){
      const angle=pos.getX(i)*P;
      pos.setXYZ(i,Math.sin(angle)*R*.938,2.98+pos.getY(i)*6.38,-Math.cos(angle)*R*.938);
    }
    const shader=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
      blending:T.AdditiveBlending,uniforms:{time:{value:0}},
      vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float time;
        void main(){
          float u=p.x*19.+time*.44;
          float base=.36+.097*sin(u+sin(.93*u+time*.54))+.065*cos(2.7*u);
          float rays=sin(88.*u-5.*p.y)*.073+.12*sin(u*16.+time)+.8;
          float band=exp(-abs(p.y-base)*6.)*rays;
          vec3 c=mix(vec3(.045,.97,.59),vec3(.43,.21,.87),smoothstep(base,base+.32,p.y));
          gl_FragColor=vec4(c,band*smoothstep(base-.075,base,p.y)*.91);
        }`});
    f.shape('Northern lights',curtain,shader);
    f.animate(t=>{
      shader.uniforms.time.value=t;
      fire.scale.y=1+.149*Math.cos(t*9)+.057*Math.cos(t*19);
      fire.rotation.y=.72*t;
    });
  }

  function clocktower(f){
    const [x,y,z]=foot(1,-.618,3.82),scale=.763,height=3.84;
    f.model('Belfry',[x,y,z],0,(b,l,lamp)=>{
      const r=seeded(841);
      b.beam(0,2.532,0,2.696,5.065,2.44,ink);
      for(let j=0;j<13;j++)for(let i=0;i<5;i++){
        const stone=[0x967360,0xa3856c,0x987963,0xbc9070][Math.floor(r()*4)];
        b.beam((i-2)*.529,j*.365+.199,1.221,.517,.354,.101,stone);
        b.beam(-1.353,j*.365+.199,(i-2)*.488,.136,.354,.474,stone);
      }
      for(const s of [-1,1]){
        b.beam(s*1.31,2.52,1.27,.25,5.03,.268,0x735553);
        shopfront(b,l,s*.794,1.035,1.28,.478,1.18);
      }
      arch(b,0,.03,1.29,.94,2.21,.133,oak);arch(b,0,.04,1.44,.751,2.01,.067,teal);
      for(const h of [.16,2.579,5.032]){
        b.beam(0,h,0,3.14,.228,2.912,0x503537);
        b.beam(0,h+.126,0,3.19,.087,2.954,snow);
      }
      b.round(0,height,1.34,1.179,.261,ink,P/2,0,44);
      l.round(0,height,1.49,1.013,.078,ivory,P/2,0,48);
      ring(b,0,height,1.568,1.034,.074,gold,48);
      for(let i=0;i<60;i++){
        const a=i*P/30;
        b.beam(.858*Math.sin(a),height+.858*Math.cos(a),1.548,i%5?.025:.061,i%5?.071:.223,.031,ink,-a);
      }
      b.round(0,height,1.69,.115,.148,gold,P/2,0,12);
      b.add(new T.CylinderGeometry(.80,2.29,1.158,4).rotateY(P/4).translate(0,5.71,0),teal);
      b.add(new T.CylinderGeometry(.771,2.279,1.127,4).rotateY(P/4).translate(0,5.84,0),snow);
      l.round(0,6.726,0,.536,.771,ember);
      for(const s of [-1,1])b.round(.496*s,6.72,.269,.063,.84,iron);
      b.round(0,7.689,0,.847,1.394,teal,0,0,8,.059);
      oval(b,0,8.45,0,.153,.153,.153,gold);lamp(0,6.72,.64,1.04);
    },scale);
    const hands=parts();
    hands.beam(0,.332,0,.076,.92,.056,ink);
    const minute=f.hang('Minute',hands);minute.position.set(x,height*scale+y,z+scale*1.616);
    const arm=parts();arm.beam(0,.214,0,.089,.652,.06,ink);
    const hour=f.hang('Hour',arm);hour.position.set(x,height*scale+y,z+scale*1.674);
    const gong=new T.MeshBasicMaterial({color:0xffb644,transparent:true,depthWrite:false});
    const halo=f.shape('Chime',new T.TorusGeometry(1.157,.046,6,44),gong);
    halo.position.set(x,height*scale+y,z+scale*1.583);
    for(const piece of [halo,minute,hour])piece.scale.setScalar(scale);
    const {chimePeriod,chimeDuration}=f.lv.physics;
    f.animate((t,w)=>{
      const time=w?.clockTime||0,u=time%chimePeriod;
      minute.rotation.z=-2*P*time/chimePeriod;
      hour.rotation.z=.98+minute.rotation.z/12;
      halo.visible=u<chimeDuration;
      gong.opacity=.54+.44*Math.sin(12*u);
    });
    const stones=[];
    for(const side of [-1,1])for(let i=-17;i<17;i++)for(let j=0;j<3;j++)
      stones.push(move(side*(W+.866+.419*j),.124,(i+.5*(j%2))*.568,0,.94));
    repeat(f.root,'Cobbles',new T.CylinderGeometry(.299,.303,.095,6).scale(.807,1,1),
      new T.MeshPhongMaterial({color:0x485368}),stones);
  }
  function palace(f){
    for(const side of [-1,1]){
      f.model('Ice chapel',foot(side,-.558,4.365),-side*.535,(b,l,lamp,crystal)=>{
        const frost=0x85c6ed,deep=0x285073,pearl=0xd2f4ff;
        for(const s of [-1,0,1]){
          const x=s*1.602,h=s?2.71:4.032,r=s?.811:1.125;
          crystal.round(x,h*.5,0,r,h,frost,0,0,8,r*.912);
          for(let j=0;j<5;j++)crystal.round(x,h*j/5+.085,0,r*(1.065-j*.021),.113,pearl,0,0,8);
          for(let j=0;j<8;j++){
            const a=j*P/4;
            rod(crystal,[x+r*Math.sin(a),.09,r*Math.cos(a)],[x+r*.927*Math.sin(a),h,r*.927*Math.cos(a)],.083,pearl);
          }
          crystal.round(x,h+.149,0,r*1.136,.27,pearl,0,0,8);
          crystal.round(x,h+1.228,0,r*1.138,2.14,deep,0,0,8,.046);
          for(let j=0;j<8;j++){
            const a=j*P/4;
            rod(crystal,[x+r*1.134*Math.sin(a),h+.244,r*1.134*Math.cos(a)],[x,h+2.396,0],.084,pearl,.016);
          }
          star(l,x,h+2.419,0,.307,0xcaffff);lamp(x,h+2.419,.054,.98,true);
          arch(crystal,x,.21,r,.82*r,h-.27,.093,deep);
          arch(l,x,.34,r+.097,.58*r,h-.562,.045,0x9deaff);
          crystal.beam(x,h*.46,r+.175,.078,h-.742,.074,pearl);
          for(let i=0;i<2;i++)crystal.beam(x,h*(.33+i*.28),r+.175,r*.6,.081,.077,pearl);
        }
        for(let j=0;j<4;j++)crystal.beam(0,.06+j*.109,2.138-j*.289,3.36-j*.319,.135,.46,pearl);
        lamp(0,1.893,1.519,2.284,true);
      },.837);
      for(const z of [-.116,.273])f.model('Faceted glacier',foot(side,z,3.93),0,(b,l,lamp,c)=>{
        for(let i=-2;i<=2;i++){
          const h=2.71-.753*Math.abs(i);
          c.round(i*.512,h*.5,0,.413,h,0x6cb8dc,0,-.168*i,6,.042);
          rod(l,[i*.567,0,.32],[i*.665,h,.038],.044,0xbbeeff,.012);
        }
        lamp(0,.421,.357,1.875,true);
      });
    }
    f.model('Crown',[0,3.374,-H.villageRadius*.864],0,(b,l,lamp,c)=>{
      for(let j=-8;j<=8;j++){
        const h=.35+1.196*(1-Math.abs(j/8))*(j%2?.47:1);
        c.round(j*.49,h*.5-.292,0,.329,h,0xa5dbfe,0,-j*.04,6,.016);
      }
      star(l,0,1.45,.07,.469,ivory);lamp(0,1.45,.08,1.145,true);
    });
  }
  // Frosted panorama on the back half of the bulb. One draw for the
  // distant treeline, defocused village lights and haze, clear at the rim.
  function winterHorizon(f){
    const map=paint(1536,320,(c,random,w,h)=>{
      const sky=c.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,'#14233700');sky.addColorStop(.38,'#15263fd4');
      sky.addColorStop(.82,f.lv.props.hasAurora?'#376377':'#55718b');
      sky.addColorStop(1,'#8fa5bb');c.fillStyle=sky;c.fillRect(0,0,w,h);
      for(let layer=0;layer<3;layer++){
        c.fillStyle=['#405774','#283c54','#182c40'][layer];
        const r=seeded(42+layer*172+f.lv.index);
        c.beginPath();
        for(let i=0;i<235;i++){
          const x=r()*w,y=245+layer*30+Math.sin(x*.015+layer)*22+Math.cos(x*.029)*11;
          const size=(39+layer*21)*(r()+.74);
          c.moveTo(x,y-size);
          for(const s of [1,-1]){
            c.moveTo(x,y-size);
            for(let j=1;j<=11;j++){
              c.lineTo(x+s*(j*.019+r()*.04)*size,y-size+j*.092*size);
              c.lineTo(x+s*j*.012*size,y-size+j*.087*size);
            }
            c.lineTo(x+s*.23*size,h);c.lineTo(x,h);c.closePath();
          }
        }
        c.fill();
      }
      for(let i=0;i<125;i++){
        const x=random()*w,y=147+random()*163,r=1+random()**3*10;
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'#ffe4bcae');g.addColorStop(.42,'#ffb05c83');g.addColorStop(1,'#ff9c3500');
        c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
      }
      c.filter='blur(2px)';c.drawImage(c.canvas,0,0);
    });
    const arc=new T.CylinderGeometry(R*1.022,R,.62*R,64,1,true,P/2,P);
    const m=f.shape('Horizon',arc,new T.MeshBasicMaterial({map,transparent:true,
      side:T.BackSide,depthWrite:false,toneMapped:false}));
    m.position.y=.307*R;m.renderOrder=-2;
    f.root.userData.horizon=m;
  }
  const makers={fishery,market,lighthouse,station,aurora:camp,clocktower,palace};
  shop.landmarks=(root,lv,materials,animations)=>{
    const f=construct(root,lv,materials,animations);
    makers[lv.props.theme](f);f.finish();winterHorizon(f);
    const tint=color(lv.palette.snowTint);
    const frost=root.getObjectByName('Lake • melting frost');
    const ice=root.getObjectByName('Lake • house');
    ice.material.shininess=lv.props.hasIceSpires?111:54;
    if(lv.props.hasIceSpires)ice.material.specular.setHex(0xb2ebff);
    return {tint,snow(t){frost.material.color.copy(tint).multiplyScalar(.57+.27*t);}};
  };
})(THREE,window.SnowHourglassAssets.workshops,window.SNOW_CONFIG);
