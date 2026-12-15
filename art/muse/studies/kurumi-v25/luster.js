// Optional camera-dependent sheen for Three r180. Leaves the asset untouched.
export function luster(root){
 const enabled={value:2},sway={value:0},direction={value:-.58},strength={value:1},split={value:-1}
 root.traverse(o=>{
  if(!o.isMesh)return
  const name=o.material.name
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
  mat.customProgramCacheKey=()=>['atelier25',hair,fabric,skin,eye,sleeve,metal,soft,glossy].join('/')
  mat.onBeforeCompile=s=>{
   s.uniforms.lightDir25=direction;s.uniforms.amount25=strength;s.uniforms.splitPx25=split;s.uniforms.luster17=enabled;s.uniforms.sway17=sway
   const vars='varying vec3 v17N; varying vec3 v17P;\n'
   s.vertexShader=vars+'uniform float sway17;\n'+s.vertexShader.replace('#include <project_vertex>',`
    vec3 n17=normal;
    #ifdef USE_SKINNING
     mat4 rm17=skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW;
     n17=(bindMatrixInverse*rm17*bindMatrix*vec4(normal,0.0)).xyz;
    #endif
    v17N=normalize(normalMatrix*n17);v17P=position;
    ${sleeve?'transformed.z+=.0038*sway17*sign(position.x)*(1.-smoothstep(.55,.66,position.y));':''}
    #include <project_vertex>
   `)
   s.fragmentShader=vars+'uniform float luster17,lightDir25,amount25,splitPx25;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 n=normalize(v17N);
    float k17=max(0.,dot(n,normalize(vec3(-.32,.27,.96))));
    float edge17=smoothstep(.74,.98,dot(n,normalize(vec3(.88,.29,.19))));
    vec3 sheen=vec3(0.);
    ${hair?`
     float rear=smoothstep(.002,.065,-v17P.z);
     float path19=atan(v17P.x-.002,.019-v17P.z)+.62*pow(abs(v17P.y-.909)*9.,2.)*sign(v17P.x-.002);
     float silk19=.5+.26*sin(82.*path19)+.17*sin(166.*path19+1.)+.07*sin(237.*path19);
     float stripe17=(v17P.y-.923+.14*v17P.x+.004*sin(v17P.x*95.+v17P.z*75.))*130.;
     sheen=vec3(1.,.75,.64)*(.078*exp(-stripe17*stripe17)*pow(k17,7.)+.032*edge17+.018*pow(k17,28.)+rear*.028*silk19*(.16+.84*pow(k17,6.)));`:''}
    ${fabric?'sheen=vec3(1.,.74,.59)*(.038*pow(k17,19.)+.021*edge17);':''}
    ${skin?'sheen=vec3(.068,.033,.025)*edge17+vec3(.014)*pow(k17,13.);':''}
    ${eye?'sheen=vec3(.046,.035,.025)*pow(k17,55.);':''}
        vec3 base25=outgoingLight;
    if(luster17>.5 && (luster17<1.5 || gl_FragCoord.x<splitPx25)){
     outgoingLight+=sheen;
    }else if(luster17>1.5){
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
     outgoingLight=max(vec3(0.),mix(base25,lit25,amount25));
    }

    #include <opaque_fragment>
   `)
  }
 })
 return {enabled,sway,direction,strength,split}
}
