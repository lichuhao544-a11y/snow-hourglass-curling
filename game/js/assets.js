/* Snow hourglass | original village art. Three r147 is supplied by the host.
 * The star lamp uses one shared canvas atlas and four instanced passes.
 * Local coordinates describe the artisan's pattern. World scale comes from placement.
 */
(function (root, T) {
  'use strict';
  const V = (x,y,z) => new T.Vector3(x,y,z);
  const tau = Math.PI * 2;
  const api = root.SnowHourglassAssets = root.SnowHourglassAssets || {};
  const workshops = {};
  let sharedAtlas;
  const snowLayers = new WeakMap();

  function setSnowThickness(group, t) {
    const level = T.MathUtils.clamp(Number.isFinite(t) ? t : 1, 0, 1);
    if(group.userData.setSnow) return group.userData.setSnow(level);
    group.traverse(child => {
      const change = snowLayers.get(child);
      if (change) change(level);
    });
  }

  // Iron scale, burnished brass, seeded amber and snow share a 2x2 atlas.
  function lanternAtlas() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const data = ctx.createImageData(256,256);
    let seed = 41201;
    const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
    const swatches = [[38,45,51],[170,103,39],[255,184,92],[219,231,245]];
    for (let y=0;y<256;y++) for (let x=0;x<256;x++) {
      const id = (x>>7)+2*(y>>7);
      const i = 4*(256*y+x);
      const fleck = Math.sin(x*.33+Math.sin(y*.27))*Math.cos(y*.47+x*.17);
      const value = 1 + (random()-.5)*[.51,.34,.12,.088][id] + [.25,.105,.04,.02][id]*fleck;
      for (let c=0;c<3;c++) data.data[i+c] = swatches[id][c]*value;
      data.data[i+3] = 255;
    }
    ctx.putImageData(data,0,0);
    const tex = new T.CanvasTexture(canvas);
    tex.encoding = T.sRGBEncoding;
    tex.name = 'Lamplighter | patina, brass, honey, snow';
    return tex;
  }

  // Weld the draw batches once, retaining split normals and the atlas coordinates.
  function casting() {
    const pos=[], normal=[], uv=[], tint=[];
    function add(geo, swatch, shade=1) {
      const {position:p, normal:n, uv:q} = geo.attributes;
      for (let i=0;i<(geo.index ? geo.index.count : p.count);i++) {
        const j=geo.index ? geo.index.getX(i) : i;
        const x=p.getX(j), y=p.getY(j), z=p.getZ(j);
        pos.push(x,y,z);
        normal.push(n.getX(j),n.getY(j),n.getZ(j));
        uv.push((swatch%2)*.5+.046+.408*q.getX(j),.546-(swatch>>1)*.5+.408*q.getY(j));
        const r = Math.hypot(x-89,y-247,z);
        if(swatch===2 && shade===1) {
          const glow = Math.max(0,1-r/45);
          tint.push(1+glow, .86+glow*.8, .88+glow*1.45);
          continue;
        }
        const warm = swatch<2 ? Math.max(0,1-r/125)**2 : 0;
        tint.push(shade+warm*.8,shade+warm*.27,shade);
      }
      geo.dispose();
    }
    function geometry() {
      const g = new T.BufferGeometry();
      for (const [attr,arr,k] of [['position',pos,3],['normal',normal,3],['uv',uv,2],['color',tint,3]]) {
        g.setAttribute(attr,new T.Float32BufferAttribute(arr,k));
      }
      return g;
    }
    return {add, geometry};
  }

  function starLanternPattern() {
    const body=casting(), glass=casting(), snow=casting();
    const turn=(profile,swatch,segments=12,x=0) => {
      const points=profile.map(([r,y])=>new T.Vector2(r,y));
      body.add(new T.LatheGeometry(points,segments).translate(x,0,0),swatch);
    };
    const rod=(points,width,steps=1,swatch=1) => {
      const path=new T.CatmullRomCurve3(points);
      body.add(new T.TubeGeometry(path,steps,width,4,false),swatch);
    };
    const cap=(x,y,w,h,d,phase) => {
      const g=new T.SphereGeometry(1,10,4,0,tau,0,Math.PI*.5);
      const p=g.attributes.position;
      for(let j=0;j<p.count;j++){
        const u=p.getX(j), v=p.getY(j), a=p.getZ(j);
        p.setXYZ(j,w*u,h*v*(.97+.03*Math.cos(a*8)+.11*u*Math.sin(u*6+phase)),d*a);
      }
      g.computeVertexNormals();
      snow.add(g.translate(x,y,0),3);
    };

    turn([[0,0],[27,0],[28,3],[27,30],[25,34],[24,42],[20.3,49],[16.2,69],
          [12.7,89],[14,94],[11,100],[8,113],[6.3,257],[9,267],[8,282],[8,315],
          [12,322],[9,329],[9,342],[12,346],[7,351],[3,355],[0,355]],0);
    for(const [y,r,h] of [[30,28.5,4],[44,24.5,3],[91,14,4],[103,12,3],[265,10,3],[322,13,4],[345,13,4]]) {
      turn([[r*.72,y-h*.6],[r,y-h*.4],[r,y+h*.4],[r*.72,y+h*.6]],1,12);
    }
    for(let i=0;i<10;i++){
      const a=tau*i/10;
      rod([V(20*Math.cos(a),49,20*Math.sin(a)),V(12.9*Math.cos(a),86,12.9*Math.sin(a))],1.15,1,0);
    }
    body.add(new T.BoxGeometry(123,10,11).translate(43,332,0),0,.47);
    for(const z of [-5.5,5.5]) body.add(new T.BoxGeometry(119,1.6,1).translate(43,332,z),1);
    body.add(new T.SphereGeometry(7,8,5).translate(105,332,0),1);
    rod([V(4,264,0),V(13,290,0),V(37,315,0),V(75,328,0)],3,10,0);
    const volute=[];
    for(let i=0;i<=20;i++){
      const a=i*.445, r=20-i*.81;
      volute.push(V(26-r*Math.sin(a),308+r*Math.cos(a),0));
    }
    rod(volute,1.9,23,0);
    turn([[0,291],[5,294],[5,298],[2,300],[2,321],[6,322],[6,328],[0,328]],1,8,89);
    body.add(new T.TorusGeometry(6.7,1.2,4,12).translate(89,311,0),1);

    function point(i, r, z) {
      return V(89+r*Math.sin(i*tau/10),247+r*Math.cos(i*tau/10),z);
    }
    function star(radius,depth,swatch,batch) {
      const shape=new T.Shape();
      for(let i=0;i<10;i++){
        const p=point(i,i%2 ? radius*.49 : radius,0);
        if(i===0) shape.moveTo(p.x,p.y);
        else shape.lineTo(p.x,p.y);
      }
      shape.closePath();
      const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
      const p=g.attributes.position, uv=g.attributes.uv;
      for(let i=0;i<p.count;i++) uv.setXY(i,(p.getX(i)-39)/100,(p.getY(i)-197)/100);
      batch.add(g.translate(0,0,-depth/2),swatch);
    }
    star(48,15,1,body);
    star(44,16,0,body);
    star(41,17,2,glass);
    for(const s of [-1,1]){
      const core=new T.CircleGeometry(7.95,16);
      const uv=core.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,.5,.5);
      if(s<0) core.rotateY(Math.PI);
      glass.add(core.translate(89,247,9.3*s),2,9);
    }
    for(const side of [-1,1]){
      const z=side*9;
      body.add(new T.TorusGeometry(9,1.35,4,12).translate(89,247,z),1);
      for(let i=0;i<10;i+=2) {
        rod([point(i,8,z),point(i,43,z)],.95);
        rod([point(i-1,20,z),point(i,12,z),point(i+1,20,z)],.72,2);
      }
    }
    cap(0,347,12,13,12,1);
    cap(44,336,61,7,7.6,3);
    for(const s of [-1,1]) cap(89+s*32,262.1,12.6,4.6,7.4,2+s);
    return {metal:body.geometry(), lens:glass.geometry(), frost:snow.geometry()};
  }
  function lanternBloom(palette) {
    const petals=new T.BufferGeometry();
    const vertices=[];
    for (const layer of [0,1,2]) {
      for (const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) {
        vertices.push(u,layer>0 ? -v : v,layer);
      }
    }
    petals.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    // A camera-facing aureole, a warm pool and a contact penumbra share one pass.
    const mat=new T.ShaderMaterial({
      uniforms:{
        amber:{value:new T.Color(palette.warmLightColor).convertSRGBToLinear()},
        power:{value:palette.warmLightIntensity}
      },
      vertexShader:`
        varying vec2 xy;
        varying float kind;
        void main(){
          xy=position.xy;
          kind=position.z;
          mat4 mv=modelViewMatrix*instanceMatrix;
          vec4 p;
          if(kind<.5){
            p=mv*vec4(89.,247.,0.,1.);
            p.xyz+=vec3(xy*101.,14.)*length(mv[0].xyz);
          }else if(kind<1.5){
            p=mv*vec4(89.+xy.x*182.,.85,xy.y*182.,1.);
          }else{
            p=mv*vec4(xy.x*56.,1.1,xy.y*56.,1.);
          }
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec2 xy;
        varying float kind;
        uniform vec3 amber;
        uniform float power;
        void main(){
          float r=length(xy);
          float falloff=pow(max(0.,1.-r*r),3.);
          vec3 color=amber;
          float a;
          if(kind<.5){
            a=power*.26*exp(-2.6*r)*falloff;
            color*=vec3(2.4,1.24,.65);
          }else if(kind<1.5){
            a=power*.32*falloff;
            color*=vec3(1.83,.62,.29);
          }else{
            a=.87*falloff;
            color=vec3(.013,.018,.028);
          }
          gl_FragColor=vec4(color,min(a,.85));
          #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false
    });
    mat.name='Single-pass penumbra and halo';
    return [petals,mat];
  }

  function lanternRow(palette, placements) {
    const group=new T.Group();
    group.name='Village | brass stars';
    if(!placements.length) return group;
    const atlas=sharedAtlas || (sharedAtlas=lanternAtlas());
    const {metal,lens,frost}=starLanternPattern();
    const [bloom,haze]=lanternBloom(palette);
    const iron=new T.MeshPhongMaterial({map:atlas,vertexColors:true,specular:0x716459,shininess:38});
    const amber=new T.MeshBasicMaterial({map:atlas,vertexColors:true,color:new T.Color(2.3,1.57,1.98),toneMapped:false});
    const powder=new T.MeshLambertMaterial({map:atlas,color:palette.snowTint});
    const matrix=new T.Matrix4();
    function batch(name,geometry,material) {
      const mesh=new T.InstancedMesh(geometry,material,placements.length);
      mesh.name=name;
      for(let j=0;j<placements.length;j++){
        const {x,y,z,yaw,height}=placements[j];
        if(![x,y,z,yaw,height].every(Number.isFinite)||height<=0) throw Error('Incomplete lamp placement');
        matrix.makeRotationY(yaw).scale(V(1,1,1).multiplyScalar(height/360)).setPosition(x,y,z);
        mesh.setMatrixAt(j,matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
      mesh.frustumCulled=false;
      group.add(mesh);
      return mesh;
    }
    batch('Wrought metal',metal,iron).receiveShadow=true;
    batch('Amber panes',lens,amber);
    const caps=batch('Snow caps',frost,powder);
    const original=frost.attributes.position.clone();
    const points=frost.attributes.position;
    let previous=1;
    snowLayers.set(caps,t=>{
      if(t===previous) return;
      previous=t;
      caps.visible=t>0;
      for(let i=0;i<points.count;i++){
        const y=original.getY(i);
        const bottom=y>=346 ? 347 : y>=336 ? 336 : 262.1;
        points.setY(i,bottom+(y-bottom)*t);
      }
      points.needsUpdate=true;
    });
    batch('Light falloff',bloom,haze).renderOrder=1;
    return group;
  }
  workshops.lanternRow=lanternRow;
  api.setSnowThickness = setSnowThickness;
  Object.defineProperty(api,'workshops',{value:workshops,configurable:true});
})(window,window.THREE);
