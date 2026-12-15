import {DataTexture, RGFormat, LinearFilter} from 'three'
import {field} from './field.js'
// Optional camera-dependent sheen for Three r180. Leaves the asset untouched.
export function luster(root){
 const enabled={value:4},sway={value:0},direction={value:-.58},strength={value:1},split={value:-1}
 const ink={value:1.1},bangs={value:1},aniso={value:1}
 const atlas=new DataTexture(Uint8Array.from(atob(field),c=>c.charCodeAt(0)),256,256,RGFormat)
 atlas.magFilter=atlas.minFilter=LinearFilter;atlas.needsUpdate=true
 root.traverse(o=>{
  if(!o.isMesh)return
  const name=o.material.name
  const face=/Sculpted porcelain skin|Eyelid pigment/.test(name)
  const hair=/strand pigmentation|scalp pigment/.test(name)
  const fabric=/satin|silk|thread|woven|velvet|bow|binding/.test(name)
  const skin=/porcelain|skin/.test(name)
  const eye=/ocular/.test(name)
  const metal=/ruffles|neck bow|hosiery|ocular|clock dial/.test(name)
  const soft=/hosiery|bonnet cloth|embroidery/.test(name)
  const glossy=/nails|facing/.test(name)
  if(!(hair||fabric||skin||eye||metal||soft||glossy))return
  const sleeve=/Pressed_satin_sleeve|Cuff_and_sleeve/.test(o.name+' '+o.parent.name)
  const mat=o.material=o.material.clone()
  mat.customProgramCacheKey=()=>['atelier29',face,hair,fabric,skin,eye,sleeve,metal,soft,glossy].join('/')
  mat.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{atlas26:{value:atlas},ink26:ink,bangs26:bangs,aniso26:aniso})
   s.uniforms.lightDir25=direction;s.uniforms.amount25=strength;s.uniforms.splitPx25=split;s.uniforms.luster17=enabled;s.uniforms.sway17=sway
   const vars='varying vec3 vAxis26,vUp26,vView26; varying vec3 v17N; varying vec3 v17P;\n'
   s.vertexShader=vars+'uniform float sway17;\n'+s.vertexShader.replace('#include <project_vertex>',`
    vec3 n17=normal;mat3 rot26=mat3(modelViewMatrix);
    #ifdef USE_SKINNING
     mat4 rm17=skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW;
     rot26*=mat3(bindMatrixInverse*rm17*bindMatrix);n17=(bindMatrixInverse*rm17*bindMatrix*vec4(normal,0.0)).xyz;
    #endif
    v17N=normalize(normalMatrix*n17);v17P=position;vAxis26=normalize(rot26[0]);vUp26=normalize(rot26[1]);vView26=(modelViewMatrix*vec4(transformed,1.)).xyz;
    ${sleeve?'transformed.z+=.0038*sway17*sign(position.x)*(1.-smoothstep(.55,.66,position.y));':''}
    #include <project_vertex>
   `)
   s.fragmentShader=vars+'uniform sampler2D atlas26; uniform float bangs26,ink26,aniso26;uniform float luster17,lightDir25,amount25,splitPx25;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 n=normalize(v17N);
        vec3 base25=outgoingLight;
    if(luster17>.5){
     
    
     vec3 N25=n.z<0.?-n:n;
     vec3 L25=normalize(vec3(lightDir25,.68,.76));
     vec3 H25=normalize(L25+vec3(0.,0.,1.));
     float nl25=dot(N25,L25);
     float fres25=1.-clamp(N25.z,0.,1.);
     float spec25=clamp(dot(N25,H25),0.,1.);
     float side25=-tanh(6.*lightDir25);
     float rim25=abs(side25)*smoothstep(.51,.98,dot(N25,normalize(vec3(side25,.38,.08))))*smoothstep(.13,.68,fres25);
     float key25=smoothstep(.14,.26,nl25);
     vec3 lit25=base25;
     ${hair?`
      vec2 curl25=v17P.xy;
      float phase25=110.*curl25.x+54.*v17P.z;
      float crest25=curl25.y-.921-.125*lightDir25*curl25.x+.004*sin(phase25)+.002*sin(phase25*2.35)+.008*(N25.y-.3);
      float fine25=.7+.18*sin(phase25*5.1)+.12*sin(phase25*9.4);
      float streak25=1.-smoothstep(.002,.008,abs(crest25));
      float lobe25=exp(-pow(abs(N25.y-H25.y)*6.,2.))*smoothstep(.22,.96,spec25);
      float strand25=(.36+.64*key25)*fine25;
      lit25=base25*mix(vec3(.57,.56,.77),vec3(1.05,1.,1.11),key25);
      lit25+=vec3(.93,.75,1.)*strand25*(.143*streak25*pow(spec25,2.)+.048*lobe25);
      lit25+=vec3(.40,.44,.92)*rim25*.122+vec3(.072,.047,.075)*pow(spec25,42.)*fine25;
     `:''}
     ${skin?`
      float half25=smoothstep(-.28,.54,nl25);
      lit25*=mix(vec3(.90,.71,.74),vec3(1.04,1.016,.997),half25);
      lit25+=vec3(.063,.031,.028)*pow(spec25,13.)+vec3(.12,.072,.095)*rim25;
     `:''}
     ${fabric||soft||glossy?`
      float red25=smoothstep(.015,.18,base25.r-base25.g);
      float silk25=pow(spec25,${glossy?'59.':soft?'16.':'26.'});
      float band25=smoothstep(.74,.84,spec25)*(1.-smoothstep(.84,.92,spec25));
      lit25*=mix(vec3(.61,.55,.73),vec3(1.15,1.045,1.04),.65*key25+.35*smoothstep(-.25,.85,nl25));
      lit25+=mix(vec3(.50,.36,.69),vec3(1.,.26,.24),red25)*(${soft?'.032':glossy?'.14':'.086'}*silk25+.012*band25);
      lit25+=vec3(.64,.45,.83)*rim25*.055;
     `:''}
     ${eye?`
      lit25+=vec3(.085,.073,.064)*pow(spec25,80.);
     `:''}
     ${metal?`
      float gold25=smoothstep(.025,.078,base25.g-1.38*base25.b)*smoothstep(.025,.1,base25.r-base25.g);
      vec3 ref25=reflect(vec3(0.,0.,-1.),N25);
      float wave25=ref25.y+.35*ref25.x*side25;
      float glint25=1.-smoothstep(.02,.17,abs(wave25-.36));
      vec3 gilt25=base25*mix(.65,1.28,smoothstep(-.27,.15,wave25))+vec3(1.,.75,.33)*(.55*glint25+.78*pow(spec25,65.)+.17*rim25);
      lit25=mix(lit25,gilt25,gold25*${eye?'.36':'1.'});
     `:''}
     if(luster17>1.5){
      float aa26=max(.024,fwidth(nl25)*1.2);
      float band26=smoothstep(.11-aa26,.11+aa26,nl25);
      float hi26=smoothstep(.63-aa26,.63+aa26,nl25);
      vec3 cel26=mix(vec3(.64,.56,.79),vec3(.945,.91,1.),band26)+vec3(.155,.125,.09)*hi26;
      ${face?`
       vec3 lv=normalize(vec3(dot(L25,vAxis26),dot(L25,vUp26),dot(L25,cross(vAxis26,vUp26))));
       vec2 uv=(v17P.xy-vec2(-.062,.822))/.128;
       float dist26=texture2D(atlas26,vec2(mix(uv.x,1.-uv.x,smoothstep(-.08,.08,lv.x)),uv.y)).g;
       float threshold26=.05+.59*smoothstep(.1,1.28,abs(lv.x)+max(0.,.5-lv.z));
       float shadow26=(1.-smoothstep(threshold26-.036,threshold26+.036,dist26))*smoothstep(.1,.52,abs(lv.x));
       float fringe=texture2D(atlas26,uv+vec2(lv.x*.06,.036)).r;
       float mask26=smoothstep(.045,.069,v17P.z)*smoothstep(.838,.853,v17P.y);
       float cast26=smoothstep(.40,.57,fringe)*smoothstep(.86,.884,v17P.y)*smoothstep(-.3,.35,lv.z);
       float shade26=mask26*max(.78*shadow26,cast26*bangs26);
       lit25*=mix(vec3(1.),vec3(.84,.52,.57),shade26);
      `:skin?`
       lit25*=mix(vec3(.88,.71,.74),vec3(1.02,1.,1.),band26);
      `:eye?`
       lit25*=1.+.05*hi26;
      `:`
       lit25*=cel26;
      `}
      ${hair?`
       vec3 dp1=dFdx(vView26),dp2=dFdy(vView26);
       float u1=dFdx(vMapUv.x),u2=dFdy(vMapUv.x);
       vec3 tangent26=u1*dp2-u2*dp1;
       tangent26-=N25*dot(N25,tangent26);
       tangent26=length(tangent26)>1.e-12?normalize(tangent26):vec3(0.,1.,0.);
       float ts26=dot(tangent26,H25);
       float ribbon26=exp(-65.*ts26*ts26);
       float gloss26=smoothstep(.2,.96,spec25)*(.55+.45*band26);
       float sheen26=ribbon26*gloss26;
       float maskHair26=(1.-smoothstep(.07,.21,fwidth(ts26)))*(.72+.28*sin(520.*v17P.x+238.*v17P.z));
       lit25+=aniso26*vec3(.084,.061,.105)*maskHair26*(.60*sheen26+.40*smoothstep(.30,.80,sheen26));
       if(luster17>3.5 && gl_FragCoord.x>=splitPx25){
        float grain29=sin(73.*vMapUv.x+2.*sin(16.*vMapUv.y));
        float soft29=smoothstep(-.12,.61,nl25);
        float wave29=crest25-.003*grain29;
        float lift29=1.-smoothstep(.002,.010,abs(wave29));
        float shade29=exp(-24.*ts26*ts26)*smoothstep(.17,.94,spec25);
        float detail29=mix(1.,.86+.14*grain29,1.-smoothstep(.005,.035,fwidth(vMapUv.x)));
        vec3 pigment29=base25*mix(vec3(.71,.67,.78),vec3(1.24,1.18,1.12),soft29);
        float highlights29=(.032*shade29+.047*lift29*spec25*spec25)*detail29;
        lit25=pigment29+aniso26*vec3(1.,.82,.84)*highlights29+vec3(.031,.023,.043)*rim25;
       }
      `:''}
      ${eye?'':`
       float width26=max(.0001,fwidth(n.z));
       float edge26=(1.-smoothstep(.03,.031+min(.58,width26*ink26*1.12),abs(n.z)))*smoothstep(0.,.25,ink26);
       lit25=mix(lit25,vec3(.016,.005,.021),edge26*.86);
      `}
     }
     outgoingLight=max(vec3(0.),mix(base25,lit25,amount25));
    }

    #include <opaque_fragment>
   `)
  }
 })
 return {enabled,sway,direction,strength,split,ink,bangs,aniso,dispose:()=>atlas.dispose()}
}
