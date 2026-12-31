/* Pine Lodge | layered cedar joinery, snow-laden fir sprays, frozen lake and villagers.
   The ice dimensions belong to SnowCurling.CONFIG. No art meshes participate in physics. */
(function (T, art, config) {
  'use strict';
  const { SHEET:S, HOURGLASS:H }=config;
  const PI=Math.PI, TAU=2*PI;
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  const color=hex=>new T.Color(hex).convertSRGBToLinear();
  const move=(x,y,z,angle=0,size=1,tilt=0)=>new T.Matrix4().compose(
    v(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(0,angle,tilt,'YXZ')),v(size,size,size));
  function seeded(seed) {
    return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  }
  function paint(w,h,fn) {
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    fn(canvas.getContext('2d'),seeded(476),w,h);
    const tex=new T.CanvasTexture(canvas);
    tex.encoding=T.sRGBEncoding;
    tex.anisotropy=4;
    return tex;
  }

  function cedarAtlas() {
    return paint(1024,512,(ctx,rand,w,h)=>{
      ctx.fillStyle='#e4d4bf';ctx.fillRect(0,0,w/2,h);
      for(let i=0;i<1900;i++){
        const y=rand()*h, x=rand()*650-140;
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.bezierCurveTo(x+40,y+rand()*11,x+150,y-rand()*11,x+rand()*520,y+rand()*6);
        ctx.lineWidth=rand()*2+.2;
        ctx.strokeStyle=rand()>.34?'rgba(43,26,19,.19)':'rgba(255,244,227,.51)';
        ctx.stroke();
      }
      ctx.fillStyle='#e8eef7';ctx.fillRect(512,0,512,512);
      for(let i=0;i<78000;i++){
        ctx.fillStyle=rand()<.48?'rgba(252,255,255,.62)':'rgba(79,92,115,.12)';
        ctx.fillRect(512+rand()*512,rand()*512,rand()*3,rand()*3);
      }
    });
  }

  // Single interleaved draw batch per craft and material, reused across placements.
  function parts() {
    const positions=[],normals=[],tones=[],coords=[];
    function add(shape,tone,grain=false){
      const c=color(tone), {position:p,normal:n,uv}=shape.attributes;
      for(let i=0;i<(shape.index?.count||p.count);i++){
        const j=shape.index?shape.index.getX(i):i;
        positions.push(p.getX(j),p.getY(j),p.getZ(j));
        normals.push(n.getX(j),n.getY(j),n.getZ(j));
        tones.push(c.r,c.g,c.b);
        coords.push((grain?.02:.52)+.46*uv.getX(j),.03+.94*uv.getY(j));
      }
      shape.dispose();
    }
    function beam(x,y,z,w,h,d,c,rz=0,ry=0,wood=true) {
      add(new T.BoxGeometry(w,h,d).rotateZ(rz).rotateY(ry).translate(x,y,z),c,wood);
    }
    function round(x,y,z,r,h,c,ax=0,az=0,k=10,top=r){
      add(new T.CylinderGeometry(top,r,h,k).rotateX(ax).rotateZ(az).translate(x,y,z),c);
    }
    function build(){
      const g=new T.BufferGeometry();
      for(const [key,data,itemSize] of [['position',positions,3],['normal',normals,3],['color',tones,3],['uv',coords,2]])
        g.setAttribute(key,new T.Float32BufferAttribute(data,itemSize));
      return g;
    }
    return {add,beam,round,build};
  }

  function repeat(root,name,geometry,material,matrices,shadow=false){
    const mesh=new T.InstancedMesh(geometry,material,matrices.length);
    mesh.name=name;
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.castShadow=shadow;
    mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }

  function buildLodges(root,sites,materials) {
    const body=parts(), glow=parts(), powder=parts(), tiles=[];
    const {beam,round}=body, wood=0x955536, oak=0xb47848, dark=0x482627;
    const rand=seeded(271);
    beam(0,.2,0,5,.42,4,0x615863,0,0,false);
    beam(0,1.64,0,4.88,2.54,3.93,dark);
    for(let j=0;j<11;j++){
      const y=.5+j*.225;
      for(const s of [-1,1]){
        round(0,y,1.95*s,.137,5.23+.13*rand(),j%3?wood:0x844937,0,PI/2,8);
        round(2.43*s,y+.045,0,.137,4.26+.12*rand(),j%2?oak:wood,PI/2,0,8);
      }
    }
    const roofAngle=Math.atan(.94);
    for(let j=-11;j<=11;j++){
      const h=2.53-.2*Math.abs(j);
      beam(j*.214,2.82+h*.5,0,.209,h,3.99,j%3?wood:0x784439);
    }
    for(const s of [-1,1]){
      beam(1.46*s,3.99,0,4.1,.19,4.92,dark,-s*roofAngle);
      beam(1.46*s,3.947,2.48,4.18,.242,.17,dark,-s*roofAngle);
      beam(1.46*s,3.91,2.578,4.22,.04,.041,oak,-s*roofAngle);
      for(let j=0;j<14;j++){
        const x=.13+j*.207;
        beam(s*x,5.36-x*.94,2.584,.072,.072,.032,0xd19756,PI/4);
      }
      for(let row=0;row<10;row++){
        for(let j=0;j<13;j++){
          const x=.165+.293*row, z=-2.27+j*.38+(row%2)*.066;
          const tile=new T.Matrix4().makeRotationZ(-s*(roofAngle-.08)).setPosition(s*x,5.548-.94*x,z);
          for(const site of sites)tiles.push(site.clone().multiply(tile));
        }
      }
      const roof=new T.PlaneGeometry(1,1,13,16);
      const p=roof.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)+.5, z=p.getY(i)*5.08;
        const x=u*(2.78+.132*Math.sin(4*z+s)+.108*Math.cos(z*2.6))-.04;
        const lip=.16*Math.pow(u,14)+.083*Math.pow(z/2.54,12);
        p.setXYZ(i,x*s,5.785-.94*Math.sqrt(x*x+.017)-lip+.049*Math.cos(3*x-4*z)+rand()*.047,z+.043*Math.sin(x*8));
      }
      roof.computeVertexNormals();
      if(s>0) for(let j=0;j<roof.index.count;j+=3){
        const a=roof.index.array;
        [a[j],a[j+1]]=[a[j+1],a[j]];
      }
      roof.computeVertexNormals();
      powder.add(roof,0xf0f5ff);
      for(let i=0;i<17;i++){
        const x=i*.152;
        powder.beam(s*x,5.624-.94*x,2.469+.036*Math.sin(x*8),.255,.151,.122,0xd4e4f6,-s*roofAngle,0,false);
      }
      const x=s*1.47;
      beam(x,1.573,2.109,1.15,1.41,.191,dark);
      glow.beam(x,1.575,2.211,.922,1.099,.037,0xffad4a);
      for(const d of [-1,1]){
        beam(x+d*.522,1.575,2.238,.104,1.286,.094,oak);
        beam(x,1.575+d*.593,2.235,1.173,.096,.151,oak);
        beam(x,1.575+d*.184,2.248,.947,.041,.049,dark);
        beam(x+d*.682,1.575,2.103,.179,1.142,.131,0x31595a);
        beam(x+d*.682,1.575,2.181,.107,.109,.028,oak,PI/4);
        const z=d*.95;
        beam(2.56*s,1.57,z,.09,1.245,1.125,dark);
        glow.beam(2.61*s,1.57,z,.035,1.062,.914,0xffac47);
        beam(2.638*s,1.57,z,.039,.062,.974,dark);
        beam(2.639*s,1.57,z,.044,1.129,.06,dark);
      }
      beam(x,1.575,2.251,.054,1.155,.06,dark);
      powder.beam(x,2.256,2.216,1.132,.103,.186,0xe1e9fd,.02,0,false);
      beam(s*.595,1.255,2.162,.153,1.968,.246,oak);
      beam(s*.595,2.311,2.173,.2,.135,.271,dark);
    }
    beam(0,2.813,2.107,5.512,.227,.241,dark);
    beam(0,2.91,2.236,5.499,.044,.035,oak);
    for(let i=0;i<22;i++)beam(-2.48+i*.235,2.811,2.238,.096,.096,.044,oak,PI/4);
    round(0,3.931,2.05,.616,.219,dark,PI/2,0,28);
    glow.round(0,3.931,2.171,.471,.05,0xffa34b,PI/2,0,28);
    for(let i=0;i<4;i++)beam(0,3.931,2.207,.954,.038,.046,dark,i*PI/4);
    body.add(new T.TorusGeometry(.495,.047,5,28).translate(0,3.931,2.211),oak);
    for(let i=-4;i<=4;i++)beam(i*.116,1.324,2.121,.112,1.984-i*i*.009,.147,i%2?0x224544:0x34605c);
    for(let j=0;j<3;j++)beam(0,.342-j*.138,2.35+j*.323,1.76+j*.174,.153,.572,wood);
    for(const y of [.811,1.715])beam(-.297,y,2.214,.451,.067,.045,dark);
    round(.35,1.31,2.242,.07,.086,0xffac44,PI/2);
    glow.beam(0,1.921,2.208,.213,.213,.032,0xffdd8f,PI/4);
    for(let j=0;j<8;j++)beam(-1.626,4.193+j*.194,-.47,.68,.182,.699,j%2?0x875442:0x664334);
    beam(-1.626,5.716,-.47,.834,.205,.87,0x564044);
    powder.beam(-1.626,5.876,-.47,.878,.125,.912,0xf5f6fc);
    repeat(root,'Lodges • logwork',body.build(),materials.solid,sites,true);
    repeat(root,'Lodges • leaded amber',glow.build(),materials.lit,sites);
    // The underlay hides the underside and overlapping end faces of each slate.
    const slate=new T.BoxGeometry(.479,.067,.37);
    const indices=slate.index.array;
    slate.setIndex([...indices.slice(12,18),...indices.slice(24)]);
    repeat(root,'Lodges • shingles',slate,materials.tiles,tiles);
    repeat(root,'Lodges • snow',powder.build(),materials.powder,sites);
  }
  // Each spray is drawn from its woody rachis out to individual needles. Four
  // patches per atlas keep adjacent branches from repeating a snow silhouette.
  function needleAtlas() {
    return paint(1024,1024,(ctx,r)=>{
      for(let tile=0;tile<4;tile++){
        ctx.save();
        ctx.translate((tile%2)*512,Math.floor(tile/2)*512);
        ctx.beginPath();ctx.rect(0,0,512,512);ctx.clip();
        const line=(x,y,a,b,c,w)=>{
          ctx.lineWidth=w;ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
        };
        line(255,511,256,33,'#382919',9);
        for(let j=0;j<45;j++){
          const t=j/45, sign=j%2?-1:1;
          const x=256,y=485-t*383;
          const dx=sign*(186-125*t)*(.62+r()*.54),dy=-36-62*r();
          line(x,y,x+dx,y+dy,'#46372b',4);
          for(let k=0;k<25;k++){
            const f=k/25, u=x+dx*f, a=y+dy*f;
            const tx=sign*(10+r()*32),ty=(k%2?1:-1)*(12+r()*36);
            for(let n=0;n<12;n++){
              const g=n/12;
              line(u+tx*g,a+ty*g,u+tx*g+sign*r()*22,a+ty*g+r()*30-19,
                ['#112f29','#245040','#345e4d','#1b3b35','#527763'][Math.floor(r()*5)],2.8+r()*2.7);
            }
          }
          if(r()<.76-tile*.092){
            for(let k=0;k<36;k++){
              const f=r(),u=x+dx*f+12*r(),a=y+dy*f-19*r(),rad=4+r()*19;
              ctx.fillStyle=['#96aeca','#c6d8e8','#e7f2ff','#d6e4ef'][Math.floor(r()*4)];
              ctx.beginPath();ctx.ellipse(u,a,rad,rad*.65,sign*-.42,0,TAU);ctx.fill();
            }
          }
        }
        ctx.restore();
      }
    });
  }

  function firGrove(root,trees,materials) {
    const r=seeded(676),pos=[],uv=[],faces=[],shade=[];
    for(let tier=0;tier<17;tier++){
      const t=tier/17, count=10-Math.floor(5*t);
      for(let i=0;i<count;i++){
        const a=i/count*TAU+tier*2.39+r()*.23;
        const reach=(1.64-1.51*t)*(.84+.32*r()), width=(.615-.294*t)*(.85+.31*r());
        const down=.33+.32*r()-.645*t*t, y=.91+.292*tier+.234*r();
        const tile=Math.floor(r()*4), start=pos.length/3;
        const segments=tier%2?1:2;
        for(let j=0;j<=segments;j++)for(const s of [-1,1]){
          const u=j/segments, x=reach*u, z=s*width*(.78+.24*u);
          pos.push(x*Math.cos(a)-z*Math.sin(a),y-u*down+(u===.5?-.106:.028)+s*.115,x*Math.sin(a)+z*Math.cos(a));
          uv.push(((s<0?.011:.989)+tile%2)/2,((.011+.978*u)+Math.floor(tile/2))/2);
          const c=.44+.55*u;
          shade.push(c,c,c);
        }
        for(let j=start;j<start+segments*2;j+=2)faces.push(j,j+1,j+2,j+1,j+3,j+2);
      }
    }
    const sprays=new T.BufferGeometry();
    sprays.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    sprays.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    sprays.setAttribute('color',new T.Float32BufferAttribute(shade,3));
    sprays.setIndex(faces);sprays.computeVertexNormals();
    const material=new T.MeshLambertMaterial({map:needleAtlas(),vertexColors:true,side:T.DoubleSide,alphaTest:.48});
    material.shadowSide=T.DoubleSide;
    repeat(root,'Firs • layered sprays',sprays,material,trees,true);
    repeat(root,'Firs • bark',new T.CylinderGeometry(.022,.155,5.79,7).translate(0,2.895,0),materials.bark,trees);
  }

  function furnishings(root,sites,materials,r) {
    const rails=parts(), bench=parts(), logs=parts();
    for(const x of [-.95,0,.95]){
      rails.beam(x,.41,0,.119,.87,.14,0x613c2b);
      rails.round(x,.872,0,.109,.084,0xd9e6f5,0,0,7,.07);
    }
    for(const y of [.32,.67]) rails.beam(0,y,.06,2.03,.092,.084,0x97552c);
    rails.beam(0,.728,.06,2.02,.04,.104,0xc6dced,0,0,false);
    const fence=[],seats=[],stacks=[],path=[];
    for(const side of [-1,1]){
      for(const n of [-3.9,-2.72,-.75,.45,2.56,3.76]){
        const z=n*S.halfLength*.194;
        fence.push(move(side*(S.halfWidth+.782+.11*Math.sin(z)),.09,z,PI/2+.07*Math.cos(z),1.19));
      }
      seats.push(move(side*(S.halfWidth+2.354),.104,.954,-side*1.21));
      for(const x of [-.692,.692])bench.beam(x,.277,side*.205,.105,.551,.11,0x583928);
      bench.beam(0,.537,side*.137,1.86,.106,.234,0xa97243);
    }
    for(let j=0;j<2;j++)bench.beam(0,.74+j*.211,-.244,1.86,.185,.079,0x936335);
    for(const x of [-.692,.692])bench.beam(x,.663,-.238,.107,.77,.12,0x603821);
    for(let j=0;j<3;j++) for(let k=0;k<5-j;k++){
      const x=(k-2+j*.5)*.198,y=.116+j*.176;
      logs.round(x,y,0,.106,.821,0x674233,PI/2,0,7);
      logs.round(x,y,.409,.081,.018,0xd29764,PI/2,0,7);
    }
    for(const site of sites){
      stacks.push(site.clone().multiply(move(2.15,.054,2.484)));
      for(let i=0;i<6;i++){
        path.push(site.clone().multiply(move(.16*Math.sin(i*2),.059,3.48+.3*i,r()*.4,.9+r()*.24)));
      }
    }
    repeat(root,'Fence',rails.build(),materials.solid,fence,true);
    repeat(root,'Slab paths',new T.CylinderGeometry(.42,.47,.135,7).scale(1,.91,.61),materials.slate,path);
    repeat(root,'Split firewood',logs.build(),materials.solid,stacks);
    repeat(root,'Benches',bench.build(),materials.solid,seats);
  }

  function spectators(root,level,materials,animations) {
    const body=parts(), coats=parts(), mats=[], r=seeded(981);
    for(const x of [-.119,.119]){
      body.round(x,.235,0,.085,.47,0x242235,0,0,7);
      body.beam(x,.085,.045,.166,.164,.256,0x392b28);
      coats.round(x*1.98,.717,.042,.086,.451,0xd7dbe5,0,x*1.76,7);
      body.round(x*2.4,.494,.067,.079,.144,0x432c2c);
    }
    coats.round(0,.657,0,.282,.679,0xffffff,0,0,9,.182);
    body.round(0,1.093,0,.184,.33,0xe3aa82);
    body.round(0,.967,0,.24,.133,0xe3b053);
    body.beam(.133,.823,.191,.09,.32,.067,0xe3b053);
    coats.round(0,1.298,0,.226,.235,0xffffff,0,0,9,.098);
    body.round(0,1.204,0,.232,.072,0xefe4ce);
    body.round(0,1.432,0,.078,.097,0xf3ecdc);
    for(let i=0;i<level.props.spectatorCount;i++){
      const side=i%2===0?1:-1;
      mats.push(move(side*(S.halfWidth+1.39+r()*.29),.125,[-6.88,-5.99,-1.48,-.59,7.53,-8.12,5.58,6.39,-2.55][i>>1]+r()*.34,
        -side*PI/2+r()*.4,.72+r()*.37));
    }
    const faces=repeat(root,'Onlookers • mittens and scarves',body.build(),materials.solid,mats);
    const wool=repeat(root,'Onlookers • wool',coats.build(),materials.solid.clone(),mats);
    mats.forEach((_,i)=>wool.setColorAt(i,color([0xa83426,0x294c58,0x6b324c,0x315372,0xb45b2d][i%5])));
    const rotate=new T.Matrix4();
    animations.push(time=>{
      mats.forEach((m,i)=>{
        rotate.makeRotationZ(.047*Math.sin(time*1.7+i*23)).premultiply(m);
        faces.setMatrixAt(i,rotate);wool.setMatrixAt(i,rotate);
      });
      faces.instanceMatrix.needsUpdate=wool.instanceMatrix.needsUpdate=true;
    });
  }
  function pennants(root,materials){
    const pole=parts();
    pole.round(0,1.56,0,.057,3.08,0x60351e);
    pole.beam(0,2.86,0,1.15,.08,.105,0x9d693b);
    pole.beam(0,2.92,0,1.14,.044,.126,0xfff8ef,0,0,false);
    pole.round(0,3.096,0,.089,.138,0xe0aa58);
    const sites=[-1,1].map(s=>move(s*(S.halfWidth+1.16),.084,.135*S.halfLength,-s*.52));
    repeat(root,'Pennants • poles',pole.build(),materials.solid,sites);
    const cloth=paint(256,192,(c,r)=>{
      for(let i=0;i<2;i++){
        c.save();c.translate(i*128,0);
        c.fillStyle=i?'#16406a':'#95271e';
        c.beginPath();c.moveTo(0,0);c.lineTo(128,0);c.lineTo(128,192);c.lineTo(64,164);c.lineTo(0,192);c.fill();
        c.clip();
        for(let x=0;x<128;x++){
          c.fillStyle='rgba(0,0,0,'+(.13+.093*Math.cos(x*.12)+r()*.046)+')';
          c.fillRect(x,0,1,192);
        }
        c.translate(64,84);c.lineWidth=5;c.strokeStyle='#fceacf';
        for(let k=0;k<6;k++){
          c.rotate(PI/3);c.beginPath();c.moveTo(0,0);c.lineTo(0,46);
          c.moveTo(-11,36);c.lineTo(0,24);c.lineTo(11,36);c.stroke();
        }
        c.restore();
      }
    });
    const fabric=parts();
    for(let i=0;i<2;i++){
      const geo=new T.PlaneGeometry(.786,1.18,10,2);
      const {position:p,uv}=geo.attributes;
      for(let j=0;j<p.count;j++){
        p.setZ(j,.106+.059*Math.sin(p.getX(j)*13+p.getY(j)*2));
        uv.setX(j,(i+.014+uv.getX(j)*.972)*.5);
      }
      geo.computeVertexNormals();
      fabric.add(geo.translate(0,2.231,0).applyMatrix4(sites[i]),0xffffff);
    }
    const geo=fabric.build(),uv=geo.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,(uv.getX(j)-.52)/.46,(uv.getY(j)-.03)/.94);
    const flags=new T.Mesh(geo,new T.MeshLambertMaterial({map:cloth,alphaTest:.45,side:T.DoubleSide}));
    flags.name='Pennants • embroidery';root.add(flags);
  }
  function frozenLake(root,level,materials) {
    const R=H.villageRadius;
    const terrain=new T.PlaneGeometry(2*R,2*R,52,52).rotateX(-PI/2);
    const pos=terrain.attributes.position;
    for(let j=0;j<pos.count;j++){
      let x=pos.getX(j),z=pos.getZ(j);
      const d=Math.hypot(x,z), scale=Math.min(1,R/(d||1));
      x*=scale;z*=scale;
      const gap=Math.max(Math.abs(x)-S.halfWidth,(z>0?0:Math.abs(z))-S.halfLength);
      const swell=.025*Math.sin(x*2.3+z*.7)+.019*Math.cos(x*1.2-z*3.3)+.01*Math.cos(z*6+x*4);
      const rise=Math.min(1,Math.max(0,(d-R*.76)/3.76));
      const y=Math.min(.08+swell+.42*rise**2,.64*gap-.025);
      pos.setXYZ(j,x,Math.max(-.44,y),z);
    }
    const solidIndices=[];
    for(let j=0;j<terrain.index.count;j+=3){
      const a=terrain.index.getX(j),b=terrain.index.getX(j+1),c=terrain.index.getX(j+2);
      // Leave the entire central region clear down to the lower globe.
      const covered=i=>Math.abs(pos.getX(i))<S.halfWidth && Math.abs(pos.getZ(i))<S.halfLength;
      if(![a,b,c].every(covered))solidIndices.push(a,b,c);
    }
    terrain.setIndex(solidIndices);
    terrain.computeVertexNormals();
    const shore=new T.Mesh(terrain,materials.drift);
    shore.name='Lakeshore • powder';shore.receiveShadow=true;root.add(shore);
    const under=new T.Mesh(new T.CylinderGeometry(R,R-.48,.34,56,1,true),
      new T.MeshPhongMaterial({color:0x4b6e8c,side:T.DoubleSide,transparent:true,opacity:.58,depthWrite:false}));
    under.position.y=H.upperDeckY-.17;under.name='Lake • translucent edge';root.add(under);
    const underside=new T.Mesh(new T.RingGeometry(S.holeVisualRadius,R-.48,72).rotateX(PI/2),
      new T.MeshPhongMaterial({color:0x9ebcd4,specular:0xcbe4f5,shininess:22,transparent:true,opacity:.48,depthWrite:false}));
    underside.name='Lake • ice shelf';underside.position.y=-.34;root.add(underside);
    // Subtle crystal-ice funnel throat linking center hole (0,0) down to the glass waist.
    const chuteProfile=[
      [S.holeVisualRadius*1.02,-.02],
      [S.holeVisualRadius*.985,-.48],
      [S.holeVisualRadius*.89,-1.95],
      [S.holeVisualRadius*.76,-4.4],
      [S.holeVisualRadius*.718,H.neckY+.25],
    ].map(([r,y])=>new T.Vector2(r,y));
    const chuteGeo=new T.LatheGeometry(chuteProfile,28);
    const chuteMat=new T.MeshPhongMaterial({
      color:0xeef8ff,emissive:0x234a6b,specular:0xffffff,shininess:110,
      transparent:true,opacity:.26,side:T.DoubleSide,depthWrite:false
    });
    const chute=new T.Mesh(chuteGeo,chuteMat);
    chute.name='Lake • central snow chute';chute.renderOrder=5;root.add(chute);
    // Sloped snow collar around the central hole visually showing snow feeding into the neck.
    const collarGeo=new T.RingGeometry(S.holeVisualRadius*.90,S.holeVisualRadius*2.35,44,4);
    collarGeo.rotateX(-PI/2);
    const cPos=collarGeo.attributes.position;
    for(let i=0;i<cPos.count;i++){
      const d=Math.hypot(cPos.getX(i),cPos.getZ(i));
      const u=Math.max(0,Math.min(1,(d-S.holeVisualRadius*.90)/(S.holeVisualRadius*1.45)));
      cPos.setY(i,-.07*(1-u)+.014*u);
    }
    collarGeo.computeVertexNormals();
    const snowCollar=new T.Mesh(collarGeo,new T.MeshLambertMaterial({
      color:0xf3f9ff,transparent:true,opacity:.62,depthWrite:false
    }));
    snowCollar.name='Lake • hole snow feed';snowCollar.position.y=.012;root.add(snowCollar);
    // The ring and its snow share a physical opening, including the UV cutout.
    const shape=new T.Shape();
    const w=S.halfWidth+.109,h=S.halfLength+.109;
    shape.moveTo(-w,-h);shape.lineTo(w,-h);shape.lineTo(w,h);shape.lineTo(-w,h);shape.closePath();
    const hole=new T.Path();hole.absarc(0,0,S.holeVisualRadius,0,TAU,true);shape.holes.push(hole);
    const geo=new T.ShapeGeometry(shape,32);
    const {position,uv}=geo.attributes;
    for(let i=0;i<position.count;i++) uv.setXY(i,.5+position.getX(i)/(2*S.halfWidth),.5+position.getY(i)/(2*S.halfLength));
    geo.rotateX(-PI/2);
    const ice=new T.Mesh(geo,new T.MeshPhongMaterial({map:createIceSheetCanvasTexture(config,level),color:0xe6eff4,shininess:48,specular:0x43687a}));
    ice.name='Lake • house';ice.receiveShadow=true;root.add(ice);
    const frost=new T.Mesh(geo,new T.MeshLambertMaterial({color:0x98bbd8,transparent:true,opacity:.3,depthWrite:false}));
    frost.position.y=.008;frost.name='Lake • melting frost';root.add(frost);
    const lip=new T.Mesh(new T.TorusGeometry(S.holeVisualRadius,.069,8,48),new T.MeshPhongMaterial({color:0xc9964e,emissive:0x3f2108,specular:0xffe9a6,shininess:42}));
    lip.rotation.x=PI/2;lip.position.y=.019;lip.name='Lake • rim';root.add(lip);
    const liner=new T.Mesh(new T.CylinderGeometry(S.holeVisualRadius,S.holeVisualRadius*.84,.55,36,1,true),
      new T.MeshPhongMaterial({side:T.BackSide,color:0x071826,emissive:0x020710,shininess:40}));
    liner.position.y=-.26;liner.name='Lake • shaft';root.add(liner);
    const halo=paint(128,128,ctx=>{
      const glow=ctx.createRadialGradient(64,64,0,64,64,64);
      for(const [u,a] of [[0,0],[.39,0],[.56,.35],[.62,.86],[.66,.55],[.82,.12],[1,0]])
        glow.addColorStop(u,'rgba(255,215,129,'+a+')');
      ctx.fillStyle=glow;ctx.fillRect(0,0,128,128);
    });
    const span=S.holeVisualRadius*3.2;
    const glint=new T.Mesh(new T.PlaneGeometry(span,span).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:halo,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    glint.position.y=.086;glint.renderOrder=5;root.add(glint);
    frost.userData.snowCollar=snowCollar;
    return frost;
  }

  function ambience(root,sites,trees,lamps,animations){
    const falloff=paint(128,128,(ctx)=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,64);
      for(const [p,a] of [[0,1],[.2,.8],[.55,.29],[1,0]])g.addColorStop(p,'rgba(255,255,255,'+a+')');
      ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
    const plane=new T.PlaneGeometry(2,2).rotateX(-PI/2);
    const mat=(h,opacity,glow=false)=>new T.MeshBasicMaterial({map:falloff,color:h,transparent:true,depthWrite:false,
      opacity,blending:glow?T.AdditiveBlending:T.NormalBlending,toneMapped:false});
    const shadows=[],glows=[],haze=[];
    for(const site of sites){
      shadows.push(site.clone().multiply(move(0,.13,0,0,3.94)));
      for(const x of [-1.47,1.47]){
        glows.push(site.clone().multiply(move(x,.191,2.61,0,1.85)));
        haze.push(site.clone().multiply(move(x,1.574,2.362,0,1.21)));
      }
      haze.push(site.clone().multiply(move(0,3.93,2.311,0,1.02)));
    }
    for(const tree of trees)shadows.push(tree.clone().multiply(move(0,.126,0,0,1.66)));
    repeat(root,'Snow • contact shadows',plane,mat(0x091729,.81),shadows);
    repeat(root,'Snow • amber light',plane,mat(0xff7722,.73,true),glows);
    const lights=repeat(root,'Cabin • soft radiance',new T.PlaneGeometry(2,2),mat(0xff791a,.37,true),haze);
    const smoke=repeat(root,'Chimneys • woodsmoke',new T.PlaneGeometry(1,1),mat(0xc4c6d2,.41),Array.from({length:sites.length*6},()=>new T.Matrix4()));
    animations.push(time=>{
      lights.material.opacity=.414+.035*Math.cos(time*2.3);
      sites.forEach((m,i)=>{
        for(let j=0;j<6;j++){
          const t=(j/6+i*.21+time*.21)%1;
          smoke.setMatrixAt(i*6+j,m.clone().multiply(move(-1.62+t*t*.96,5.94+t*1.912,-.46+t*.34,0,.589+Math.sin(t*PI)*.951)));
        }
      });
      smoke.instanceMatrix.needsUpdate=true;
    });
  }

  function buildVillage(scene,levelConfig) {
    const first=levelConfig.index===0;
    if(lodges.get(scene)?.userData.levelId===levelConfig.id)return lodges.get(scene);
    const root=new T.Group(), r=seeded(5517), animations=[];
    root.name=levelConfig.name;
    root.position.y=H.upperDeckY;
    const atlas=cedarAtlas();
    const solid=new T.MeshLambertMaterial({map:atlas,vertexColors:true});
    const materials={
      solid,
      lit:new T.MeshBasicMaterial({color:new T.Color(2.1,1.42,1.18),vertexColors:true,toneMapped:false}),
      tiles:new T.MeshLambertMaterial({map:atlas,color:color(0x5c4951)}),
      powder:new T.MeshLambertMaterial({map:atlas,vertexColors:true,side:T.DoubleSide}),
      bark:new T.MeshLambertMaterial({color:color(0x532c1e)}),
      slate:new T.MeshLambertMaterial({color:color(0x756563)}),
      drift:new T.MeshLambertMaterial({color:color(0x98b1cd)})
    };
    const R=H.villageRadius;
    let sites=[[-.512,-.489,.683,.907],[.495,-.513,-.812,.86],[-.668,.114,1.279,1],[.684,.189,-1.675,.866]]
      .slice(0,levelConfig.props.cabinCount).map(([x,z,angle,k])=>move(x*R,.079,z*R,angle,k));
    const trees=[], lamps=[];
    if(first){
    for(const side of [-1,1]){
      for(const [u,w,size] of [[.357,-.827,.72],[.462,-.777,.601],[.55,-.708,.791],[.693,-.637,.613],
        [.784,-.456,.816],[.795,-.342,.801],[.863,-.232,1.05],[.694,-.192,.69],[.901,.022,.88],
        [.866,.266,.752],[.744,.435,1.08],[.602,.435,.88],[.575,.594,.86],[.502,.708,.589],
        [.421,.758,.716],[.425,-.294,.587],[.489,.365,.655]]){
        const x=u*side*R+(r()-.5)*.46,z=w*R+(r()-.5)*.54;
        const h=Math.hypot(x,z)>R*.8?.185:.043;
        trees.push(move(x,h,z,r()*TAU,size*(.89+r()*.19),.098*(r()-.5)));
      }
      for(const z of [-.934,-.35,.388]){
        lamps.push({x:side*(S.halfWidth+1.784),y:.136,z:z*S.halfLength,yaw:side===1?PI-.22:.24,height:levelConfig.props.lanternHeight ?? 3.6});
      }
    }
    trees.length=Math.min(trees.length,levelConfig.props.firCount);
    lamps.length=Math.min(lamps.length,levelConfig.props.lanternCount);
    }else{
      sites=art.workshops.layout(levelConfig,trees,lamps);
    }
    // The extended approach only exists inside the glass.
    const lane=new T.Group();
    root.add(lane);
    root.userData.lane=lane;
    const box=(x,y,z,w,h,d,color)=>{
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshPhongMaterial({color,shininess:52}));
      mesh.position.set(x,y,z);
      lane.add(mesh);
      return mesh;
    };
    const start=S.halfLength+.109, end=S.deliveryZ+10;
    const frost=frozenLake(root,levelConfig,materials);
    const house=root.children.find(o=>o.isMesh && o.geometry===frost.geometry && o!==frost);
    const iceAtlas=house.material.map.image;
    // Match the exact edge pixels and lighting at the house join.
    const map=paint(1024,2880,c=>{
      const y=z=>2880*(z-start)/(end-start);
      c.drawImage(iceAtlas,0,iceAtlas.height-1,1024,1,0,0,1024,2880);
      const wash=c.createLinearGradient(0,0,0,850);
      wash.addColorStop(0,'rgba(116,165,199,0)');
      wash.addColorStop(1,'#7faaca');
      c.fillStyle=wash;c.fillRect(0,0,1024,2880);
      const rand=seeded(313);
      for(let i=0;i<19000;i++){
        c.fillStyle=i%3?'#edfbff42':'#28466422';
        c.fillRect(1024*rand(),2880*rand(),rand()*4,rand()*3);
      }
      c.lineWidth=1;
      for(let i=0;i<2600;i++){
        const x=1024*rand(),z=2880*rand();
        c.strokeStyle='#effaff42';c.beginPath();c.moveTo(x,z);
        c.lineTo(x+70*(rand()-.5),z+rand()*210);c.stroke();
      }
      c.fillStyle='#23466690';
      for(let i=0;i<2880;i+=26)c.fillRect(510,i,4,14);
      c.fillRect(0,y(S.deliveryZ),1024,6);
      for(const x of [14,1006]){
        c.fillStyle='#ebf8ffad';c.fillRect(x,0,5,2880);
      }
    });
    map.encoding=house.material.map.encoding;map.anisotropy=8;
    const plane=new T.PlaneGeometry(2*S.halfWidth+.218,end-start).rotateX(-PI/2);
    const deck=new T.Mesh(plane,house.material.clone());
    deck.material.map=map;deck.receiveShadow=true;
    deck.position.z=(start+end)/2;lane.add(deck);
    const film=new T.Mesh(plane,frost.material);
    film.position.copy(deck.position);film.position.y=.008;lane.add(film);
    const huts=[],pines=[],lights=[];
    for(const side of [-1,1]){
      const hx=.56+side*.2,hz=S.deliveryZ+2.94;
      box(hx,.027,hz,.36,.054,.48,0x987046);
      box(hx,.095,hz,.31,.1,.4,0x142336).rotation.x=-.26;
      for(let i=-2;i<=2;i++)box(hx,.15+i*.019,hz+i*.073,.29,.017,.023,0x536575);
      box(side*9,-.14,22,9.4,.34,24,0xe5f2ff);
      for(let z=11;z<32;z+=2){
        box(side*4.92,.47,z,.13,.94,.13,0x663924);
        box(side*4.92,.7,z,.12,.13,2,0x996040);
        box(side*4.92,.79,z,.14,.05,2,0xffffff);
        pines.push(move(side*(6+r()*3),.06,z,r()*TAU,.55+r()*.38));
      }
      for(const z of [14,21,28]){
        lights.push({x:side*5.36,y:.07,z,yaw:side*1.56,height:3.45});
        huts.push(move(side*10,.05,z+side,-side*1.57,.81));
        box(side*11,6,z,.57,12,.57,0x754328);
      }
    }
    buildLodges(lane,huts,materials);
    firGrove(lane,pines,materials);
    lane.add(art.workshops.lanternRow(levelConfig.palette,lights));
    const arch=new T.Mesh(new T.CylinderGeometry(12,12,42,48,1,true,PI/2,PI),
      new T.MeshPhongMaterial({side:T.DoubleSide,transparent:true,opacity:.13,depthWrite:false,color:0xa6dcff}));
    arch.rotation.x=PI/2;arch.position.z=13;lane.add(arch);
    const grains=new T.BufferGeometry();
    const dust=new Float32Array(420*3);
    for(let i=0;i<dust.length;i+=3){
      dust[i]=(r()-.5)*.21;dust[i+1]=r()*11;dust[i+2]=(r()-.5)*.21;
    }
    grains.setAttribute('position',new T.BufferAttribute(dust,3));
    const stream=new T.Points(grains,new T.PointsMaterial({color:0xffffff,size:.055}));
    lane.add(stream);
    animations.push(t=>{
      for(let i=1;i<dust.length;i+=3)dust[i]=(i*.317+t* -3.7%11+11)%11;
      grains.attributes.position.needsUpdate=true;
    });
    buildLodges(root,sites,materials);
    const roofSnow=root.getObjectByName('Lodges • snow'),shore=root.getObjectByName('Lakeshore • powder');
    firGrove(root,trees,materials);
    if(first){
      // Move the near firs to the far skyline in the cabinet view, keeping
      // the approved in-rink composition and the same instance budget.
      const grove=['Firs • bark','Firs • layered sprays'].map(n=>root.getObjectByName(n));
      const open=trees.map((tr,i)=>{
        const [x,,z]=tr.elements.slice(12), side=Math.sign(x);
        if(z>R*.47){
          const a=Math.acos(Math.min(1,z/R));
          if(z>R*.8)return move(side*2.26,.1,-R*.924,i*.68,side<0?1.317:1.19);
          return move(side*(4.83+5.7*(a-.43)),.13,-R*.732-(i%2)*.37,i*.62,1.23+.36*(i%3)/2);
        }
        if(z<0 && Math.abs(x)>R*.6)return tr.clone().scale(v(1.04,1.367,1.04));
        return tr;
      });
      let current=false;
      root.userData.frameGrove=outside=>{
        if(current===outside)return;
        current=outside;
        const contacts=root.getObjectByName('Snow • contact shadows');
        (outside?open:trees).forEach((tr,i)=>contacts.setMatrixAt(sites.length+i,
          tr.clone().multiply(move(0,.126,0,0,1.66))));
        contacts.instanceMatrix.needsUpdate=true;
        for(const g of grove){
          (outside?open:trees).forEach((m,i)=>g.setMatrixAt(i,m));
          g.instanceMatrix.needsUpdate=true;
        }
      };
    }
    pennants(root,materials);
    furnishings(root,sites,materials,r);
    spectators(root,levelConfig,materials,animations);
    ambience(root,sites,trees,lamps,animations);
    const landmark=first?null:art.workshops.landmarks(root,levelConfig,materials,animations);
    const row=art.workshops.lanternRow(levelConfig.palette,lamps);
    root.add(row);
    let previous=-1;
    root.userData={...root.userData,levelId:levelConfig.id,animators:animations,setSnow(t){
      if(previous===t)return;
      previous=t;

      stream.visible=t>0;
      grains.setDrawRange(0,Math.ceil(420*t));
      art.setSnowThickness(row,t);
      landmark?.snow(t);
      frost.material.opacity=t*.216;
      frost.visible=t>0;
      if(frost.userData.snowCollar){
        frost.userData.snowCollar.material.opacity=.08+t*.48;
        frost.userData.snowCollar.visible=t>.01;
      }
      materials.drift.color.copy(color(0x617fa1)).lerp(color(0x99aec9),t);
      if(!first)materials.drift.color.multiply(landmark.tint);
      materials.powder.color.setScalar(.725+.275*t);
      roofSnow.visible=t>0;
      roofSnow.position.y=-.143*(1-t);
      shore.position.y=-.078*(1-t);
    }};
    root.userData.setSnow(1);
    lodges.set(scene,root);
    animations.forEach(f=>f(0));
    return root;
  }

  Object.assign(art.workshops,{parts,paint,repeat,move,seeded,color,cedarAtlas});
  const lodges=new WeakMap();
  art.supportsLevel=level=>config.LEVELS.some(lv=>lv.id===level.id);
  art.buildVillage=buildVillage;
})(THREE,window.SnowHourglassAssets,window.SNOW_CONFIG);
