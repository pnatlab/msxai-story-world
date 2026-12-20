import * as THREE from "three";
import { waveFigures, type ProjectHPhase } from "./content";
import { SevenLights } from "./SevenLights";

const AWAKEN_END = 1100;
const LIGHTS_END = 2950;
const CONVERGENCE_END = 4250;
const PASSAGE_END = 5750;

const smooth = (x: number) => { const t = THREE.MathUtils.clamp(x,0,1); return t*t*(3-2*t); };
const GOLD = new THREE.Color("#ffdc8b");
const vertex = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy, 0.99,1.); }`;
const atmosphere = `
varying vec2 vUv;
uniform float gather, travel, arrival, aspect;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float cloud(vec2 p){return .54*noise(p)+.27*noise(p*2.04)+.13*noise(p*4.1)+.06*noise(p*8.2);}
void main(){
 vec2 uv=vUv-.5, p=uv*vec2(aspect,1.);
 float r=length(p);
 vec3 night=mix(vec3(.023,.048,.105),vec3(.008,.014,.045),smoothstep(.12,.95,r));
 night+=vec3(.025,.052,.098)*cloud(p*3.+3.)*exp(-r*r*1.8);
 float warm=smoothstep(.28,1.,gather);
 night+=vec3(.22,.095,.013)*exp(-r*r*12.)*warm;
 // Three independently scaled mist fields, approached at different rates.
 float n1=cloud(p*(3.6-travel*1.5)+vec2(3.2,2.8+travel*2.7));
 float n2=cloud(p*(7.5-travel*3.7)+vec2(8.1-travel*1.6,6.7));
 float n3=cloud(p*(13.-travel*6.)+vec2(2.1,10.2+travel*.9));
 float ridges=1.-abs(2.*cloud(p*vec2(8.,15.)+vec2(n2*2.,travel*2.))-1.);
 float folds=smoothstep(.15,.9,n1*.46+n2*.25+n3*.13+ridges*.16);
 float light=exp(-r*r*(3.8-travel*2.7));
 vec3 amber=mix(vec3(.56,.29,.082),vec3(1.,.85,.46),folds);
 vec3 mist=mix(amber,vec3(1.,.96,.82),smoothstep(.18,.94,light)*(.6+.4*folds));
 mist=mix(mist,vec3(.62,.79,.89),smoothstep(.56,1.2,r)*.32);
 float veil=smoothstep(0.,.72,travel);
 vec3 through=mix(night,mist,veil);
 vec3 white=vec3(1.,.993,.975);
 float ribbons=smoothstep(.32,.77,n1*.53+n2*.28+ridges*.19)*smoothstep(.15,.78,r);
 white=mix(white,vec3(1.,.86,.52),ribbons*.60);
 white=mix(white,vec3(.84,.93,.97),smoothstep(.50,1.12,r)*.38);
 gl_FragColor=vec4(mix(through,white,arrival),1.);
}`;
const pointVertex = `
attribute vec3 tint; attribute float radius; varying vec3 vTint;
uniform float pixelRatio, warmth;
void main(){ vTint=mix(tint,vec3(1.,.78,.35),warmth); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=radius*pixelRatio; }`;
const pointFragment = `varying vec3 vTint; uniform float opacity;
void main(){float r=length(gl_PointCoord-.5)*2.; float halo=exp(-r*r*5.)*.24; float core=1.-smoothstep(.05,.27,r); gl_FragColor=vec4(mix(vTint,vec3(1.),core*.72),(halo+core*.84)*(1.-smoothstep(.8,1.,r))*opacity);}`;
const coreFragment = `
varying vec2 vUv; uniform float strength, opacity;
void main(){vec2 p=(vUv-.5)*2.; float r=length(p); float a=atan(p.y,p.x);
float halo=exp(-r*r*(8.-strength*2.4))*(.29+strength*.09);
float membrane=exp(-pow((r-.31-.023*sin(a*5.)) * 27.,2.))*.57;
float filament=exp(-pow((p.x-.14*sin(p.y*16.)+.04)*24.,2.))*exp(-p.y*p.y*19.)*.55;
float nucleus=exp(-r*r*78.)*.88;
float alpha=(halo+membrane+filament+nucleus)*opacity*(1.-smoothstep(.70,1.,r));
vec3 color=mix(vec3(.97,.48,.08),vec3(1.,.94,.72),clamp(nucleus+membrane*.65+strength*.2,0.,1.));
color=mix(color,vec3(1.,.98,.88),smoothstep(.15,.95,strength)*.70);
gl_FragColor=vec4(color,alpha);}`;

function pointsMaterial() {
  return new THREE.ShaderMaterial({ vertexShader: pointVertex, fragmentShader: pointFragment,
    uniforms: { pixelRatio: { value: 1 }, warmth: { value: 0 }, opacity: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}
function pointGeometry(count: number) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count*3),3));
  geometry.setAttribute("tint", new THREE.BufferAttribute(new Float32Array(count*3),3));
  geometry.setAttribute("radius", new THREE.BufferAttribute(new Float32Array(count),1));
  return geometry;
}

export class ProjectHPresentation {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44,1,.1,120);
  private readonly skyMaterial = new THREE.ShaderMaterial({vertexShader: vertex, fragmentShader: atmosphere, depthTest: false, depthWrite: false,
    uniforms: {gather:{value:0},travel:{value:0},arrival:{value:0},aspect:{value:1}}});
  private readonly sky = new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.skyMaterial);
  private readonly field = new THREE.Group();
  private readonly starGeometry = pointGeometry(420);
  private readonly waveGeometry = pointGeometry(22);
  private readonly starMaterial = pointsMaterial();
  private readonly waveMaterial = pointsMaterial();
  private readonly lineMaterial = new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.68,depthWrite:false});
  private readonly lines = new THREE.LineSegments(new THREE.BufferGeometry(),this.lineMaterial);
  private readonly coreMaterial = new THREE.ShaderMaterial({vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:coreFragment,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{strength:{value:0},opacity:{value:1}}});
  private readonly core = new THREE.Mesh(new THREE.PlaneGeometry(3.9,3.9),this.coreMaterial);
  private readonly stars = new THREE.Points(this.starGeometry,this.starMaterial);
  private readonly nodes = new THREE.Points(this.waveGeometry,this.waveMaterial);
  private readonly sevenLights = new SevenLights();
  private aspect = 0;
  private start?: number;
  private final = false;
  private phase: ProjectHPhase = "observation";

  constructor() {
    this.sky.frustumCulled=false; this.sky.renderOrder=-10;
    this.lines.frustumCulled=false; this.nodes.frustumCulled=false; this.stars.frustumCulled=false;
    this.field.add(this.lines,this.nodes); this.scene.add(this.sky,this.stars,this.field,this.core,this.sevenLights.group);
    const positions=this.starGeometry.getAttribute("position"), colors=this.starGeometry.getAttribute("tint"), radii=this.starGeometry.getAttribute("radius");
    let seed=92;
    const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<positions.count;i++){
      positions.setXYZ(i,(random()-.5)*70,(random()-.5)*46,-5-random()*42);
      const c=.32+random()*.6; colors.setXYZ(i,c*.70,c*.84,c);
      radii.setX(i,2.0+Math.pow(random(),4)*5.5);
    }
    this.lines.geometry.setAttribute("position",new THREE.BufferAttribute(new Float32Array(36*3),3));
    this.lines.geometry.setAttribute("color",new THREE.BufferAttribute(new Float32Array(36*3),3));
  }
  activate(now: number, immediate: boolean) { if(this.start!==undefined||this.final)return; if(immediate)this.final=true;else this.start=now; }
  reset() {this.start=undefined;this.final=false;this.phase="observation";}
  settle() {if(this.start!==undefined)this.final=true;}
  private layout(aspect: number) {
    this.aspect=aspect; this.camera.aspect=aspect; this.camera.updateProjectionMatrix();
    const nodes=this.waveGeometry.getAttribute("position"), colors=this.waveGeometry.getAttribute("tint"), radius=this.waveGeometry.getAttribute("radius");
    const line=this.lines.geometry.getAttribute("position"), lineColors=this.lines.geometry.getAttribute("color");
    let i=0,j=0;
    for(const figure of waveFigures(aspect)){
      const color=new THREE.Color(figure.color);
      const positions=figure.points.map(([x,y,z])=> {
        const h=2*Math.tan(THREE.MathUtils.degToRad(22))*(16-z);
        return new THREE.Vector3((x-.5)*h*aspect,(.5-y)*h,z);
      });
      for(const [index,p] of positions.entries()){
        nodes.setXYZ(i,p.x,p.y,p.z); colors.setXYZ(i,color.r,color.g,color.b); radius.setX(i,figure.points[index][3]?19:15); i++;
        if(index) for(const v of [positions[index-1],p]){line.setXYZ(j,v.x,v.y,v.z);lineColors.setXYZ(j,color.r,color.g,color.b);j++;}
      }
    }
    this.lines.geometry.setDrawRange(0,j); this.waveGeometry.setDrawRange(0,i);
    for(const a of [nodes,colors,radius,line,lineColors])a.needsUpdate=true;
  }
  update(now: number,width:number,height:number,dpr:number,reduced:boolean) {
    const aspect=width/height;
    if(aspect!==this.aspect)this.layout(aspect);
    const elapsed=this.start===undefined?0:Math.max(0,now-this.start);
    if (this.start !== undefined && (reduced || elapsed >= PASSAGE_END)) this.final = true;
    const awakening = this.final ? 1 : smooth(elapsed / AWAKEN_END);
    const transmission = this.final ? 1 : THREE.MathUtils.clamp((elapsed - AWAKEN_END) / (LIGHTS_END - AWAKEN_END), 0, 1);
    const convergence = this.final ? 1 : THREE.MathUtils.clamp((elapsed - LIGHTS_END) / (CONVERGENCE_END - LIGHTS_END), 0, 1);
    const g = this.final ? 1 : smooth(convergence) * .82 + awakening * .10 + transmission * .08;
    const t = this.final ? 1 : THREE.MathUtils.clamp((elapsed - CONVERGENCE_END) / (PASSAGE_END - CONVERGENCE_END), 0, 1);
    const a = this.final ? 1 : smooth((t - .60) / .40);
    this.phase = this.final ? "intelligence" : this.start === undefined ? "observation" : elapsed < AWAKEN_END ? "awakening" : elapsed < LIGHTS_END ? "seven-lights" : elapsed < CONVERGENCE_END ? "convergence" : "passage";
    this.sevenLights.update(awakening, transmission, convergence, aspect, dpr, elapsed);
    this.camera.position.set(0,0,16-13*smooth(t)); this.camera.lookAt(0,0,0);
    this.field.scale.setScalar(1-.97*g); this.field.rotation.z=.16*g;
    this.field.visible=!this.final&&t<.25;
    this.stars.visible=!this.final&&t<.85;
    this.core.visible=!this.final&&t<.85;
    const fade=1-smooth(t/.8);
    this.starMaterial.uniforms.pixelRatio.value=dpr; this.starMaterial.uniforms.opacity.value=.8*fade;
    this.waveMaterial.uniforms.pixelRatio.value=dpr;this.waveMaterial.uniforms.warmth.value=g;
    this.waveMaterial.uniforms.opacity.value=(1-smooth(t/.25))*(1-.43*awakening);
    this.lineMaterial.color.setRGB(1,1,1).lerp(GOLD,g*.6);this.lineMaterial.opacity=.68*(1-smooth(t/.25))*(1-.48*awakening);
    this.core.scale.setScalar((aspect<.85?.74:1)*(1+awakening*.12+g*.50+t*1.8));
    this.coreMaterial.uniforms.strength.value=g;this.coreMaterial.uniforms.opacity.value=fade;
    this.skyMaterial.uniforms.gather.value=g;
    this.skyMaterial.uniforms.travel.value=t;this.skyMaterial.uniforms.arrival.value=a;this.skyMaterial.uniforms.aspect.value=aspect;
    return {phase:this.phase,moving:this.start!==undefined&&!this.final};
  }
  get inspection(){return {phase:this.phase,particles:442,sevenLights:this.sevenLights.inspection,transitioning:this.start!==undefined&&!this.final};}
  dispose(){this.sevenLights.dispose();this.scene.traverse(o=>{const mesh=o as THREE.Mesh;mesh.geometry?.dispose();(mesh.material as THREE.Material|undefined)?.dispose();});this.scene.clear();}
}
