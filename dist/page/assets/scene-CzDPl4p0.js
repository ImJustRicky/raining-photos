import{B as a,Ct as s,D as g,E as rt,It as i,J as e,Lt as o,Nt as t,Rt as c,St as l,T as u,Vt as d,X as f,Y as p,Z as m,_ as h,_t as n,a as _,b,bt as T,ct as v,d as x,f as S,ft as ee,p as C,rt as w,u as te,ut as ne,w as re,wt as ie,xt as ae,y,zt as oe}from"./BufferGeometryUtils-D7m8HpWM.js";import{C as se,S as ce,_ as le,b as ue,c as E,d as D,f as de,g as O,m as et,o as tt,p as nt,s as k,u as A,v as r,w as j,x as it,y as M}from"./quality-DSVA5XW2.js";var at=E,ot={volts:3,inside:1.7},N={k:.0045,coil:13,mass:120,dry:.035*at,start:.07},P={stiff:.9*E,calm:900,grip:.62*E},F={mass:4300,dry:.09*at,wet:900},I=47.625/j.capstan.r*r,st=3.4*at,L=Math.PI*j.gears.module,ct={stiff:1.9*E,calm:900,play:.05},lt=class{volts=ot.volts;amperes=0;motor={at:0,speed:0};wheel={at:0,speed:0};stretch=0;pull=0;belt=0;jumps=0;on=!1;sum=0;tooth=NaN;step(e,t,n){let{motor:r,wheel:i}=this;this.on=e;let a=N.k*r.speed,o=0;if(e){let e=I-r.speed,n=a+N.start*N.coil;o=t?9:D(a+.012*e+this.sum,0,n),!t&&o<n&&(this.sum=D(this.sum+e*k*.05,0,2))}else this.sum=0;let s=(ot.volts-a)/(N.coil+ot.inside);this.amperes=e?D((o-a)/N.coil,0,Math.max(0,s)):0,this.volts=ot.volts-this.amperes*ot.inside-(e?.02:0);let c=1+j.motor.wobble*Math.sin(r.at),l=1+7e-4*Math.sin(this.belt/208*2*Math.PI),u=(j.motor.pulley+j.belt.thick/2)*c*l,d=j.flywheel.groove+j.belt.thick/2,f=r.speed*u-i.speed*d;this.stretch+=f*k,this.belt+=i.speed*d*k,this.pull=P.stiff*this.stretch+P.calm*f,Math.abs(this.pull)>P.grip&&(this.pull=D(this.pull,-P.grip,P.grip),this.stretch=this.pull/P.stiff);let p=this.amperes*N.k*1e3*at-this.pull*u;r.speed+=p/N.mass*k,r.speed+=de(r.speed,N.mass,N.dry)/N.mass*k,r.at+=r.speed*k;let m=this.pull*d-n;i.speed+=m/F.mass*k,i.speed+=de(i.speed,F.mass,F.dry)/F.mass*k,i.speed/=1+F.wet/F.mass*k,i.at+=i.speed*k}skin(){let{r:e,wobble:t}=j.capstan;return this.wheel.speed*(e+t*Math.sin(this.wheel.at))}clutch(e,t,n,r){let i=this.wheel.speed*ue-e,a=st*r;return D(i*t/k-n,-a,a)}teeth(e,t,n){if(n<=0)return this.tooth=NaN,0;let r=j.gears.wind,i=this.wheel.at*ce*r-e,a=Math.round(i/L);a!==this.tooth&&(Number.isNaN(this.tooth)||this.jumps++,this.tooth=a);let o=i-a*L,s=Math.max(0,Math.abs(o)-ct.play)*Math.sign(o);return s?n*(ct.stiff*s+ct.calm*(this.wheel.speed*ce*r-t)):0}},R=j.keys.names,ut=j.keys.travel,dt=1.4,en=3.4,tn={from:1.9,to:3.3},nn=6*E,z=.4*M,rn=j.lid.open*M,an=9,on=Math.PI/3,sn=7*M,B=E,cn={supply:420,take:190};function ln(e){let t=e/190,n=j.body.depth-j.back.split;return 46*Math.sin(Math.PI*Math.sqrt(t))-n*t*t}var V=e=>{let t=D(e,.5,189.5);return ln(t+.5)-ln(t-.5)},un=()=>{};function dn(e){let t=tn.to-tn.from,n=D((e-tn.from)/t,0,1);return[n*1.5,n>0&&n<1?1.5/t:0]}var er=class{steps=0;drive=new lt;keys=Object.fromEntries(R.map(e=>[e,new A(e,{mass:3,low:0,high:ut,dry:.05*E,wet:700,bounce:.15})]));caught={eject:!1,rewind:!1,play:!1,forward:!1,stop:!1};bar=new A(`bar`,{mass:4,low:0,high:2.2,dry:.04*E,wet:900});plate=new A(`plate`,{mass:14,low:0,high:j.plate.travel,dry:.1*E,wet:3500,bounce:.1});arm=new A(`arm`,{mass:6,low:-1,high:1,dry:0,wet:900,bounce:.1},0);feeler=0;catch=new A(`catch`,{mass:1.5,low:0,high:1.8,dry:.03*E,wet:300});lid=new A(`lid`,{mass:66e3,low:0,high:rn,dry:1.2*B,wet:21*B,bounce:.12,stiff:.014});rail=new A(`rail`,{mass:40,low:0,high:68,dry:.05*E,wet:260,bounce:.12,stiff:.004});volume=new A(`volume`,{mass:90,low:0,high:j.volume.sweep*M,dry:2.5*B,wet:5e3},.62*j.volume.sweep*M);plug=new A(`plug`,{mass:4,low:0,high:j.jack.long,dry:.5*E,wet:900},j.jack.long);reset=new A(`reset`,{mass:1.5,low:0,high:j.counter.reset.travel,dry:.03*E,wet:400});screws=j.screws.at.map(()=>new A(`screw`,{mass:40,low:0,high:(j.screws.long+.4)/j.screws.pitch*2*Math.PI,dry:5*B,wet:9e3,bounce:0}));aside=j.screws.at.map(()=>new A(`aside`,{mass:.5,low:0,high:0,dry:200,wet:6,stiff:.05}));cover=new A(`cover`,{mass:18,low:0,high:0,dry:.05*E,wet:900,bounce:.1,stiff:.002});spindles={supply:{at:0,speed:0},take:{at:0,speed:0}};drums=[0,0,0];spins=[0,0,0];count=0;reels=null;held=!1;facing={over:!1,upside:!1};down={y:0,z:-1};knocks=[];get now(){return this.steps*k}get time(){return this.reels?.time??0}get loaded(){return this.held&&!this.facing.upside&&this.rail.at<.6&&this.lid.at<3*M}get touch(){return this.loaded?D((this.plate.at-j.plate.touch)/1.1,0,1):0}get plugged(){return this.plug.at>j.jack.long-1.2}get loud(){return this.volume.at/this.volume.high}get running(){return this.drive.on}get down_(){return R.find(e=>this.caught[e])??null}load(e,t=this.facing,n=68){if(this.reels=e,this.facing=t,this.held=!!e,this.rail.at=e?n:68,this.rail.speed=0,e)for(let t of[`supply`,`take`])e[t].rib=Math.round((this.spindles[t].at-e[t].at)/on)}knock=(e,t)=>{this.knocks.length<200&&this.knocks.push({at:this.now,what:e,hard:t})};step(){this.steps++,this.pushKeys(),this.movePlate(),this.turn(),this.moveLid(),this.moveRest()}run(e){for(let t=Math.round(e/k);t>0;t--)this.step()}pushKeys(){let{keys:e,bar:t,caught:n}=this;t.force-=.45*E+.5*E*t.at;for(let r of R){let i=e[r];i.force-=(.8+.22*i.at)*E;let a=(i.at-2.5)/.32;if(i.force-=.9*E*Math.exp(-a*a),r===`eject`)i.high=this.plate.at>.8||n.play?1.1:ut;else{if(r!==`stop`&&i.at>en)!n[r]&&t.at<dt*.5&&(n[r]=!0,this.knock(`latch`,60));else if(!n[r]){let[e,n]=dn(i.at),r=e-t.at;r>0&&(t.force+=nn*r,i.force-=nn*r*n)}n[r]&&(t.at>1.25?(n[r]=!1,this.knock(`free`,60)):i.at<en&&(i.force+=nn*(en-i.at)-4e3*i.speed))}}}movePlate(){let{keys:e,plate:t,arm:n,drive:r}=this,i=D((e.play.at-.8)/2,0,1)*(j.plate.travel+.9),[a,o]=[e.rewind.at,e.forward.at],s=D((Math.max(a,o)-.7)/.9,0,1),c=j.plate.travel-s*j.plate.cue;t.force-=(.5+.1*t.at)*E,t.force+=D((i-t.at)*3*E,0,4.5*E),t.at>c&&(t.force-=(t.at-c)*9*E),e.play.at>.9&&(e.play.force-=D((i-t.at)*.12*E,0,.5*E)),n.force+=(D((o-.9)/1.1,0,1)-D((a-.9)/1.1,0,1)-n.at)*.9*E;let l=this.loaded&&this.reels?this.reels.pulls[0]:0,u=D((l/E-.11)/.07,0,1);if(this.feeler+=(u-this.feeler)*k*(u>this.feeler?13:3),this.feeler>.62&&r.wheel.speed>3){let e=2*Math.max(0,Math.sin(r.wheel.at))-this.bar.at;e>0&&(this.bar.force+=nn*e)}}turn(){let{drive:e,spindles:t,keys:n,arm:r,reels:i}=this,a=Math.max(n.play.at,n.rewind.at,n.forward.at),o=a>1.6;o!==e.on&&this.knock(o?`on`:`off`,20);let s=Math.abs(r.at)>.5,{gears:c}=j,{supply:l,take:u}=t,d=D((Math.abs(r.at)-.6)/.4,0,1),[f,p]=[0,0],m=0;if(r.at>0){let t=e.teeth(u.at*c.reel,u.speed*c.reel,d);p+=t*c.reel,m+=t*c.wind*ce}else{let t=e.teeth(-l.at*c.reel,-l.speed*c.reel,d);f-=t*c.reel,m+=t*c.wind*ce}let h=D((1.3-a)/.6,0,1)*7*B;if(f+=de(l.speed,cn.supply,.3*B+h),p+=de(u.speed,cn.take,.12*B+h),i&&this.held){let t=this.loaded?1:!this.facing.upside&&this.rail.at<.6?D((9*M-this.lid.at)/(6*M),0,1):0,n=(e,n)=>{if(!t)return 0;let r=n.at-e.at;t<1&&(e.rib=Math.round(r/on));let i=r-on*e.rib,a=Math.max(0,Math.abs(i)-sn*t)*Math.sign(i);if(!a)return 0;let o=(t<1?1:60)*B;return D(o*a+9e3*t*(n.speed-e.speed),-25*B,25*B)},r=n(i.supply,l),a=n(i.take,u);f-=r,p-=a;let o=this.loaded?this.plate.at:0,s=this.loaded?D((this.plate.at-(j.plate.travel-j.pinch.press))/.3,0,1):0;m+=i.step(r,a,e.skin(),o,s,this.touch)}let g=D((this.plate.at-4.9)/.5,0,1),_=e.clutch(u.speed,cn.take,p,g);p+=_,m+=_*ue,l.speed+=f/cn.supply*k,u.speed+=p/cn.take*k,l.at+=l.speed*k,u.at+=u.speed*k;let b=e.jumps;e.step(o,s,m),e.jumps!==b&&d>.9&&this.knock(`tooth`,20),this.countOn(u.speed*k)}countOn(e){let{spindle:t,pulley:n,worm:r}=j.counter,{reset:i,drums:a,spins:o}=this;if(i.force-=(.5+.3*i.at)*E,i.at>.8){this.count=0;for(let e=0;e<3;e++){let t=a[e]-Math.round(a[e]);o[e]+=(-t*9e3-o[e]*110)*k,a[e]+=o[e]*k}return}if(i.at>.2)return;this.count+=e/(2*Math.PI)*(t/n.r)*(10/r),this.count=(this.count%1e3+1e3)%1e3;let s=this.count;for(let e=0;e<3;e++)a[e]=s/10,o[e]=0,s=Math.floor(s/10)+Math.max(0,s%10-9)}moveLid(){let{lid:e,rail:t,keys:n,down:r}=this,i=this.catch;i.force-=(.6+.3*i.at)*E;let a=D((n.eject.at-2)/1.6,0,1)*1.7;a>i.at&&(i.force+=(a-i.at)*nn);let o=3.2*M;if(e.at<o&&e.at>2.2*z){let t=1.2*D((o-e.at)/(o-2*z),0,1);t>i.at&&(i.force+=(t-i.at)*nn,e.force+=.18*E*j.lid.high)}let s=i.at<.7&&e.at<=z*2.2,c=e.high,l=r.z>.1?0:rn;e.high=s?z:Math.max(l,Math.min(e.at,z)),l&&!s&&(e.high=l),s&&c>z&&this.knock(`shut`,80),!s&&c===z&&e.high>z&&this.knock(`open`,60);let u=this.held?(this.facing.upside?an:0)+t.at:0;e.low=u>1?D(u*1.4,6,30)*M:0,e.low>e.at&&(e.low=Math.max(0,e.at-.001));let d=(34+(this.held?42:0))*tt*33*(r.z*Math.cos(e.at)+r.y*Math.sin(e.at));if(e.force+=d+(52-9*e.at)*B,e.step(this.knock),!this.held)return;let f=38*tt*(r.z*Math.sin(e.at)-r.y*Math.cos(e.at));t.force+=f,t.low=this.facing.upside?an:0,t.high=e.at<4*M?Math.max(t.at,.3):68,t.at<2.5&&(t.force-=.35*E*Math.sin(t.at/2.5*Math.PI)),t.step(this.knock)}moveRest(){for(let e of R)this.keys[e].step(this.knock);this.bar.step(this.knock),this.plate.step(this.knock),this.arm.step(this.knock),this.catch.step(this.knock),this.reset.step(this.knock),this.volume.step(this.knock);let{plug:e,cover:t,screws:n,down:r}=this,i=j.jack.long-e.at;i<1.6&&(e.force+=2.4*E*Math.sin(i/1.6*Math.PI)),e.step(this.knock);let a=!0;n.forEach((e,n)=>{let r=this.aside[n];e.step(this.knock),r.high=+(e.at>e.high-.4),e.low=r.at>.02?e.high:0,r.low=+(t.at>.5),r.step(un),r.at<.98&&(a=!1)}),t.high=a?190:0,t.force-=18*tt*V(t.at)*Math.max(0,r.z),t.step(this.knock)}swing(){let[e,t]=[se(le.back),se(le.forward)],n=(e+t)/2;return this.arm.at>0?n+(t-n)*this.arm.at:n+(n-e)*this.arm.at}hold(e,t){e.hand=t}},H={about:`The photographer's lights, millimetres in the floor's own measures: x right, y away from the camera, z up. Power is brightness of the surface.`,exposure:.7,white:1.25,floor:.86,pool:{bright:1.6,dark:.5,wide:380},world:{top:.14,side:.34,band:.95,at:.34,wide:.2,turn:.9},lights:[{name:`over`,at:[-150,330,540],to:[0,30,0],size:[460,240],power:5.6,color:`#fffaf3`,fade:.8},{name:`left`,at:[-600,60,300],to:[0,0,0],size:[160,460],power:7.5,color:`#ffffff`,fade:.5},{name:`right`,at:[640,120,220],to:[0,0,10],size:[90,460],power:4.2,color:`#f3f7ff`,fade:.4},{name:`front`,at:[120,-660,330],to:[0,0,0],size:[620,90],power:2.6,color:`#ffffff`,fade:.6},{name:`card`,at:[-60,-470,400],to:[-10,10,40],size:[330,230],power:2.3,color:`#fffdf8`,fade:.85}]},tr=([e,t,n])=>new c(e,n,-t),U=H.lights.map(e=>{let t=tr(e.at),n=tr(e.to).sub(t).normalize(),r=new c(0,1,0);r.addScaledVector(n,-r.dot(n)).normalize();let i=new c().crossVectors(n,r),a=new h(e.color).multiplyScalar(e.power),[s,l]=e.size;return{at:t,side:i,up:r,way:n,half:new o(s/2,l/2),color:a,fade:e.fade}}),nr=e=>{let t=Math.min(1,Math.max(0,e));return t*t*(3-2*t)};function rr(e,t){let{world:n}=H;if(e.y<0)return t.setScalar(ir);let r=(e.y-n.at)/n.wide,i=e.x*e.x+e.z*e.z||1,a=(e.x*e.x-e.z*e.z)*Math.cos(n.turn)+2*e.x*e.z*Math.sin(n.turn);t.setScalar(n.side+(n.top-n.side)*nr(e.y/.9)+n.band*Math.exp(-r*r)*(.55+.45*a/i));for(let n of U){if(-e.dot(n.way)<=0)continue;let r=n.at.dot(n.way)/e.dot(n.way),i=e.clone().multiplyScalar(r).sub(n.at),a=i.dot(n.side)/n.half.x,o=i.dot(n.up)/n.half.y;if(Math.abs(a)>1||Math.abs(o)>1)continue;let s=Math.hypot(a,o)/2;t.copy(n.color).multiplyScalar(1-n.fade*nr((s-.12)/.5))}return t}var ir=0,ar=(e,t)=>{let n=1-(2*e+1)/t,r=Math.sqrt(1-n*n),i=e*2.399963;return new c(Math.cos(i)*r,n,Math.sin(i)*r)};ir=function(){let e=0,t=new h;for(let n=0;n<1e4;n++){let r=ar(n,2e4);rr(r,t),e+=t.g*r.y}return e*4*H.floor/2e4}();var or={boxAt:{value:U.map(({at:e})=>e)},boxSide:{value:U.map(({side:e})=>e)},boxUp:{value:U.map(({up:e})=>e)},boxWay:{value:U.map(({way:e})=>e)},boxLook:{value:U.map(({half:e,fade:t})=>new oe(e.x,e.y,t,0))},boxColor:{value:U.map(({color:e})=>e)},spread:{value:function(){let e=Array.from({length:9},()=>new c),t=24e3,n=new h;for(let r=0;r<t;r++){let{x:i,y:a,z:o}=ar(r,t);rr(new c(i,a,o),n),[.282095,.488603*a,.488603*o,.488603*i,1.092548*i*a,1.092548*a*o,.315392*(3*o*o-1),1.092548*i*o,.546274*(i*i-a*a)].forEach((r,i)=>{e[i].x+=n.r*r*4*Math.PI/t,e[i].y+=n.g*r*4*Math.PI/t,e[i].z+=n.b*r*4*Math.PI/t})}return e}()}},sr=`
#define BOXES ${U.length}
uniform vec3 boxAt[BOXES], boxSide[BOXES], boxUp[BOXES], boxWay[BOXES], boxColor[BOXES];
uniform vec4 boxLook[BOXES];
uniform vec3 spread[9];
/** The player's middle and half its size on the floor, for its own shade. */
uniform vec4 shade;
uniform vec2 shadeTurn;

float floorShade(vec2 p, float blur) {
  vec2 q = p - shade.xy;
  q = vec2(q.x * shadeTurn.x - q.y * shadeTurn.y, q.x * shadeTurn.y + q.y * shadeTurn.x);
  vec2 d = abs(q) - shade.zw;
  float far = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
  return 1. - .82 * exp(-max(far, 0.) / (9. + blur * 60.));
}
/** What is seen from a place in a direction. Rough mirrors see it blurred. */
vec3 studio(vec3 p, vec3 way, float blur) {
  float band = (way.y - ${H.world.at.toFixed(3)}) / (${H.world.wide.toFixed(3)} + blur * .5);
  vec2 turn = way.xz / max(length(way.xz), 1e-3);
  float side = (turn.x * turn.x - turn.y * turn.y) * ${Math.cos(H.world.turn).toFixed(4)} + 2. * turn.x * turn.y * ${Math.sin(H.world.turn).toFixed(4)};
  vec3 c = vec3(mix(${H.world.side.toFixed(3)}, ${H.world.top.toFixed(3)}, smoothstep(0., .9, way.y))
    + ${H.world.band.toFixed(3)} * exp(-band * band) * (.55 + .45 * side));
  for (int i = 0; i < BOXES; i++) {
    float facing = dot(way, boxWay[i]);
    if (facing > -.02) continue;
    float t = dot(boxAt[i] - p, boxWay[i]) / facing;
    if (t <= 0.) continue;
    vec3 hit = p + way * t - boxAt[i];
    vec2 q = vec2(dot(hit, boxSide[i]), dot(hit, boxUp[i]));
    float soft = 1.5 + blur * t;
    vec2 edge = smoothstep(boxLook[i].xy + soft, boxLook[i].xy - soft, abs(q));
    float far = length(q / boxLook[i].xy) * .5;
    float glow = 1. - boxLook[i].z * smoothstep(.12, .62, far);
    c = mix(c, boxColor[i] * glow, edge.x * edge.y);
  }
  float under = smoothstep(blur * .5 + .003, -blur * .5 - .003, way.y);
  if (under > 0.) {
    vec2 hit = p.xz + way.xz * (max(p.y, 0.) / max(-way.y, .02));
    // The lamps make a pool of light on the table. Out of it, it is darker.
    float pool = ${H.pool.dark.toFixed(3)} + ${(H.pool.bright-H.pool.dark).toFixed(3)} * exp(-dot(hit, hit) / ${(H.pool.wide**2).toFixed(1)});
    c = mix(c, vec3(${ir.toFixed(4)}) * pool * floorShade(hit, blur), under);
  }
  return c;
}
/** All the light on a matt spot that faces this way, with nothing around it. */
vec3 allLight(vec3 n) {
  return max(vec3(0.),
    .886227 * spread[0]
    + 1.023328 * (spread[1] * n.y + spread[2] * n.z + spread[3] * n.x)
    + .858086 * (spread[4] * n.x * n.y + spread[5] * n.y * n.z + spread[7] * n.x * n.z)
    + .247708 * spread[6] * (3. * n.z * n.z - 1.)
    + .429043 * spread[8] * (n.x * n.x - n.y * n.y));
}
`,W={...or,shade:{value:new oe(0,0,56,45)},shadeTurn:{value:new o(1,0)},shadows:{value:null},lampWay:{value:Array.from({length:4},()=>new c(0,1,0))},lampColor:{value:Array.from({length:4},()=>new h(0))},lampSpace:{value:Array.from({length:4},()=>new p)},round:{value:0},stir:{value:0},grain:{value:.3},heights:{value:null},field:{value:new oe(0,0,80,200)},traces:{value:1},marks:{value:null},toPlayer:{value:new p},toPlayerTurn:{value:new e}},G=`
in vec2 uv1;
out vec3 vAt, vNormalW, vPart, vOwn;
out vec2 vTile, vAtlas;
uniform vec2 slide;
uniform mat4 toPlayer;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.);
  vAt = at.xyz;
  vPart = (toPlayer * at).xyz;
  vOwn = normal;
  vNormalW = mat3(modelMatrix) * normal;
  vTile = uv + slide;
  vAtlas = uv1;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,cr=`
#define LAMPS 4
uniform highp sampler2D shadows;
uniform vec3 lampWay[LAMPS], lampColor[LAMPS];
uniform mat4 lampSpace[LAMPS];
uniform float round_, grain, stir;

/** Chance too, but neighbours differ as much as they can. */
float even(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
/** How much of one lamp gets here: 0 behind something, 1 in the open. */
float open_(int i, vec3 at, vec3 n) {
  vec3 q = (lampSpace[i] * vec4(at + n * grain * (round_ > 0. ? 1.2 : 2.2), 1.)).xyz;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 1.;
  vec2 corner = vec2(i % 2, i / 2) * .5;
  vec2 texel = 1. / vec2(textureSize(shadows, 0));
  vec2 low = corner + texel, high = corner + .5 - texel, spot = corner + q.xy * .5;
  if (round_ > 0.) {
    vec2 off = (fract(vec2(even(gl_FragCoord.xy + 11.), even(gl_FragCoord.yx + 53.)) + round_ * vec2(.569840, .438579)) - .5) * 2.4;
    return step(q.z, texture(shadows, clamp(spot + off * texel, low, high)).r);
  }
  // The further away what stands in the light, the softer its shadow.
  float turn = 6.2831853 * fract(even(gl_FragCoord.xy) + stir);
  float found = 0., gap = 0.;
  for (int k = 0; k < 8; k++) {
    float a = turn + float(k) * 2.399963, r = sqrt((float(k) + .5) / 8.) * 9. / grain;
    float z = texture(shadows, clamp(spot + vec2(cos(a), sin(a)) * r * texel, low, high)).r;
    if (z < q.z - r * .00012 * grain) { found += 1.; gap += (q.z - z) * 1600.; }
  }
  if (found == 0.) return 1.;
  float wide = clamp(gap / found * .42 / grain, 1.4, 60.), sum = 0.;
  for (int k = 0; k < 16; k++) {
    float a = turn + float(k) * 2.399963, r = sqrt((float(k) + .5) / 16.) * wide;
    sum += step(q.z - r * .00012 * grain, texture(shadows, clamp(spot + vec2(cos(a), sin(a)) * r * texel, low, high)).r);
  }
  return sum / 16.;
}`,K=`
precision highp float;
precision highp int;
#define CHASSIS ${j.chassis.z.toFixed(2)}
in vec3 vAt, vNormalW, vPart, vOwn;
in vec2 vTile, vAtlas;
out vec4 color_;
uniform vec3 tint;
uniform float metal, rough, bump, often, worn, stretch, coat, soft, glass, glow;
uniform sampler2D fine, marks, print, baked;
uniform float hasFine, hasPrint, hasBaked, clear_, edge, dust, pores;
uniform vec3 through;
uniform mat3 toPlayerTurn;
${sr}
${cr}

/** The way u runs on the surface, so that fine lines lie as they should. */
mat3 frame(vec3 n, vec3 p, vec2 uv) {
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(dy, n), b = cross(n, dx);
  vec3 t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  float most = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-20));
  return mat3(t * most, s * most, n);
}
uniform highp sampler2D heights;
uniform vec4 field;
uniform float traces;
/** Whether a mirrored ray gets out, or meets a part beside it: 0 to 1. */
float free_(vec3 from, vec3 way, float start) {
  float far = .5 + start * .6;
  for (int k = 0; k < 14; k++) {
    vec3 p = from + way * far;
    vec2 q = (p.xz - field.xy) / field.z;
    // Down on the floor, or away over it.
    if (p.y < .1 || abs(q.x) > 1. || abs(q.y) > 1.) return 1.;
    // Nothing here is thicker than this, so one can look in below it.
    float over = (1. - texture(heights, vec2(q.x, -q.y) * .5 + .5).r) * field.w - p.y;
    if (over > .25 && over < 5. + far * .2) return 0.;
    far = far * 1.32 + .12;
  }
  return 1.;
}
/** The same for the quick picture: no yes or no, but how near it goes by. */
float gap_(vec3 from, vec3 way, float wide) {
  float far = .7, most = 0.;
  for (int k = 0; k < 14; k++) {
    vec3 p = from + way * far;
    vec2 q = (p.xz - field.xy) / field.z;
    if (p.y < .1 || abs(q.x) > 1. || abs(q.y) > 1.) break;
    float over = (1. - texture(heights, vec2(q.x, -q.y) * .5 + .5).r) * field.w - p.y;
    float soft = .4 + far * wide, deep = 5. + far * .2;
    most = max(most, smoothstep(-soft * .3, soft, over) * smoothstep(deep + soft, deep, over));
    far = far * 1.32 + .12;
  }
  return 1. - most;
}
const float FAN[4] = float[4](.0985, .298, .51, .76);
const float GAPS[4] = float[4](.45, .5, .75, 1.4);
/** A tiny mirror of a rough surface, picked by chance as often as it is seen. */
vec3 facet(vec3 v, vec2 a, vec2 u) {
  vec3 h = normalize(vec3(a * v.xy, v.z));
  float l = dot(h.xy, h.xy);
  vec3 t = l > 0. ? vec3(-h.y, h.x, 0.) / sqrt(l) : vec3(1., 0., 0.);
  vec3 b = cross(h, t);
  float r = sqrt(u.x), f = 6.2831853 * u.y;
  float x = r * cos(f), y = r * sin(f), s = .5 * (1. + h.z);
  y = (1. - s) * sqrt(max(0., 1. - x * x)) + s * y;
  vec3 m = x * t + y * b + sqrt(max(0., 1. - x * x - y * y)) * h;
  return normalize(vec3(a * m.xy, max(0., m.z)));
}

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
  vec3 flat_ = n;
  vec3 v = normalize(cameraPosition - vAt);
  mat3 lay = frame(n, vAt, vTile);
  vec3 used = texture(marks, vTile * .83 + vec2(.13, .37)).rgb;
  float r = rough + (used.r - .42) * .34 * worn;
  vec3 base = tint;
  float metal_ = metal;
  if (hasPrint > .5) {
    vec4 ink = texture(print, vAtlas);
    base = mix(base, ink.rgb, ink.a);
    // Ink on metal is no metal any more.
    metal_ *= 1. - ink.a;
    r = mix(r, .5, ink.a * metal);
  }
  // Straight from the back: how much of the room this spot sees.
  float ao = 1.;
  // The cover lies behind all that, or on the floor beside it.
  if (hasBaked > .5 && vPart.z > 1.7 && abs(vPart.x) < 56.) {
    vec3 deep = normalize((toPlayerTurn * n));
    float back = smoothstep(.3, .8, -deep.z);
    vec2 deepAt = texture(baked, vec2(vPart.x / 128. + .5, .5 - vPart.y / 96.)).rg;
    // The steel plate has a sheet of its own, as others stand before it.
    ao = mix(1., abs(vPart.z - CHASSIS) < .3 ? deepAt.g : deepAt.r, back);
  }
  if (hasFine > .5) {
    vec3 f = texture(fine, vTile * often).rgb;
    r += (f.b - .5) * .16;
    if (pores > 0.) {
      // Open foam: light threads, and dark holes between them. Where one
      // looks along it, only the threads show, and they catch the light.
      float thread = smoothstep(.36, .72, f.b);
      float along_ = 1. - clamp(dot(flat_, v), 0., 1.);
      base *= mix(1., mix(.42, 1.3, thread) * (1. + 1.1 * along_ * along_ * along_), pores);
    }
    vec3 m = normalize(vec3((f.rg * 2. - 1.) * bump, 1.));
    vec3 fresh = lay * m;
    if (dot(fresh, fresh) > .01) n = normalize(fresh);
    // Seen at a slant a bump may look away. It must not.
    n = normalize(n + v * max(0., .02 - dot(n, v)));
    // What is too fine for the picture makes the surface look rougher.
    float lost = length(fwidth(vTile)) * often * 180.;
    r = sqrt(clamp(r * r + bump * bump * .05 * clamp(lost, 0., 1.), 0., 1.));
  }
  base = mix(base, metal > .5 ? vec3(.95) : vec3(.5), used.g * (metal > .5 ? .2 : .13) * worn);
  base = mix(base, vec3(.55, .53, .5), used.b * .1 * worn);
  if (edge > 0.) {
    vec3 own = abs(normalize(vOwn));
    float rub = smoothstep(.985, .8, max(own.x, max(own.y, own.z))) * smoothstep(.3, .5, used.r) * edge;
    base = mix(base, metal > .5 ? vec3(.86, .85, .83) : vec3(.3), rub);
  }
  if (dust > 0.) {
    float lies = smoothstep(.45, .1, ao) * smoothstep(.3, .6, used.r) * .5 * dust * max(0., n.y);
    base = mix(base, vec3(.36, .33, .28), lies);
    metal_ *= 1. - lies * .7;
    r = mix(r, .9, lies);
  }
  r = clamp(r, .035, 1.);

  // The light that is spread out.
  vec3 wide = vec3(0.);
  vec3 wrapN = n;
  if (round_ > 0.) {
    for (int i = 0; i < LAMPS; i++) {
      float c = dot(n, lampWay[i]);
      if (through.r > 0.) {
        // Whatever is thinner than this lets some light come through.
        vec3 far = vAt + lampWay[i] * 1.5;
        wide += through * through * lampColor[i] * (.11 + .24 * max(0., -c)) * open_(i, far, vec3(0.));
      }
      float bent = soft > 0. ? max(0., (c + soft * .5) / (1. + soft * .5)) / (1. + soft * .5) : max(c, 0.);
      if (bent <= 0. || (dot(flat_, lampWay[i]) <= 0. && soft == 0.)) continue;
      vec3 l = lampColor[i] * bent;
      if (lampWay[i].y < 0.) l *= floorShade(vAt.xz - lampWay[i].xz / min(lampWay[i].y, -.05) * max(vAt.y, 0.), 0.);
      wide += l * open_(i, vAt, flat_);
    }
  } else {
    vec3 got = vec3(0.), all = vec3(1e-5);
    for (int i = 0; i < LAMPS; i++) {
      vec3 l = lampColor[i] * max(0., dot(n, lampWay[i]) * .7 + .3);
      all += l;
      got += l * open_(i, vAt, flat_);
    }
    wide = allLight(n) * mix(got / all, vec3(1.), .12) * mix(1., ao, .6);
    if (through.r > 0.) wide += through * through * allLight(-n) * .22 * ao;
  }
  // What comes back from the parts around it.
  wide += allLight(n) * (1. - ao) * .1 + .02;

  // What it mirrors.
  vec3 look = reflect(-v, n);
  float nv = clamp(dot(n, v), .001, 1.);
  vec3 f0 = mix(vec3(.035), base, metal_);
  vec3 gloss = vec3(0.);
  float out_ = 1.;
  vec3 up = f0;
  float flatness = sqrt(1. - .9 * stretch);
  vec2 a = max(vec2(r * r / flatness, r * r * flatness), vec2(.001));
  float most = max(a.x, a.y), least = min(a.x, a.y);
  mat3 tangent;
  tangent[2] = n;
  vec3 line = lay[0] - n * dot(lay[0], n);
  // Where the lines have no direction, any will do.
  if (!(dot(line, line) > 1e-6)) line = cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.));
  tangent[0] = normalize(line);
  tangent[1] = cross(n, tangent[0]);
  if (round_ > 0.) {
    vec3 vt = v * tangent;
    // Every point starts by chance, and then goes round evenly.
    vec2 u = vec2(hash(vec3(gl_FragCoord.xy, 3.)), hash(vec3(gl_FragCoord.yx, 5.)));
    u = fract(u + round_ * vec2(.754877, .569840));
    vec3 h = tangent * facet(vec3(vt.xy, max(vt.z, .01)), a, u);
    look = reflect(-v, h);
    float down = dot(look, n);
    float fr = pow(1. - clamp(dot(v, h), 0., 1.), 5.);
    up = f0 + (1. - f0) * fr;
    float g = down > 0. ? 2. * down / (down + sqrt(r * r * r * r + (1. - r * r * r * r) * down * down)) : 0.;
    gloss = studio(vAt, look, .015) * up * g;
    out_ = free_(vAt + flat_ * mix(1.1, .2, abs(flat_.y)), look, fract(hash(vec3(gl_FragCoord.yx, 11.)) + round_ * .6180340));
  } else {
    // The same mirrors, but always the same eight. They lie in a fan across
    // the brushed lines, each as blurred as it takes to meet the next one.
    vec3 vt = v * tangent;
    vt.z = max(vt.z, .01);
    float fan = a.x >= a.y ? 0. : .25;
    for (int i = 0; i < 8; i++) {
      float x = FAN[i / 2] * (i % 2 == 0 ? 1. : -1.);
      float y = sqrt(1. - x * x) * (i % 4 < 2 ? .42 : -.42);
      vec3 h = tangent * facet(vt, a, vec2(x * x + y * y, atan(y, x) / 6.2831853 + fan));
      vec3 to = reflect(-v, h);
      float down = dot(to, n);
      if (down <= 0.) continue;
      float g = 2. * down / (down + sqrt(r * r * r * r + (1. - r * r * r * r) * down * down));
      gloss += studio(vAt, to, .015 + most * GAPS[i / 2] + least * .5) * (f0 + (1. - f0) * pow(1. - clamp(dot(v, h), 0., 1.), 5.)) * g / 8.;
    }
    up = f0 + (max(vec3(1. - r), f0) - f0) * pow(1. - nv, 5.) * (1. - r * .7);
  }
  // Deep down it mirrors the dark walls around it, not the studio.
  float reach = clamp(pow(nv + ao, exp2(-10. * r - 1.)) - 1. + ao, 0., 1.);
  float lit = clamp(dot(wide, vec3(.333)) / max(dot(allLight(flat_), vec3(.333)), .01) * 1.5, 0., 1.);
  // Looking down a ray meets the lit tops of other parts, looking up their
  // dark undersides.
  vec3 met = allLight(vec3(0., 1., 0.)) * mix(.03, .075, smoothstep(.1, -.35, look.y)) * up;
  if (round_ > 0.) {
    gloss = mix(met, gloss * mix(1., reach, .3), out_);
    reach = mix(.05, reach, out_);
  } else {
    if (traces > 0.) {
      // The same with three rays, spread as wide as the surface is rough.
      out_ = 0.;
      for (int i = -1; i <= 1; i++) {
        vec3 h = normalize(flat_ + (tangent[0] * a.x + tangent[1] * a.y * .5) * float(i) * .8);
        out_ += gap_(vAt + flat_ * mix(1.1, .2, abs(flat_.y)), reflect(-v, h), .1 + most) / 3.;
      }
    }
    gloss = mix(met, gloss * mix(1., reach, traces > 0. ? .3 : 1.) * mix(.25, 1., lit), out_);
  }

  vec3 body = base * (1. - metal_) * wide / 3.14159265;
  vec3 sum = body * (1. - up * (1. - metal_)) + gloss;
  if (coat > 0.) {
    float fr = .04 + .96 * pow(1. - clamp(dot(flat_, v), 0., 1.), 5.);
    sum = mix(sum, studio(vAt, reflect(-v, flat_), .02), fr * coat * reach);
  }
  sum += tint * glow;
  // One number that is none would spoil this spot for good.
  if (!(dot(sum, vec3(1.)) < 1e4)) sum = tint * .3;
  color_ = vec4(max(sum, 0.), 1.);
  if (glass > 0.) {
    // Clear plastic: what it mirrors on top of what is behind it.
    float fr = .04 + .96 * pow(1. - clamp(dot(flat_, v), 0., 1.), 5.);
    vec3 mirror = studio(vAt, reflect(-v, flat_), .01 + used.r * .02) * fr * 1.15;
    float haze = used.g * .07 + max(0., used.r - .5) * .05 + used.b * .05;
    color_ = vec4(mirror + wide / 3.14159265 * haze * .5, clamp((1. - glass) * .7 + haze * .5 + fr + .05, 0., 1.));
  }
  if (clear_ < 1.) color_ *= clear_;
}`,lr=new t,q=new Map;function ur(e,t){let n=q.get(e);return n||(n=lr.load(`/player/${e}.webp`,t),n.wrapS=n.wrapT=ae,n.anisotropy=8,q.set(e,n)),n}function J(e,t={}){let n=et[e];if(!n)throw Error(`No look called ${e}`);W.marks.value??=ur(`marks`);let{round:r,...i}=W,a=new ie({glslVersion:u,vertexShader:G,fragmentShader:K,uniforms:{...i,round_:r,tint:{value:new h(t.color??n.color)},metal:{value:n.metal},rough:{value:n.rough},bump:{value:n.bump??0},often:{value:n.size??1},worn:{value:n.worn??0},stretch:{value:n.stretch??0},coat:{value:n.coat??0},soft:{value:n.soft??0},through:{value:new h(n.through??`#000`)},edge:{value:n.edge??0},dust:{value:n.dust??0},pores:{value:n.pores??0},glass:{value:n.glass??0},glow:{value:0},clear_:{value:1},fine:{value:n.fine?ur(n.fine):W.marks.value},hasFine:{value:+!!n.fine},print:{value:t.print??W.marks.value},hasPrint:{value:+!!t.print},baked:{value:t.baked??W.marks.value},hasBaked:{value:+!!t.baked},slide:{value:new o}}});return a.name=e,n.glass&&(a.transparent=!0,a.depthWrite=!1,a.blending=1,a.premultipliedAlpha=!0,a.side=2),a}var{gears:Y}=j,dr=-(j.body.width+16),ei=[`nylon`,`acetal`],ti=[`alu`,`frame`,`cellWrap`,`board`,`paper`],ni=[...`flywheel rotor idler clutch transfer arm wind counterPulley`.split(` `),...`zinc brass belt board felt canBlue cellWrap chip cloth discGreen grease ceramic bandDark bandRed paper nylon wireBlue wireRed wireBlack wireWhite`.split(` `).map(e=>`player-${e}`)];async function X(e){let{scene:t}=await new O().loadAsync(`/player/${e}.glb`);return t}async function ri(e,t){let n=await X(`player`),r=new rt;r.add(n),r.matrixAutoUpdate=!0;let i=ur(`prints`);i.colorSpace=l;let a=ur(`shade`),o=new Map,s=e=>(o.has(e)||o.set(e,J(e,{...!ei.includes(e)&&{baked:a},...ti.includes(e)&&{print:i}})),o.get(e)),c=e=>{let t=n.getObjectByName(e);if(!t)throw Error(`The model has no ${e}`);return t},u=[];n.traverse(e=>{e instanceof f&&u.push(e)});for(let e of u){let n=e.material.name;e.material=s(n),n===`clear`?e.renderOrder=5:t.cast(e)}let d=Object.fromEntries([`lid`,`cover`,`flywheel`,`rotor`,`idler`,`clutch`,`take`,`supply`,`transfer`,`arm`,`wind`,`plate`,`pinch`,`bar`,`catch`,`volume`,`reset`,`counterPulley`].map(e=>[e,c(e)])),p=R.map(e=>c(`key_${e}`)),m=[0,1,2].map(e=>c(`drum_${e}`)),h=j.screws.at.map((e,t)=>c(`screw_${t}`)),g=new Map;for(let e of[...Object.values(d),...p,...h])g.set(e,e.position.clone());let _=function(){let e=document.createElement(`canvas`);e.width=1280,e.height=128;let t=e.getContext(`2d`);t.fillStyle=`#17181a`,t.fillRect(0,0,1280,128),t.fillStyle=`#eceae2`,t.font=`640 92px "Schibsted Grotesk Variable", sans-serif`,t.textAlign=`center`,t.textBaseline=`middle`;for(let e=0;e<10;e++)t.save(),t.translate(e*128+64,66),t.rotate(-Math.PI/2),t.scale(.86,1),t.fillText(String(e),0,0),t.restore();let n=new C(e);return n.colorSpace=l,n.anisotropy=8,n}(),{drum:b,digit:T}=j.counter;for(let e of m){let n=new y(b+.02,b+.02,T,60,1,!0).rotateZ(-Math.PI/2);n.setAttribute(`uv1`,n.getAttribute(`uv`));let r=new f(n,J(`drum`,{print:_}));t.cast(r),e.add(r)}t.scene.add(r);let v=new f(new te(2.6,.94,.93),s(`white`));v.geometry.setAttribute(`uv1`,v.geometry.getAttribute(`uv`)),t.cast(v),r.add(v);let x=ni.map(e=>n.getObjectByName(e)).filter(e=>!!e),S=s(`lampOff`),ee=(e,t,n,r,i)=>{let a=Math.atan2(t.y-e.y,t.x-e.x);return a+Math.PI+(a-n)*r/i+Math.PI/i},w=e=>Math.round(2*e/Y.module);function ne(){let{machine:t}=e;r.position.copy(e.at),r.quaternion.copy(e.turn),r.updateMatrixWorld(),W.shade.value.set(e.at.x,e.at.z,j.body.width/2,44),W.shadeTurn.value.set(Math.cos(e.yaw.at),Math.sin(e.yaw.at));let{drive:n,spindles:i}=t,a=t.lid.at>.012||t.cover.at>.05||t.screws.some(e=>e.at>1);for(let e of x)e.visible=a;v.visible=a;let o=n.wheel.at;d.flywheel.rotation.z=o,d.rotor.rotation.z=n.motor.at;let s=ee(le.flywheel,le.idler,o,w(Y.pinion),w(Y.idlerBig));d.idler.rotation.z=s,d.clutch.rotation.z=ee(le.idler,it.take,s,w(Y.idlerSmall),w(Y.take)),d.take.rotation.z=i.take.at,d.supply.rotation.z=i.supply.at,d.transfer.rotation.z=ee(it.supply,le.transfer,i.supply.at,w(Y.reel),w(Y.transfer));let c=t.swing();d.arm.rotation.z=c,d.wind.rotation.z=Math.PI+Math.PI/w(Y.wind)+(c-o)*ce,d.counterPulley.rotation.z=i.take.at*j.counter.spindle/j.counter.pulley.r;let l=function(e){let{motor:t,capstan:n,flywheel:r,belt:i}=j,[a,o]=[r.groove+i.thick/2,t.pulley+i.thick/2],[s,c]=[t.x-n.x,t.y-n.y],l=Math.hypot(s,c),u=Math.atan2(c,s),d=Math.acos((a-o)/l),f=Math.sqrt(l*l-(a-o)**2),[p,m]=[a*(2*Math.PI-2*d),o*2*d],h=p+m+2*f,g=(e%h+h)%h,_=(e,t,n,r)=>({x:e+n*Math.cos(r),y:t+n*Math.sin(r),turn:r+Math.PI/2}),b=(e,t,n)=>({x:e.x+(t.x-e.x)*n,y:e.y+(t.y-e.y)*n,turn:e.turn}),T=e=>_(n.x,n.y,a,e),v=e=>_(t.x,t.y,o,e);return g<p?T(u+d+g/a):(g-=p)<f?b(T(u-d),v(u-d),g/f):(g-=f)<m?v(u-d+g/o):b(v(u+d),T(u+d),(g-m)/f)}(n.belt);v.position.set(l.x,l.y,j.belt.z),v.rotation.z=l.turn,R.forEach((e,n)=>p[n].position.y=t.keys[e].at),d.bar.position.x=g.get(d.bar).x+t.bar.at,d.plate.position.y=t.plate.at;let{plate:u,pinch:f}=j,_=Math.max(0,t.plate.at-(u.travel-f.press));d.pinch.position.y=g.get(d.pinch).y-_;let b=_>.05?t.reels?.past??0:re;re=b,d.pinch.rotation.z=-b/f.r,d.catch.position.y=g.get(d.catch).y+t.catch.at,d.lid.rotation.x=t.lid.at,d.volume.rotation.z=t.volume.at-2.2,d.reset.position.z=g.get(d.reset).z-t.reset.at,m.forEach((e,n)=>e.rotation.x=(t.drums[n]-.05)*2*Math.PI);let T=t.cover.at/190,C=Math.max(0,(T-.06)/.94);d.cover.position.set(dr*C*C*(3-2*C),0,-ln(t.cover.at)),h.forEach((e,n)=>{let{at:r}=t.screws[n],i=t.aside[n].at,a=g.get(e),o=r/(2*Math.PI)*j.screws.pitch,s=i*i*(3-2*i),c=[76+n%2*9+n*1.5,20-n*15];e.position.set(a.x+(c[0]-a.x)*s,a.y+(c[1]-a.y)*s,-o-26*Math.sin(Math.PI*s)+(j.body.depth-2+o)*s*s),e.rotation.set(0,s*(Math.PI/2+.16),r+s*n*1.9,`ZYX`)});let te=t.running?n.volts:0;S.uniforms.glow.value=te?9*Math.max(0,(te-1.75)/1.25)**3.2:0}let re=0;return ne(),{root:r,node:d,keys:p,drums:m,screws:h,mark:v,lamp:{mesh:c(`player-lampOff`),skin:S},update:ne,look:s,meshes:u}}var{span:ii,tall:ai}=j.phones,Z=[];for(let e=0;e<=28;e++){let t=Math.PI/2*(e/28);Z.push([ii/2*Math.sin(t)**.92,-62*(1-Math.cos(t))])}for(let e=1;e<=8;e++)Z.push([ii/2,-62-(ai-62)*e/8]);var Q=[0];for(let e=1;e<Z.length;e++){let[t,n]=[Z[e-1],Z[e]],r=ai+(t[1]+n[1])/2;Q.push(Q[e-1]+r*Math.hypot(n[0]-t[0],n[1]-t[1]))}var $=Q.at(-1);for(let e=0;e<Q.length;e++)Q[e]=Q[e]/$;function oi(e){let t=[{x:0,y:0,turn:0}];for(let n=1;n<Z.length;n++){let[r,i]=[Z[n-1],Z[n]],a=t[n-1],o=e*(Q[n-1]+Q[n])/2,[s,c]=[Math.cos(o),Math.sin(o)],[l,u]=[i[0]-r[0],i[1]-r[1]];t.push({x:a.x+l*s-u*c,y:a.y+l*c+u*s,turn:e*Q[n]})}return t}function si(e,t){let{geometry:n}=e;e.updateMatrix();let r=new c,i=(e,t)=>{let i=n.getAttribute(e),a=new Float32Array(i.count*3);for(let e=0;e<i.count;e++)t(r.fromBufferAttribute(i,e)).toArray(a,e*3);let o=new x(a,3);return n.setAttribute(e,o),o},a=i(`position`,t=>t.applyMatrix4(e.matrix)),o=i(`normal`,e=>e.normalize());e.position.set(0,0,0),e.scale.set(1,1,1);let s=a.count,l=new Float32Array(s*6);for(let e=0;e<s;e++){let[n,r]=[a.getX(e)*t,a.getY(e)],[i,s,c]=[1/0,0,0];for(let e=0;e+1<Z.length;e++){let[t,a]=[Z[e],Z[e+1]],[o,l]=[a[0]-t[0],a[1]-t[1]],u=((n-t[0])*o+(r-t[1])*l)/(o*o+l*l);e>0&&(u=Math.max(0,u)),e+2<Z.length&&(u=Math.min(1,u));let d=Math.hypot(n-t[0]-o*u,r-t[1]-l*u);d<i-1e-9&&([i,s,c]=[d,e,u])}let[u,d]=[Z[s],Z[s+1]];l.set([s,c,n-u[0]-(d[0]-u[0])*c,r-u[1]-(d[1]-u[1])*c,o.getX(e)*t,o.getY(e)],e*6)}return e=>{let r=oi(e);for(let e=0;e<s;e++){let n=e*6,[i,s]=[l[n],l[n+1]],[c,u]=[r[i],r[i+1]],d=c.turn+(u.turn-c.turn)*Math.max(0,Math.min(1,s)),[f,p]=[Math.cos(d),Math.sin(d)],[m,h]=[l[n+2],l[n+3]],[g,_]=[l[n+4],l[n+5]];a.setX(e,(c.x+(u.x-c.x)*s+m*f-h*p)*t),a.setY(e,c.y+(u.y-c.y)*s+m*p+h*f),o.setX(e,(g*f-_*p)*t),o.setY(e,g*p+_*f)}a.needsUpdate=o.needsUpdate=!0,n.computeBoundingSphere()}}function ci(e,t){let{x:n,y:r,turn:i}=oi(e).at(-1);return{at:new c(n*t,r,0),turn:i*t}}var li={light:{ratio:1.5,draft:1,shadow:1024,rounds:48,samples:2,traces:!1},medium:{ratio:1.75,draft:1.15,shadow:2048,rounds:96,samples:4,traces:!0},high:{ratio:2,draft:1.4,shadow:3072,rounds:144,samples:4,traces:!0}},ui=1024,di=16,ea=4,ta=`
out vec2 at;
void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }`,na=`
vec3 film(vec3 v) {
  v *= ${(H.exposure/.6).toFixed(5)};
  v = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * v;
  v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081);
  return mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * v;
}
vec3 show(vec3 v) {
  vec3 white = film(vec3(${H.white.toFixed(5)}));
  v = clamp(film(v) / white, 0., 1.);
  return mix(v * 12.92, 1.055 * pow(max(v, .0031308), vec3(1. / 2.4)) - .055, step(.0031308, v));
}`;function ra(e,t){let n=1,r=0;for(;e>0;e=Math.floor(e/t))n/=t,r+=e%t*n;return r}function ia(e,t){let n=t,r=new _({canvas:e,antialias:!1,alpha:!1,powerPreference:`high-performance`});r.autoClear=!1,r.info.autoReset=!1;let l=r.extensions.has(`EXT_color_buffer_float`),x=new s,S=new ne(24,1,20,4e3),C=()=>{for(let e of[0,1,2])S.layers.enable(e)};C();let{ratio:te,draft:ae,shadow:y,rounds:se,samples:ce,traces:le}=li[n];W.traces.value=+!!le;let ue=()=>{let e=new b(y,y);return{depth:e,into:new d(y,y,{depthTexture:e}),way:Array.from({length:4},()=>new c(0,1,0)),color:Array.from({length:4},()=>new h(0)),space:Array.from({length:4},()=>new p)}},[E,D]=[ue(),ue()];function de(e){W.shadows.value=e.depth,W.lampWay.value=e.way,W.lampColor.value=e.color,W.lampSpace.value=e.space}let O=new v(-1,1,1,-1,1,1600);O.layers.set(1);let et=new b(1024,1024),tt=new d(1024,1024,{depthTexture:et});W.heights.value=et;let nt=new v(-80,80,80,-80,0,200);nt.layers.set(1),nt.rotation.x=-Math.PI/2;let k=new m({colorWrite:!1}),A=function(e){let t=[],n=[],r=[],i=0;for(let e=0;e<24e3;e++){let a=ar(e,24e3),o=rr(a,new h);t.push(a),n.push(o),i+=(o.r+o.g+o.b)/3,r.push(i)}let a=i*4*Math.PI/24e3/e,o=[];for(let s=0;s<e;s++){let e=(s*.6180339887498949+.31)%1*i,[c,l]=[0,23999];for(;c<l;){let t=c+l>>1;r[t]<e?c=t+1:l=t}let u=n[c].clone();u.multiplyScalar(a*3/(u.r+u.g+u.b)),o.push({way:t[c],color:u})}return o}(ui),rt=new d(512,512,{type:g,depthBuffer:!1}),j={value:new c},it={value:1},M=new d(384*ea,384*ea,{format:T,type:i,depthBuffer:!1}),at={value:Array(di).fill(1)},ot=new f(new ee(9e3,9e3).rotateX(-Math.PI/2),new ie({glslVersion:u,uniforms:{...W,round_:W.round,onFloor:{value:rt.texture},reach:j,few:it},vertexShader:`out vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,fragmentShader:`
      precision highp float;
      precision highp int;
      in vec3 vAt;
      out vec4 color_;
      uniform sampler2D onFloor;
      uniform vec3 reach;
      uniform float few;
      ${sr}
      ${cr}
      void main() {
        float got = 0., all = 1e-5;
        vec3 at = vAt;
        if (round_ == 0.) {
          vec2 q = (vAt.xz - reach.xy) / reach.z * .5 + .5;
          vec2 sum = vec2(0.);
          for (int i = 0; i < 4; i++)
            sum += texture(onFloor, q + (vec2(i % 2, i / 2) * 2. - 1.) / 420.).rg;
          float part = sum.r / max(sum.g, 1e-5);
          part = mix(part, 1., .1 * few) * mix(1., floorShade(vAt.xz, .1), .35 * few);
          color_ = vec4(vec3(${H.white.toFixed(5)}) * part, 1.);
          return;
        }
        {
          // Away from the player its shadow is soft anyway, so a few
          // millimetres of chance spread out what so few lamps leave.
          vec2 q = abs(vAt.xz - shade.xy) - shade.zw;
          float far = length(max(q, 0.));
          float a = (even(gl_FragCoord.xy) + round_ * .618034) * 6.2832;
          float wide = sqrt(fract(even(gl_FragCoord.yx + 37.) + round_ * .754877));
          at.xz += vec2(cos(a), sin(a)) * min(7., far * .16) * wide;
        }
        for (int i = 0; i < LAMPS; i++) {
          float l = lampColor[i].g * max(0., lampWay[i].y);
          all += l;
          got += l * open_(i, at, vec3(0., 1., 0.));
        }
        float part = got / all;
        color_ = vec4(vec3(${H.white.toFixed(5)}) * part, 1.);
      }`}));x.add(ot);let N=l?re:g,P=(e={})=>new d(4,4,{type:g,magFilter:w,minFilter:w,depthBuffer:!1,...e}),F=P({depthBuffer:!0,samples:ce}),I=P({depthBuffer:!0,samples:ce,magFilter:a,minFilter:a}),st=P({depthBuffer:!0}),[L,ct,lt]=[1,2,3].map(()=>P({type:N})),[R,ut]=[1,2].map(()=>P({depthBuffer:!0,type:i}));I.depthTexture=new b(4,4);let[dt,en]=[1,2].map(()=>P({magFilter:a,minFilter:a})),tn=0,[nn,z]=[new p,new p],rn=new f(new ee(2,2)),an=new s;an.add(rn);let on=new v,sn=(e,t)=>new ie({glslVersion:u,vertexShader:ta,fragmentShader:e,uniforms:t,depthTest:!1,depthWrite:!1}),B=sn(`in vec2 at; out vec4 color_; uniform sampler2D was, fresh; uniform float part;
    void main() { color_ = mix(texture(was, at), texture(fresh, at), part); }`,{was:{value:null},fresh:{value:null},part:{value:1}}),cn=sn(`precision highp float;
    in vec2 at; out vec4 color_;
    uniform sampler2D fresh, was;
    uniform highp sampler2D depth;
    uniform mat4 back, before;
    uniform float part;
    // Bright spots count less, or one of them would light up a whole edge.
    vec3 low(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); }
    vec3 high(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), 1e-3); }
    void main() {
      vec2 texel = 1. / vec2(textureSize(fresh, 0));
      vec3 mid = low(texture(fresh, at).rgb), sum = vec3(0.), square = vec3(0.);
      float near = 1.;
      for (int i = 0; i < 9; i++) {
        vec2 q = at + vec2(i % 3 - 1, i / 3 - 1) * texel;
        vec3 c = low(texture(fresh, q).rgb);
        sum += c; square += c * c;
        float z = texture(depth, q).r;
        near = min(near, z);
      }
      // Where this spot was in the last picture, if only the eye has moved.
      vec4 p = back * vec4(vec3(at, near) * 2. - 1., 1.);
      vec4 old = before * vec4(p.xyz / p.w, 1.);
      vec2 q = old.xy / old.w * .5 + .5;
      sum /= 9.;
      vec3 wide = sqrt(max(square / 9. - sum * sum, 0.)) * 1.1 + .002;
      vec3 then = low(texture(was, q).rgb);
      vec3 kept = clamp(then, sum - wide, sum + wide);
      float k = part;
      if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) k = 1.;
      color_ = vec4(high(mix(kept, mid, k)), 1.);
    }`,{fresh:{value:I.texture},depth:{value:I.depthTexture},was:{value:null},back:{value:nn},before:{value:z},part:{value:1}}),ln=new oe(0,0,1,1),V=sn(`in vec2 at; out vec4 color_;
    uniform sampler2D quick, slow, kept, moving, moved;
    uniform float part, keeps, ghost;
    uniform vec4 piece;
    ${na}
    float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main() {
      vec3 a = texture(quick, (at - piece.xy) / piece.zw).rgb;
      vec3 low = a;
      if (keeps > 0.) low = mix(texture(kept, at).rgb, a, texture(moved, at).r);
      else if (ghost > 0.) low = mix(a, texture(kept, at).rgb, ghost);
      if (part > 0.) low = mix(low, mix(texture(slow, at).rgb, a, texture(moving, at).r), part);
      color_ = vec4(show(low) + (noise(gl_FragCoord.xy) - .5) / 255., 1.);
    }`,{quick:{value:null},slow:{value:null},kept:{value:null},moving:{value:null},moved:{value:null},part:{value:0},keeps:{value:0},ghost:{value:0},piece:{value:ln}}),un=new ie({glslVersion:u,uniforms:{...W,round_:{value:0},reach:j,only:{value:0}},vertexShader:ta,fragmentShader:`
    precision highp float;
    precision highp int;
    in vec2 at;
    out vec4 color_;
    uniform vec3 reach;
    uniform int only;
    ${cr}
    vec2 ring(int k, float n) {
      float a = float(k) * 2.399963;
      return vec2(cos(a), sin(a)) * sqrt((float(k) + .5) / n);
    }
    void main() {
      vec2 far = at * 2. - 1.;
      vec3 p = vec3(reach.x + far.x * reach.z, grain * 2.2, reach.y + far.y * reach.z);
      vec3 q = (lampSpace[only] * vec4(p, 1.)).xyz;
      vec2 corner = vec2(only % 2, only / 2) * .5, texel = 1. / vec2(textureSize(shadows, 0));
      vec2 low = corner + texel, high = corner + .5 - texel, spot = corner + q.xy * .5;
      float found = 0., gap = 0.;
      for (int k = 0; k < 20; k++) {
        vec2 off = ring(k, 20.) * 12. / grain;
        float z = texture(shadows, clamp(spot + off * texel, low, high)).r;
        if (z < q.z - length(off) * .00012 * grain) { found += 1.; gap += (q.z - z) * 1600.; }
      }
      float open = 1.;
      if (found > 0.) {
        float wide = clamp(gap / found * .55 / grain, 1.6, 60.);
        open = 0.;
        for (int k = 0; k < 48; k++) {
          vec2 off = ring(k, 48.) * wide;
          float z = texture(shadows, clamp(spot + off * texel, low, high)).r;
          open += smoothstep(-.0004, .0004, z - q.z + length(off) * .00012 * grain) / 48.;
        }
      }
      // Out to its rim it fades, so that nobody sees where it ends.
      open = mix(1., open, smoothstep(1., .85, max(abs(far.x), abs(far.y))));
      color_ = vec4(open);
    }`,depthTest:!1,depthWrite:!1}),dn=new ie({glslVersion:u,uniforms:{sheet:{value:M.texture},bright:at,one:{value:-1},part:{value:1}},vertexShader:ta,fragmentShader:`
    precision highp float;
    precision highp int;
    in vec2 at;
    out vec4 color_;
    uniform sampler2D sheet;
    uniform float bright[${di}], part;
    uniform int one;
    void main() {
      float got = 0., all = 0.;
      vec2 inside = clamp(at, .002, .998);
      for (int i = 0; i < ${di}; i++) {
        if (one >= 0 && i != one) continue;
        got += bright[i] * texture(sheet, (vec2(i % ${ea}, i / ${ea}) + inside) / ${ea}.).r;
        all += bright[i];
      }
      float n = one < 0 ? ${di}. : 1.;
      color_ = vec4(got / n, all / n, 0., part);
    }`,transparent:!0,depthTest:!1,depthWrite:!1}),er=(e,t)=>{rn.material=e,r.setRenderTarget(t),r.render(an,on)},tr=new m({color:`#fff`}),U=0,nr=0,ir=0,or=0,G=0,K=!1,lr=0,q=!1,ur=0,J={middle:new c(20,10,0),size:170},Y=new o;function dr(e,t,n){let{into:i,way:a,color:o,space:s}=e;W.grain.value=2*J.size/(y/2),x.overrideMaterial=k,a[t].copy(n.way),o[t].copy(n.color).multiplyScalar(ui/4),O.left=O.bottom=-J.size,O.right=O.top=J.size,O.position.copy(J.middle).addScaledVector(n.way,800),O.up.set(+(Math.abs(n.way.y)>.99),Math.abs(n.way.y)>.99?0:1,0),O.lookAt(J.middle),O.updateProjectionMatrix(),O.updateMatrixWorld(),s[t].set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(O.projectionMatrix).multiply(O.matrixWorldInverse);let c=y/2;i.viewport.set(t%2*c,Math.floor(t/2)*c,c,c),i.scissor.copy(i.viewport),i.scissorTest=!0,r.setRenderTarget(i),r.clear(!0,!0,!1),r.render(x,O),i.scissorTest=!1,i.viewport.set(0,0,y,y),x.overrideMaterial=null}let ei=0,ti=0,ni=!1,X=0;function ri(e,t,n){de(e),un.uniforms.only.value=t,at.value[n]=e.color[t].g*Math.max(0,e.way[t].y);let r=M.width/ea;M.viewport.set(n%ea*r,Math.floor(n/ea)*r,r,r),er(un,M),M.viewport.set(0,0,M.width,M.height)}let ii=e=>A[(3+e*5)%ui],ai=!1;function Z(){let{x:e,y:t}=W.shade.value;W.field.value.set(e,t,80,200),nt.position.set(e,200,t),nt.updateMatrixWorld(),x.overrideMaterial=k,r.setRenderTarget(tt),r.clear(!0,!0,!1),r.render(x,nt),x.overrideMaterial=null}function Q(e){r.setRenderTarget(e),r.setClearColor(new h(1,1,1).multiplyScalar(H.white),1),r.clear(),r.render(x,S)}let $={left:1,low:1,right:-1,high:-1},oi=new c;function si(e){if(e.visible){if(e instanceof f&&e.layers.isEnabled(2)){let{geometry:t,matrixWorld:n}=e;t.boundingSphere||t.computeBoundingSphere();let r=t.boundingSphere;oi.copy(r.center).applyMatrix4(n);let i=Math.min(r.radius*n.getMaxScaleOnAxis(),e.userData.shows??1/0),a=-oi.applyMatrix4(S.matrixWorldInverse).z-i;oi.applyMatrix4(S.projectionMatrix);let o=i*S.projectionMatrix.elements[5]/Math.max(1,a),s=o/S.aspect;$.left=Math.min($.left,oi.x-s),$.right=Math.max($.right,oi.x+s),$.low=Math.min($.low,oi.y-o),$.high=Math.max($.high,oi.y+o)}for(let t of e.children)si(t)}}function ci(){U++,W.round.value=U;let e=e=>{let t=e%1;return t<.5?Math.sqrt(2*t)-1:1-Math.sqrt(2-2*t)},[t,n]=[e(ra(U,2)),e(ra(U,3))];S.setViewOffset(Y.x,Y.y,t,n,Y.x,Y.y);for(let e=0;e<4;e++)dr(D,e,A[(U*4+e)%ui]);de(D),Q(st),S.clearViewOffset(),B.uniforms.was.value=L.texture,B.uniforms.fresh.value=st.texture,B.uniforms.part.value=1/U,er(B,ct),[L,ct]=[ct,L]}function ia(e){r.setRenderTarget(e),r.clearDepth(),S.layers.set(1),x.overrideMaterial=k,r.render(x,S),S.layers.set(2),x.overrideMaterial=tr,r.render(x,S),x.overrideMaterial=null,C()}function aa(){U=G=0,r.setRenderTarget(R),r.setClearColor(0,0),r.clear()}let oa=()=>Object.assign($,{left:1,low:1,right:-1,high:-1});function sa(e){r.info.reset();let t=performance.now(),i=Math.min(.05,(t-ur)/1e3);ur=t;let a=e===`works`,o=e===`all`||e===`view`;W.stir.value=!o&&(G>=1||K)?0:++ir*.618034%1,o?(G>=1&&([lt,L]=[L,lt]),(G>=1||K)&&(lr=1),K=q=!1,aa(),oa()):q&&G>=1?([lt,L]=[L,lt],[ut,R]=[R,ut],K=!0,q=!1,aa()):q&&G===0&&(q=!1,aa()),lr=Math.max(0,lr-i/.16);let s=G>=1||K;if(a&&(!s||++nr%3==0)&&(ia(R),K&&ia(ut)),e!==`nothing`||U===0&&!K){if(W.round.value=0,function(e){j.value.set(J.middle.x,J.middle.z,J.size);let{one:t,part:n}=dn.uniforms;if(!e&&ni){if(X<160){let e=X%4;dr(D,e,A[(X*7+40)%ui]);let r=X%di,i=at.value[r];ri(D,e,r),t.value=r,n.value=1/++X,er(dn,rt),at.value[r]=i,ai=!0}}else{let r=!ni||ai;ni=!0,ai=!1;for(let e=0;e<(r?4:1);e++)ei=(ei+1)%4,dr(E,ei,ii(ei)),ri(E,ei,ei),ei===0&&Z();let i=di-4;for(let t=0;t<(r?i:e);t++){ti=(ti+1)%i;let e=4+ti;dr(D,e%4,ii(e)),ri(D,e%4,e)}t.value=-1,n.value=1,X=di,er(dn,rt)}it.value=Math.max(0,.45*(1-(X-di)/60)),de(E)}(e===`view`?0:a?1:2),s)tn=0,function(e){si(x);let t=Math.max(0,Math.floor(($.left*.5+.5)*Y.x)-2),n=Math.max(0,Math.floor(($.low*.5+.5)*Y.y)-2),r=Math.min(Y.x,Math.ceil(($.right*.5+.5)*Y.x)+2),i=Math.min(Y.y,Math.ceil(($.high*.5+.5)*Y.y)+2);if(r<=t||i<=n)return!1;let a=Math.ceil((r-t)/64)*64,o=Math.ceil((i-n)/64)*64;return(e.width!==a||e.height!==o)&&e.setSize(a,o),S.setViewOffset(Y.x,Y.y,t,Y.y-n-o,a,o),ln.set(t/Y.x,n/Y.y,a/Y.x,o/Y.y),!0}(F)&&(Q(F),S.clearViewOffset(),V.uniforms.quick.value=F.texture);else{ln.set(0,0,1,1);let e=++or%8+1,{width:t,height:n}=I;S.setViewOffset(t,n,ra(e,2)-.5,ra(e,3)-.5,t,n),Q(I),S.clearViewOffset(),nn.multiplyMatrices(S.projectionMatrix,S.matrixWorldInverse).invert(),cn.uniforms.was.value=dt.texture,cn.uniforms.part.value=Math.max(.16,1/++tn),er(cn,en),z.copy(nn).invert(),[dt,en]=[en,dt],V.uniforms.quick.value=dt.texture}}if(e!==`all`&&e!==`view`){let e=n===`high`&&!a?2:1;for(let t=0;t<e&&U<se;t++)ci();U>=Math.min(26,se/2)&&G<1&&(G=Math.min(1,G+i/.5))===1&&(K=!1,oa())}Object.assign(V.uniforms.slow,{value:L.texture}),Object.assign(V.uniforms.kept,{value:lt.texture}),Object.assign(V.uniforms.moving,{value:R.texture}),Object.assign(V.uniforms.moved,{value:ut.texture}),V.uniforms.part.value=G*G*(3-2*G),V.uniforms.keeps.value=+!!K,V.uniforms.ghost.value=lr,er(V,null)}function ca(){aa(),oa(),K=q=ni=!1,lr=tn=0}function la(e,t){r.setPixelRatio(Math.min(devicePixelRatio,te)),r.setSize(e,t,!1),r.getDrawingBufferSize(Y);for(let e of[st,L,ct,lt,R,ut])e.setSize(Y.x,Y.y);let n=ae*Math.max(1,Math.sqrt(13e5/(e*t))),i=Math.min(1,n/r.getPixelRatio());for(let e of[I,dt,en])e.setSize(Math.round(Y.x*i),Math.round(Y.y*i));S.aspect=e/t,S.updateProjectionMatrix(),ca()}return{piece:ln,renderer:r,scene:x,camera:S,draw:sa,resize:la,reach:J,get done(){return U>=se&&G>=1&&!lr&&!q},again:ca,renew(){q=!0},choose:function(t){if(t!==n){n=t,{ratio:te,draft:ae,shadow:y,rounds:se,samples:ce,traces:le}=li[n],W.traces.value=+!!le,F.samples=I.samples=ce,F.dispose(),I.dispose();for(let{into:e}of[E,D])e.setSize(y,y);la(e.clientWidth,e.clientHeight)}},cost:function(){let e=r.getContext(),t=new Uint8Array(4),n=()=>e.readPixels(0,0,1,1,e.RGBA,e.UNSIGNED_BYTE,t),i=1/0;sa(`all`),n();for(let e=0;e<4;e++){let e=performance.now();for(let e=0;e<3;e++)sa(`all`);n(),i=Math.min(i,(performance.now()-e)/3)}return ca(),i},get level(){return n},cast(e,t=!1){e.layers.enable(1),t&&e.layers.enable(2)},moves(e){e.traverse(e=>e.layers.enable(2))},dispose(){for(let e of[F,I,st,L,ct,lt,R,ut,rt,M,dt,en,tt])e.dispose();for(let e of[E,D])e.into.dispose(),e.depth.dispose();et.dispose(),r.dispose(),r.forceContextLoss()}}}var aa=new c(1,0,0),oa=new c(0,1,0),sa=new c(0,0,1),ca=new n;function la(e,t,n){let r=[];e.traverse(e=>{e instanceof f&&r.push(e)});for(let e of r){let r=e.material.name;e.material=t(r),r===`clear`?e.renderOrder=4:n.cast(e)}return r}function ua(){let e=new Map;return t=>(e.has(t)||e.set(t,J(t)),e.get(t))}function da(e){let t=e.position.clone().setX(NaN),n=e.quaternion.clone(),r=e.scale.clone(),i=!1,a=()=>{for(let t=e;t;t=t.parent)if(!t.visible)return!1;return!0};return{it:e,moved(){let o=a();return o===i&&(!o||t.distanceToSquared(e.position)<1e-6&&n.angleTo(e.quaternion)<2e-4&&r.distanceToSquared(e.scale)<1e-6)?!1:(i=o,t.copy(e.position),n.copy(e.quaternion),r.copy(e.scale),!0)}}}async function eo(e,t,n=!1){let r=await X(n?`tape-small`:`tape`),i=J(`label`);la(r,t=>t===`label`?i:e(t),t);let a=new rt;a.add(r);let o=e=>r.getObjectByName(e),[s,c]=[o(`left`),o(`right`)],[u,d]=[o(`left_pack`),o(`right_pack`)],f=o(`strip`);for(let e of[s,c])e.traverse(e=>{e.userData.shows=14});let p=null;return{group:a,reels:[s,c,u,d],strip:f,wind(e,t,n,r){u.scale.set(e,e,1),d.scale.set(t,t,1),s.rotation.z=n,c.rotation.z=r},label(e){p?.dispose(),(p=e&&new C(e))&&(p.colorSpace=l,p.anisotropy=8),i.uniforms.print.value=p,i.uniforms.hasPrint.value=+!!p},dispose:()=>p?.dispose()}}async function to(e,t){let n=ua(),[r,i,a,o]=await Promise.all([ri(e,t),eo(n,t),X(`phones`),X(`ends`)]);t.scene.add(i.group);let s=function(e){let t=new x(new Float32Array(540),3),n=new x(new Float32Array(540),3),r=new x(new Float32Array(360),2),i=new S;i.setAttribute(`position`,t),i.setAttribute(`normal`,n),i.setAttribute(`uv`,r),i.setAttribute(`uv1`,r);let a=[];for(let e=0;e+1<90;e++){let t=e*2;a.push(t,t+1,t+2,t+1,t+3,t+2,t,t+2,t+1,t+1,t+2,t+3)}i.setIndex(a);let o=new f(i,e);o.frustumCulled=!1;let{z:s,tapeWide:c}=j.cassette,l=``;return{mesh:o,lay:function(e,a,o,u){let d=[e,a,o,u].map(e=>e.toFixed(2)).join();if(d===l)return!1;l=d;let f=[];for(let t of nt(e,a,o))if(t.kind===`line`){let[e,n]=t.from,[r,i]=t.to,a=Math.atan2(i-n,r-e),o=Math.sqrt(Math.max(0,u)*t.long)*.28,s=o>.05?8:1;for(let t=0;t<=s;t++){let c=t/s,l=o*Math.sin(Math.PI*c);f.push([e+(r-e)*c+Math.sin(a)*l,n+(i-n)*c-Math.cos(a)*l,Math.sin(a),-Math.cos(a)])}}else{let{bend:e,from:n,turn:r}=t,i=Math.max(2,Math.ceil(Math.abs(r)/.16));for(let t=0;t<=i;t++){let a=n+r*t/i,[o,s]=[Math.sin(a),-Math.cos(a)];f.push([e.x+e.way*e.r*o,e.y+e.way*e.r*s,o,s])}}return f.length=Math.min(f.length,90),f.forEach(([e,i,a,o],l)=>{for(let u of[0,1]){let d=l*2+u;t.setXYZ(d,e,i,s+(u-.5)*c),n.setXYZ(d,a,o,0),r.setXY(d,l*.05,u*.06)}}),i.setDrawRange(0,(f.length-1)*12),t.needsUpdate=n.needsUpdate=r.needsUpdate=!0,!0}}}(n(`tape`));t.cast(s.mesh),r.root.add(s.mesh),la(a,n,t),la(o,n,t),t.scene.add(a);let l=[0,1].map(e=>a.getObjectByName(`half_${e}`)),u=[0,1].map(e=>a.getObjectByName(`cup_${e}`)),d=[];l.forEach((e,t)=>{for(let n of e.children)n instanceof f&&d.push(si(n,t?1:-1))});let p=u.map(({position:e})=>e.z),m=0,h=o.getObjectByName(`plug`),g=o.getObjectByName(`split`);t.scene.add(h,g);let _=function(e,t){let{cord:n}=j.phones,r=e.lines.map((e,r)=>function(e,t,n){let r=(e-1)*5+1,i=new x(new Float32Array(r*9*3),3),a=new x(new Float32Array(r*9*3),3),o=new x(new Float32Array(r*9*2),2),s=[];for(let e=0;e<r;e++)for(let t=0;t<9;t++){if(o.setXY(e*9+t,e*.05,t*.01),e+1===r)continue;let[n,i]=[e*9+t,e*9+(t+1)%9];s.push(n,n+9,i,i,n+9,i+9)}let l=new S;l.setAttribute(`position`,i),l.setAttribute(`normal`,a),l.setAttribute(`uv`,o),l.setAttribute(`uv1`,o),l.setIndex(s);let u=new f(l,n);u.frustumCulled=!1;let[d,p,m,h]=[0,1,2,3].map(()=>new c);return{mesh:u,lay(n){for(let o=0;o<r;o++){let r=Math.min(e-2,Math.floor(o/5)),s=o/5-r,[c,l]=[n[r],n[r+1]],[u,f]=[n[r-1]??c,n[r+2]??l];for(let e of[`x`,`y`,`z`]){let[t,n,r,i]=[u[e],c[e],l[e],f[e]],[a,o,m]=[r-t,2*t-5*n+4*r-i,3*n-t-3*r+i];d[e]=n+.5*s*(a+s*(o+s*m)),p[e]=.5*(a+s*(2*o+s*3*m))}m.crossVectors(p,oa).normalize(),h.crossVectors(m,p).normalize();for(let e=0;e<9;e++){let n=e/9*2*Math.PI,[r,s]=[Math.sin(n),Math.cos(n)],[c,l,u]=[m.x*s+h.x*r,m.y*s+h.y*r,m.z*s+h.z*r];a.setXYZ(o*9+e,c,l,u),i.setXYZ(o*9+e,d.x+c*t,d.y+l*t,d.z+u*t)}}i.needsUpdate=a.needsUpdate=!0}}}(e.length,r?n*.82:n,t));return{meshes:r.map(({mesh:e})=>e),lay:()=>r.forEach((t,n)=>t.lay(e.lines[n].map(t=>e.points[t])))}}(e.cord,n(`cord`));for(let e of _.meshes)t.cast(e),t.scene.add(e);let b=new c,{node:T}=r,v=[...`flywheel rotor idler clutch take supply transfer arm wind plate pinch bar catch volume reset counterPulley`.split(` `).map(e=>T[e]),...r.keys,...r.drums,r.mark,...i.reels].map(da),ee=[r.root,T.lid,T.cover,...r.screws,i.group,a,...l,...u,h,g].map(da),C=new Map,w=-1,te=(e,t)=>e.traverse(e=>t?e.layers.enable(2):e.layers.disable(2));function ne(){{r.update();let{machine:t}=e;if(W.toPlayer.value.copy(r.root.matrixWorld).invert(),W.toPlayerTurn.value.setFromMatrix4(W.toPlayer.value),i.group.visible=!!e.tape,s.mesh.visible=!1,e.tape){let{reels:n}=e.tape,{at:r,turn:a}=e.tapeAt();i.group.position.copy(r),i.group.quaternion.copy(a);let[o,c]=[n.radius(n.left),n.radius(n.right)],{over:l}=t.facing;if(l?i.wind(c,o,-n.take.at,-n.supply.at):i.wind(o,c,n.supply.at,n.take.at),s.mesh.visible=t.loaded,i.strip.visible=!t.loaded,t.loaded){let e=t.plate.at,[r,i]=n.slack(e);s.lay(o,c,e,Math.max(0,r,i))}}if(a.position.copy(e.phones.at),a.quaternion.copy(e.phonesTurn()),Math.abs(e.band.at-m)>1e-4){m=e.band.at;for(let e of d)e(-m)}u.forEach((t,n)=>{let r=n?1:-1,{at:i,turn:a}=ci(-m,r);t.position.copy(i).setZ(p[n]),t.quaternion.setFromAxisAngle(sa,a).multiply(ca.setFromAxisAngle(oa,r*e.cups[n].at))});let{at:n,along:o}=e.plugAt();h.position.copy(n).addScaledVector(o,-17),h.quaternion.setFromUnitVectors(aa,o);let{points:c,lines:l}=e.cord,f=l[0].at(-1);b.subVectors(c[l[1][2]],c[l[0].at(-3)]),g.position.copy(c[f]),g.position.y=Math.max(2.9,g.position.y),g.quaternion.setFromUnitVectors(aa,b.normalize()),_.lay()}let n=e.cord.asleep?`nothing`:`all`;for(let e of ee)e.moved()&&(n=`all`);let o=performance.now(),c=e=>{n===`nothing`&&(n=`works`),C.set(e,o),te(e,!0)};for(let e of v)e.moved()&&c(e.it);let l=r.lamp.skin.uniforms.glow.value;Math.abs(l-w)>.03&&(w=l,c(r.lamp.mesh));let f=!1;for(let[e,t]of C)o-t>350&&(C.delete(e),te(e,!1),f=!0);return f&&t.renew(),n}return ne(),{body:r,tape:i,phones:a,cups:u,plug:h,split:g,cords:_,ribbon:s,look:n,update:ne}}export{ci as a,er as c,ia as i,to as n,W as o,eo as r,R as s,ua as t};