/* The pictures on the home page's tool cards: see .claude/agents/tool-animator.md */
(function () {
 'use strict';

 var PAINT='paper fff 2e3d5f,paper2 dfe7f5 222f4d,blade fff c9d4e6,blade2 d3ddec 8e9bb3,steel 6a7890 8a99b8,iron 33415b 5a6b90,navy 2c4e8e 2c4a86,blue 5a91e8 4a7cd2,' +
  'pale b4c8ea 3a4f7e,teal 2e9e7a 3f9c86,mint 8fcdbd 5fa897,amber f2b33d f5bc52,amber2 c98a1e b07c22,copper c8774a b5693f,' +
  'copper2 a95e36 8a4f30,tile cf6b45 9a5040,wood b98355 6e5146,wood2 94673f 523c38,far c3d3ef 1b2b4b,' +
  'far2 adc2e4 22365d,hill a6dcc2 1f4642,hill2 86c9a9 1a3b39,grass 7dbf95 1d4b41,grass2 69ae84 183d37,road 4b5568 2a3650,' +
  'dash f2f4f7 6b7a99,water 79adef 23508f,water2 b9d5fb 3b6fb8,glass 7eaef0 3a5f9a,win e6efff ffd28c,wall fbf6ec 4a5574,' +
  'wall2 e2d9c8 39435f,skin c98f66 c48a62,hair 22222b 0d1220,cloud ffffffd9 8dbbff1f,cast 0b173029 00000055,shade 0b173024 0000003d,' +
  'shine ffffff59 ffffff1f';
 var SITE='panel text text-inv muted accent accent-strong accent2 gold negative border-strong ink-line';

 function css(){
  var day='',night='',cls='';
  function paint(n){cls += '.ta .'+n+'{fill:var(--'+n+')}.ta .s-'+n+'{stroke:var(--'+n+')}';}
  PAINT.split(',').forEach(p=>{
   p=p.split(' ');
   day += '--'+p[0]+':#'+p[1]+';';
   night += '--'+p[0]+':#'+p[2]+';';
   paint(p[0]);
  });
  SITE.split(' ').forEach(paint);
  return '.ta{position:absolute;inset:0;width:100%;height:100%;overflow:visible;'+night+'--sun:0;--moon:1}' +
   'body.light .ta{'+day+'--sun:1;--moon:0}'+cls +
   '.ta .day{opacity:var(--sun)}.ta .lit{opacity:var(--moon)}' +
   ".ta text{font-weight:800;font-size:10px;text-anchor:middle}.ta .mono{font:500 8px 'DM Mono',ui-monospace,monospace}" +
   '.ta .m{animation:0s ease-in-out infinite;animation-duration:var(--d)}' +
   '.tool-anim:not(.is-playing) .m{animation-play-state:paused!important}' +
   '@media (prefers-reduced-motion:reduce){.ta .m{animation:none!important}}';
 }

 function p(c,d,a){return '<path class="'+c+'" d="'+d+'"'+(a?' '+a:'')+'/>';}
 function l(c,w,d,a){return p('s-'+c,d,'stroke-width="'+w+'"'+(a?' '+a:''));}
 function r(c,x,y,w,h,q,a){
  return '<rect class="'+c+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"'+(q?' rx="'+q+'"':'')+(a?' '+a:'')+'/>';
 }
 function o(c,x,y,q,a){return '<circle class="'+c+'" cx="'+x+'" cy="'+y+'" r="'+q+'"'+(a?' '+a:'')+'/>';}
 function e(c,x,y,a,b,z){return '<ellipse class="'+c+'" cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'"'+(z?' '+z:'')+'/>';}
 function t(c,x,y,s,z){return '<text class="'+c+'" x="'+x+'" y="'+y+'"'+(z?' style="font-size:'+z+'px"':'')+'>'+s+'</text>';}
 function at(x,y,s,b){return '<g transform="translate('+x+' '+y+')'+(s === 1?'':' scale('+s+')')+'">'+b+'</g>';}
 function dash(a){return 'stroke-dasharray="'+a+'" stroke-linecap="butt"';}
 function each(n,f){for (var s='',i=0;i < n;i++) s += f(i);return s;}

 var names={},fresh=[],count=0;
 function mv(frames,style,body){
  if (!names[frames]){names[frames]='ta'+count++;fresh.push('@keyframes '+names[frames]+'{'+frames+'}');}
  return '<g class="m" style="animation-name:'+names[frames]+(style?';'+style:'')+'">'+body+'</g>';
 }
 function org(x,y){return 'transform-origin:'+x+'px '+y+'px;';}
 function T(x,y){return 'transform:translate('+x+'px,'+(y || 0)+'px)';}
 function pop(a){return '0%,'+a+'%{transform:scale(1.4);opacity:0}'+(a+5)+'%,100%{transform:none;opacity:1}';}
 function run(a,b,s){return '0%,'+a+'%{transform:'+(s || 'scaleX')+'(0)}'+b+'%,100%{transform:none}';}
 function show(a){return '0%,'+a+'%{opacity:0}'+(a+3)+'%,100%{opacity:1}';}
 var FADE='0%{opacity:0}3%,88%{opacity:1}96%,100%{opacity:0}';
 function drop(a){return '0%,'+a+'%{'+T(0,-34)+';opacity:0;animation-timing-function:cubic-bezier(.5,0,1,1)}'+(a+1)+'%{opacity:1;animation-timing-function:cubic-bezier(.5,0,1,1)}'+(a+8)+'%,100%{transform:none;opacity:1}';}
 function along(q,a,b){
  var d=[0],n=q.length-1;
  q.forEach((c,i)=>{if (i) d[i]=d[i-1]+Math.hypot(c[0]-q[i-1][0],c[1]-q[i-1][1]);});
  return q.map((c,i)=>(a+(b-a)*d[i]/d[n]).toFixed(1)+'%{'+T(c[0],c[1])+'}').join('');
 }
 var SPIN='to{transform:rotate(360deg)}';
 function sway(a){return '0%,100%{transform:rotate('+-a+'deg)}50%{transform:rotate('+a+'deg)}';}
 function spin(x,y,d,body){return mv(SPIN,org(x,y)+'animation-timing-function:linear;animation-duration:'+d+'s',body);}
 function cloud(x,y,s){return at(x,y,s,p('cloud','M0 0c-7 0-7-8-1-8 1-6 10-7 12-2 4-3 10 0 9 4 6-1 7 6 2 6Z'));}
 function sky(x,y){
  return '<g class="lit">'+l('dash',1.3,'M12-62h0m84 14h0M24-8h0m84 12h0M8 34h0m80 4h0','opacity=".8"') +
   l('win',1.8,'M78-14h0M30-44h0M18 14h0m94 30h0')+'</g>'+cloud(70,-34,1.1)+cloud(8,-60,.9)+(x == null?'':cloud(x,y,.8));
 }
 function sun(x,y,q){
  return '<g class="day">'+o('amber',x,y,q*1.8,'opacity=".2"')+o('amber',x,y,q)+o('shine',x-q*.25,y-q*.25,q*.6)+'</g>' +
   '<g class="lit">'+o('dash',x,y,q*.9)+o('wall',x-q*.3,y-q*.2,q*.22)+'</g>';
 }
 function hills(){return p('far','M-20 124V88q24-16 46-6t40-6 38 8 36-10v50H-20Z')+p('hill','M-20 124v-22q34-12 64-4t52-4 44 6v24Z');}
 function ground(y,road){
  var v=y+(road?20:8);
  return r('grass',-20,y,160,200)+(road?r('road',-20,y+5,160,15)+l('dash',1.2,'M-20 '+(y+12.5)+'H140',dash('9 8')):'') +
   r('grass2',-20,v,160,200) +
   p('hill2','M60 '+(v+52)+'q-3-7 4-8q3-7 10-3q7-2 7 5q6 1 4 6z');
 }
 function tree(x,y,s){
  return at(x,y,s,e('cast',3,0,9,1.5)+r('copper2',-1,-9,2,9)+p('grass2','M-9-9c-3-5 1-9 4-8 1-6 10-7 11-1 5 0 6 7 2 9C4-6-5-6-9-9Z')+p('hill2','M-8-11c-2-4 1-6 4-5 1-5 7-6 8-2-4 0-4 4-6 5-2-1-5 0-6 2Z'));
 }
 function block(c,x,y,w,h){
  return r(c,x,y-h,w,h)+l('win',2.2,each(Math.floor((h-4)/5),i=>'M'+(x+2)+' '+(y-h+5+i*5)+'h'+(w-4)),dash('2 1.6')+' opacity=".75"')+r('shade',x+w*.66,y-h,w*.34,h);
 }
 function tower(x,y,s){
  return at(x,y,s,e('cast',4,0,15,2)+l('steel',1.7,'m-11 0 7-40 1-18 3-8 3 8 1 18 7 40') +
   l('steel',.9,'M-9-12H9M-7-24H7M-5-34H5M-11 0 9-12-7-24 5-34l-9-6M11 0-9-12 7-24-5-34l9-6-7-9 6-9m-7 18 7-9-6-9') +
   l('steel',1.3,'M-17-42h34m-34 0 13 5m21-5L4-37m-18-17h28m-28 0 11 4m17-4L3-50') +
   l('copper2',2.6,'M-16-42v7m32-7v7m-29-19v7m26-7v7',dash('1.2 .7')));
 }
 function turbine(x,y,h,q,d,a){
  var b='M0 0C1-4 2-'+q*.6+' .5-'+q+'H-.4C-2-'+q*.5+'-1-4 0 0Z',c=y-h;
  return mv(run(a,a+8,'scaleY'),org(x,y),e('cast',x+3,y,7,1)+p('blade2','M'+(x-1.9)+' '+y+'L'+(x-.9)+' '+c+'h2L'+(x+1.9)+' '+y+'Z')+p('blade','M'+(x-1.9)+' '+y+'L'+(x-.9)+' '+c+'h.8L'+(x-.2)+' '+y+'Z')) +
   mv(show(a+9),'',r('blade2',x-2,c-2,7,3.5,2)+spin(x,c,d,at(x,c,1,p('blade',b)+p('blade',b,'transform="rotate(120)"')+p('blade',b,'transform="rotate(240)"')+o('steel',0,0,1.6))));
 }
 function cooler(x,y,s){return at(x,y,s,p('wall','M-18 0c7-18 9-36 6-52h24c-3 16-1 34 6 52Z')+p('shade','M2 0q3-30 1-52h9c-3 16-1 34 6 52Z')+e('steel',0,-52,12,1.8));}
 function smoke(x,y,d){
  return each(3,i=>mv('0%{transform:none;opacity:0}15%{opacity:.8}100%{transform:translate(12px,-22px) scale(2.6);opacity:0}',org(x,y)+'opacity:0;animation-timing-function:ease-out;animation-duration:'+d+'s;animation-delay:-'+d*i/3+'s',o('cloud',x,y,3.4)));
 }
 function card(x,y,w,h){return r('ink-line',x+2.5,y+2.5,w,h,5)+r('panel s-ink-line',x,y,w,h,5,'stroke-width="1.5"');}

 function board(x,y,w,h,g){return l('steel',2.6,'M'+(x+5)+' '+(y+h)+'V'+g+'M'+(x+w-5)+' '+(y+h)+'V'+g,'stroke-linecap="butt"')+card(x,y,w,h);}
 function desk(y,d){
  d=d || 5;
  return r('wood2',-20,y,160,200)+r('wood',-20,y,160,d)+r('shine',-20,y,160,1.2)+r('shade',-20,y += d,160,2) +
   l('wood',1.2,'M8 '+(y+11)+'h104v26H8zM8 '+(y+45)+'h104v26H8z')+r('amber',52,y+21,16,2.6,1)+r('amber',52,y+55,16,2.6,1);
 }
 function laptop(b){
  return e('cast',62,113,58,1.8)+r('iron',7,36,106,70,4)+r('panel',11,40,98,61,1.5)+r('border-strong',11,40,98,7,2,'opacity=".6"') +
   l('accent',2.6,'M15 43.5h0')+l('accent2',2.6,'M19 43.5h0')+l('gold',2.6,'M23 43.5h0')+b+r('blade2',1,106,118,4,1)+r('steel',1,109,118,3,2)+r('steel',50,106,20,2,.8);
 }
 function code(rows,from){
  return rows.map((q,i)=>mv(run(from+i*6,from+5+i*6),org(q[1],0)+'animation-timing-function:steps(8)',r(q[0],q[1],51+i*5.5,q[2],2.4,1.2))).join('');
 }
 var STAMP='0%,52%{transform:scale(1.7);opacity:0}58%{transform:scale(.92);opacity:1}62%,90%{transform:none;opacity:1}97%,100%{opacity:0}';
 function coin(x,y,n){
  var z=y-2-3.2*(n=n || 1);
  return p('amber2','M'+x+' '+z+'V'+(y-2)+'a8 2 0 0 0 16 0V'+z+'z')+l('amber',.7,each(n-1,i=>'M'+x+' '+(y-5.2-3.2*i).toFixed(1)+'a8 2 0 0 0 16 0'))+r('shine',x+2.5,z+1,2.5,3.2*n)+e('amber',x+8,z,8,2)+e('amber2',x+8,z,5,1.1);
 }
 function house(x,y,s){
  return at(x,y,s,e('cast',4,0,27,1.8)+r('wall',-20,-22,40,22)+r('shade',8,-22,12,22)+r('copper2',9,-41,5,12)+p('tile','M-25-21L0-41L25-21Z')+l('copper2',1,'M-19-26h38m-32-5h26m-20-5H7') +
   r('wood2',-4,-14,8,14)+o('amber',2,-7,.8)+r('win',-16,-16,8,8)+r('win',8,-16,8,8)+l('paper',1.2,'M-16-12h8m-4-4v8M8-12h8m-4-4v8')+r('wall2',-21,-2,42,2));
 }
 function globe(x,y,q,f,d){
  var id='ta-g'+x+key,w=q*1.18;
  function side(lon,land){
   var a=lon*Math.PI/180,s='animation-duration:'+d+'s;animation-delay:'+-d*(lon+90)/360+'s;';
   return mv('0%{'+T(-22)+'}50%,100%{'+T(22)+'}',s+T(22*Math.sin(a)),
    mv('0%{transform:scaleX(0);animation-timing-function:ease-out}25%{transform:none;animation-timing-function:ease-in}50%,100%{transform:scaleX(0)}',s+'transform:scaleX('+Math.max(0,Math.cos(a))+')',p('hill2',land)));
  }
  return e('amber2',x,f,q*.7,4)+r('amber2',x-3,y+w,6,f-y-w) +
   '<g transform="translate('+x+' '+y+') rotate(23.4)">'+l('amber',2.6,'M0 '+-q+'V'+-w+'A'+w+' '+w+' 0 0 1 0 '+w+'V'+q) +
   '<clipPath id="'+id+'"><circle r="'+q+'"/></clipPath>'+o('water',0,0,q)+'<g clip-path="url(#'+id+')">'+at(0,0,q/22,
    side(5,'M-6-20H8l2 3-4-1-1 5-3-1 2 3-4 3-3 7-4-7-4 5-5-7zM1 9l7-5h3l2 6-2 4-4-2-5 1zM-6-2l4 4 4 1h-4zm6 2 3-2-1 4zm8 1h3l3 3z') +
    side(-90,'m-8-13 12 2 4 6 3 1-3 5-1 5-5 6h-3L-4-1l-6-1-3-3zm-1 0 10-8 7 4 2 6 2 2-3 4-4-8-8-2z') +
    side(165,'m-9-20 10-1-2 3 3-1 5 2-6 7-5 1 3 1 2 5 7-1 9 7L4 18 5 7 2 2l1-4-10-5-3-7zm15 1 1-2-4-1z') +
    '<circle class="s-shade" cx="-7" cy="0" r="27" stroke-width="16"/>'+e('shine',-12,-7,7,5))+'</g></g>';
 }
 function person(x,y,s,h,shirt,hair,turn){
  var eyes=l('hair',1.1,'M-1.9-5h0M1.9-5h0'),head=(hair?'':l('skin',2.2,'M-4.6-4.8v.8m9.2-.8v.8'))+p('skin','M-4.5-6.5c0 5 2.1 7.3 4.5 7.3s4.5-2.3 4.5-7.3c0-5.5-9-5.5-9 0Z') +
   (hair?p(hair,'M1.4-13.2c-5-1-7.7 2-7.4 7Q-6.5-2-7.5 2.6q-.6 3.4 2.3 6.4Q-2.5 7-2.3 1.6v-2q-2-1.8-1.8-5.4Q.5-7 1.4-10.4q.6 3.4 3 4.4 0 3.5-2 5.6v2Q3 5.8 5.6 8.4q2.5-2.6 1.8-6Q6.4-1 6-6.4q.1-6.8-4.6-6.8Z')+l('shade',.5,'M.4-11.6q-5 .8-5.9 6T-5.2 7M2.4-11.6q3 1.4 2.9 6T5.6 6.4') :
    p('hair','M-4.9-5.2C-6-11-3-13.2.8-12.9c4.2.2 5 3.4 4.1 7.7q-.4-2.2-1.5-3.6-4 1-6.8-.4-1.2 1.6-1.5 4Z')) +
   (turn?mv('0%,46%,50%,100%{transform:none}48%{transform:scaleY(.1)}',org(0,-5)+'animation-duration:4s',eyes):eyes) +
   l('hair',.5,'M-2.8-6.7q.9-.6 1.8-.1m2 0q.9-.5 1.8.1')+l('copper2',.6,'M-1.3-1.7q1.3.9 2.6 0M0-4.4l.4 1.3h-.7');
  return at(x,y,s,p(shirt,'M-11.5 '+h+'V9Q-11.5 4.5-7 3.2L-2.6 1.6H2.6L7 3.2Q11.5 4.5 11.5 9V'+h+'Z')+(turn?'':p('shade','M7 3.2Q11.5 4.5 11.5 9V'+h+'H8Q9.5 8 7 3.2Z')) +
   p('skin','M-2.6-3H2.6V1.8Q0 5-2.6 1.8Z')+l('shade',1.6,'M-1.8-.5Q0 1.8 1.8-.5')+(turn?mv(turn,org(0,1),head):head));
 }
 function screen(b){return e('cast',62,120,26,2)+r('steel',53,98,14,20)+r('shade',53,104,14,3)+p('steel','M38 120q1-4 8-4h28q7 0 8 4Z')+r('iron',4,18,112,86,5)+r('panel',9,23,102,76,2)+b;}
 function badge(x,y,w,s,c){return r('ink-line',x+2,y+2,w,25,5)+r(c+' s-ink-line',x,y,w,25,5,'stroke-width="2"')+'<text x="'+(x+w/2)+'" y="'+(y+19)+'" fill="#fff" style="font-size:19px">'+s+'</text>';}
 function shot(x,y,w,h,i){return r('water2',x,y,w,h,2)+o('amber',x+w*.78,y+h*.28,h*.13)+p('far2','M'+x+' '+(y+h*.7)+'l'+w*.3+' '+-h*.35+'l'+w*.25+' '+h*.25+'l'+w*.2+' '+-h*.15+'l'+w*.25+' '+h*.25+'z')+r('grass',x,y+h*.68,w,h*.32)+(i?o('copper',x+5+i*7,y+h*[.6,.72,.5,.34,.3][i],4):'');}
 function plane(x,y,s){
  return at(x,y,s,p('blade2','M-20-1q0-2 3-2h30q7 0 8 3-1 2-8 3h-27Z')+p('blade','M-20-1q0-2 3-2h30q7 0 8 3h-38Z')+p('navy','m-20-1-4-10h5l7 8Z')+p('steel','M4 1-9 9h-3l7-8Z')+r('iron',-4,3,6,2.4,1.2) +
   l('navy',1.3,'M-12-1H12',dash('1.2 1.5')));
 }
 function van(c,roll,b){
  return e('cast',24,128,24,1.6)+r('paper',2,106,28,18,2)+r(c,2,114,28,4)+r('shade',26,106,4,18)+p('copper','M31 124v-15h8q2 0 3 3l2 5q2 1 2 3v4Z')+p('glass','M34 111.5h5l2 5h-7Z')+r('iron',1,122,45,3)+(b || '')+[10,37].map(x=>mv(roll,org(x,125),o('hair',x,125,3.6)+o('steel',x,125,1.9)+l('hair',.7,'M'+(x-2)+' 125h4m-2-1.5v4'))).join('');
 }

 var key,ART={
  'capacity-expansion-planner':()=>{
   function late(b){return mv('0%,90%{opacity:1}96%,100%{opacity:0}','',b);}
   var pv=(x,y)=>p('steel','M'+(x+5)+' '+(y+11)+'h1.5v4h-1.5zm18 0h1.5v4h-1.5z')+p('navy','M'+x+' '+(y+12)+'l4-12h27l-4 12z')+l('glass',.8,'M'+(x+2)+' '+(y+6)+'h27M'+(x+7)+' '+(y+12)+'l4-12m3 12l4-12m3 12l4-12');
   return[10,sky(56,22)+sun(98,26,7)+hills(),
    mv('0%,18%{opacity:1}27%,96%{opacity:0}100%{opacity:1}','opacity:0',smoke(81,38,4)+smoke(30,62,5)+cooler(30,116,1) +
     r('wall',77,40,8,76)+r('tile',77,43,8,6)+r('tile',77,55,8,6) +
     r('pale',52,80,40,36)+r('blue',52,80,40,4)+l('win',3,'M56 92h32m-32 8h32',dash('4 3'))+r('shade',78,80,14,36)) +
     late(turbine(98,113,45,17,5,44)+turbine(66,114,58,22,6,36)+turbine(28,114,70,27,7.5,28)),
    p('hill2','M-20 122v-12q44-8 80-2t80-2v18Z')+ground(118),
    late(mv(run(56,62,'scaleY'),org(0,135),each(3,i=>pv(-6+i*31,120))) +
     mv(show(68),'',r('paper',90,119,24,16,1)+l('paper2',9,'M94 127h16',dash('1 2'))+r('shade',108,119,6,16)+r('teal',92,121,5,2)))];
  },

  'ed-uc-simulator':()=>{
   var H=[[22,21,23,24,24,24,24,22],[0,0,8,14,14,14,14,9],[0,0,0,0,4,7,10,0]];
   var on=(a,b)=>'0%,'+a+'%{opacity:0}'+(a+3)+'%,'+b+'%{opacity:1}'+(b+4)+'%,100%{opacity:0}';
   return[9,sky()+hills()+ground(116),smoke(51,86,5)+mv(on(16,88),'',smoke(85,87,3.6))+mv(on(32,60),'',smoke(108,97,3)),board(8,8,102,58,116)+l('border-strong',.8,'M15 22h89M15 35h89M15 48h89','stroke-dasharray="2 2"')+l('muted',1.2,'M15 13v49h89') +
     e('cast',32,116,30,2)+r('wall',14,74,6,42)+r('tile',14,77,6,4)+r('shade',18,74,2,42)+cooler(51,116,.56) +
     r('navy',22,92,19,24)+l('win',2.4,'M25 98h13m-13 6h13',dash('2.5 2'))+r('shade',35,92,6,24) +
     e('cast',78,116,13,1.6)+r('pale',66,100,16,16)+r('steel',83,88,4,28)+r('blue',66,100,16,3)+r('shade',77,100,5,16) +
     e('cast',104,116,11,1)+r('amber',95,106,15,10,1)+r('steel',106,98,4,9)+l('shade',6,'M97 111.5h8',dash('1 1')),
    mv(FADE,'',each(8,i=>{
     var y=61;
     return mv(run(4+i*7,10+i*7,'scaleY'),org(0,y),H.map((h,j)=>r(['accent-strong','blue','gold'][j],19+i*10.6,y -= h[i],8,h[i])).join(''));
    })),
    l('accent2',1.8,'M19 38.5h21V30h10.5v-7h11v-4H72v-3h10.5v-3h10v16H103')];
  },

  'loadflow-simulator':()=>{
   function tag(x,y,s){return card(x,y,28,13)+t('mono text',x+14,y+9.5,s);}
   return[6,sky(84,26)+hills()+block('far2',100,114,14,50),smoke(7,61,4),
    ground(112,1)+e('cast',16,112,22,1.8)+r('wall',4,62,6,50)+r('tile',4,65,6,5)+r('tile',4,75,6,5)+r('shade',8,62,2,50)+r('navy',10,86,13,26)+l('win',2.4,'M12 92h9m-9 6h9',dash('2 1.5'))+r('shade',18,86,5,26) +
     r('steel',25,97,12,15,1)+l('iron',8,'M27 105h8',dash('1 1'))+l('copper2',2.4,'M28 97v-6m6 6v-6',dash('1.2 .7'))+block('blue',96,112,12,32)+block('navy',88,112,9,18)+block('pale',107,112,14,25) +
     tower(56,112,1)+l('wood2',2,'M88 112V74m-6 4h12')+l('copper2',2,'M83 77v-3m10 3v-3') +
     l('steel',.9,'M28 91q2-12 12-14 16 11 32 0 6 4 11-3 5 5 10 0 2 5 6 6M34 91q2-21 9-26 13 10 26 0 12 13 24 9M56 46q-36 10-76 6m76-6q44 10 84 2')+l('muted',1,'M28 45V88M93 58V71','stroke-dasharray="1.5 2.5"')+tag(4,32,'1.02')+tag(84,46,'0.98'),
    each(3,i=>mv(along([[28,91],[32,81],[40,77],[48,81],[56,82],[64,81],[72,77],[78,78],[83,74],[88,76],[93,74],[99,80]],0,100)+'0%,100%{opacity:0}8%,92%{opacity:1}',
      T(78,78)+';animation-timing-function:linear;animation-duration:4.5s;animation-delay:-'+i*1.5+'s',o('amber',0,0,4,'opacity=".25"')+o('amber',0,0,2)))];
  },

  'transmission-line-router':()=>{
   var river='M60-150Q30-60 48-30t6 76m12 36q18 48-6 78t10 140',way='M-20 24q50-8 80-12t80-18M14 24Q8 70 4 100t16 200';
   var W=[[11,38,113,.3],[16,54,110,.36,'M33 102q8 3 15-5m-5 5q8 3 17-5'],[32,95,91,.36,'M48 97q21-4 41-19M60 97q20-4 41-19'],[41,97,66,.3,'M89 78q2-6 3-23m9 23q2-6 1-23']];
   function pin(x,y,c,s){return e('cast',x+2,y,5,1)+p(c,'M'+x+' '+y+'c-4-7-8-9-8-15a8 8 0 0 1 16 0c0 6-4 8-8 15z')+o('paper',x,y-15,5)+t('text',x,y-12,s,8);}
   function leg(a,b,x,y,dx,dy){return mv(run(a,b,'scale'),org(x,y),l('accent-strong',2.4,'M'+x+' '+y+'l'+dx+' '+dy));}
   function wood(x,y){return p('grass2','M'+x+' '+y+'q-7-1-5-7q0-6 6-5q3-7 9-3q7-3 8 4q6 2 2 7q0 6-7 4q-6 5-13 0z');}
   return[8,r('hill',-20,-150,160,450)+p('hill2','M-20 96q30-8 40 24t50 30 70-10v160H-20Zm80-246q0 110 40 130t40 30v-160Z') +
     l('water2',11,river)+l('water',8,river)+p('water2','M34 58q-2-18 18-20t32 12-2 32-28 6-20-30Z')+p('water','M37 58q-1-15 16-17t28 11-2 28-24 5-18-27Z') +
     l('dash',3.4,way)+l('border-strong',.8,way,'stroke-dasharray="3 3"') +
     wood(24,48)+wood(96,128)+wood(78,-40)+wood(16,176)+l('tile',5,'M80 28h36',dash('7 21')) +
     l('muted',1.4,'M22 116L98 44','stroke-dasharray="3 4"'),
    mv(FADE,'',leg(8,18,22,116,32,-6)+leg(18,34,54,110,41,-19)+leg(34,50,95,91,3,-47)+W.map((q,i)=>mv(run(q[0],q[0]+5,'scaleY'),org(q[1],q[2]),tower(q[1],q[2],q[3]))+(i?mv(show(q[0]+4),'',l('iron',.7,q[4])):'')).join('')),
    pin(22,116,'navy','A')+pin(98,44,'copper','B')];
  },

  'dynamic-line-rating-simulator':()=>{
   var hot='0%,18%,66%,100%{transform:none}38%,46%{transform:scaleY(1.45)}',A='M30 77q30 14 60 0',B='M27 65q33 13 66 0',out='m-2 77-18 5m142-5 18 5M1 65l-21 7m139-7 21 7';
   function wires(c,w){return mv(hot,org(0,77),l(c,w,A))+mv(hot,org(0,65),l(c,w,B))+l(c,w,out);}
   function gust(x,y,w){return mv('0%{'+T(-26)+';opacity:0}15%{opacity:.9}32%,100%{'+T(34)+';opacity:0}','animation-delay:-'+w+'s',l('dash',2,'M'+x+' '+y+'h20c5 0 6-6 2-7M'+(x+6)+' '+(y+4)+'h20'));}
   return[10,sky(),mv('0%{transform:rotate(-42deg)}88%,100%{transform:rotate(42deg)}',org(60,150)+'animation-timing-function:linear',sun(60,24,8)),
    cloud(14,30,.8)+hills()+ground(112)+l('steel',1,'M14 46q46 11 92 0m-92 0-34 6m126-6 34 6')+tower(14,112,1)+tower(106,112,1)+e('cast',61,112,6,1)+l('iron',1.4,'M60 112V94m0 6h5')+mv('0%,46%,74%,100%{transform:none}54%,66%{transform:rotate(7deg)}60%{transform:rotate(3deg)}',org(38,114),tree(38,114,.7)),
    wires('iron',1.6)+mv('0%,18%,66%,100%{opacity:0}38%,46%{opacity:1}','',wires('negative',1.8)),
    mv('0%,100%{transform:none}50%{transform:scaleX(-1)}',org(60,0)+'animation-duration:1s',l('iron',1,'M53 94H67')+o('copper',53,94,2)+o('iron',67,94,2))+gust(30,62,6)+gust(38,78,6)+gust(24,98,5)];
  },

  'cable-designer-simulator':()=>{
   var hot='0d1648 241a58 4a1d6e 74246a a02c60 c44a4a e06a38 f5922f fbbf56'.split(' '),core='M0-5.2h0M4.5-2.6h0M4.5 2.6h0M0 5.2h0M-4.5 2.6h0M-4.5-2.6h0M0 0h0',
    fem=['M76 185l-6-7-1-8 1-6 4-5 6-3 6 1 5 3 4 6 0 7-2 8-8 5zM72 193l6 8-1 9-6 6-7 3-6 0-6-3-4-5 0-6 2-6 5-5 8-3zM117 208l-2 6-5 4-6 1-7-1-7-5-3-8 3-9 8-5 9 2 6 3 4 6zM184 188l7 0 6 4 2 7-4 7-6 3-7-2-4-7 1-7z','M31 154l23-15 28-7 29 4 49 21 5-1 22 2 6 3 7 1 12 8 8 13 4 14-2 16-17 19-17 5-19 3-3-1-24 7-16 8-4 0-11 6-39 0-22-6-14-6-10-13-7-14-1-9-3-7 2-10-1-9 2-4 3-16z|M70 154l9-4 9 1 9 4 15 15 5 7 10 10 4 7 2 12-1 5-9 11-18 10-14 3-23-2-9-5-3 0-9-5-7-9-1-11 7-19 10-14zM182 179l13 2 9 8 2 12-6 11-9 5-14-1-10-8-5-9 5-13z|M70 178l3-13 8-5 4 0 4 2 5 10 0 10-6 6 3 3 6-2 10 4 8 10 1 5-3 5-9 5-6-1-8-4-9-10-2 7-9 6-6 1-10-3-3-4-1-5 6-9 7-4 11-2z','M20 114l11 0 16-3 51-2 72 6 35 6 29 7 16 10 13 5 17 13 0 92-6 15-6 5-9 19-15 12-31 17-9 7-12 3-38 17-44 5-39-4-41-13-35-20-3-5-20-17-12-26 0-117 11-8 24-10 3-3z|M69 128l26-1 42 5 54 11 20 7 7 5 19 19 9 25-4 22-3 8-11 15-4 8-14 8-8 7-28 14-7 1-27 12-51 5-21-3-29-13-26-18-8-14-11-16-8-33 4-9 1-15 15-21 21-18z|M26 170l24-17 29-8 12-1 32 6 36 10 7 0 21 4 13 5 9 7 10 19-2 15-5 11-9 10-73 31-19 3-1 1-24 1-11-1-25-8-15-9-10-13-1-5-5-10-2-16 2-18z|M61 167l3-6 7-6 8-3 9 1 8 3 21 14 39 19 6-7 20-3 12 3 8 7 3 11-5 12-8 6-17 2-7-3-11 2-5-1-5 6-22 15-14 6-20 2-22-3-17-9-14-16-2-20 8-16 12-13z|M66 181l2-11 4-6 8-5 5 0 5 2 5 5 4 8 1 6 16 12 6 8 1 9-4 8-7 6-9 2-28-3-9 2-9-2-6-4-4-6-1-7 3-7 5-6 10-7zM186 193l6 3-1 5-3 3-4 0-4-4 2-5z|M79 177l-1-8 2-3 5 1 2 3 0 4-3 5zM67 199l5 4-2 6-5 3-8-2-1-4 2-4zM109 210l-2 2-6 0-8-6 2-6 6-1 9 6z','M280 680l-320 0 0-563 21-7 17 0 14-5 20 0 11-2 61-1 68 2 20 3 15 0 30 5 13 0 30 9z|M-40 640l0-494 12-8 21-6 8-5 24-8 94-4 82 7 32 7 17 9 13 5 17 13 0 470-3 3-77 40-80 10-77-6z|M54 131l41-3 42 3 55 7 28 9 25 16 13 10 19 32 3 11 0 138-45 71-26 17-48 21-43 12-70-18-5 0-57-34-26-31 0-204 15-18 9-6 11-10 29-16z|M-17 210l16-29 17-18 15-10 44-11 17-1 72 8 24 4 30 14 12 10 13 22 5 22 0 23-16 51-25 33-47 30-43 12-45-4-22-9-18-10-16-12-20-25-16-37-1-6 1-5-2-32z|M64 157l5-4 10-3 10 0 30 7 22 3 17 4 28 3 13 4 9 6 8 10 5 9 3 19-1 6-10 24-13 20-26 23-32 19-47 4-31-7-26-14-8-11-13-14-9-27 2-33 6-11 2-7 14-16 15-8 5-1 7-4z|M66 162l7-5 7-2 7 0 16 9 1 2 13 5 39 10 3-2 13 0 4-2 19 4 8 6 5 11-2 18-17 19-3 0-30 21-22 12-23 6-34-2-27-13-14-12-7-15-1-12 2-16 3-9 11-12 15-12z|M65 182l3-12 4-6 4-3 9-1 5 1 5 5 6 12 9 6zM49 226l-7-12 1-10 4-8 14-10zM184 188l7 2 4 3 2 6-1 7-7 7-12 1-6-3-4-4 0-7 5-3 3-5zM105 247l-13 2-11-2-12-3zM137 202l3 6 4 4-2 12-12 13-5 3z|M75 186l-1-11 1-6 6-5 5 1 5 6 1 9-4 9 10 1 14 7 5 5 3 7-2 8-6 6-9 3-27-4-10 1-8-3-5-4-3-5 0-6 12-11 11-3 2 1 6-3z'];
   function hue(i,d){return '<path fill="#'+hot[i]+'" d="'+d+'"/>';}
   return[10,sky()+at(0,-78,1,hills())+r('wood',-20,44,160,300)+p('wood2','M-20 44H140v7q-40 5-80 2t-80 3Z')+r('grass',-20,40,160,5)+tree(106,41,.9)+p('wall2','M13 45H72l-6 76H19Z')+
     l('copper2',.8,'M18 62h0m9 3h0m12-4h0m17 3h0m8 7h0M22 78h0m40 10h0m-39 4h0m40 14h0M26 118h0m18-1h0m14 1h0',' opacity=".6"')+r('tile',22,54,42,2.6)+l('wood2',2.4,'M-8 74h0m10 34h0m76-40h0m44 6h0m-46 44h0m40 8h0m-120 22h0m70-6h0'),
    mv(FADE,'',mv(show(18),'',hue(0,'M-20 45H140V340H-20Z'))+'<g transform="scale(.5)">'+fem.map((s,k)=>mv(show(20+k*11),'',s.split('|').map((d,i)=>hue(i+1,d)).join(''))).join('')+
     mv(show(8),'','<path stroke="#fff" stroke-opacity=".34" d="M81 199l5-9-12 0 0-1-10-4 1-3-13 4-4-19-15 7-23-16 20-17 23-21 16 15-14 7-2-22 21-11 23 1-16 14 14 8 13 12 6-17 27-3 21 25 23 16 5-23 31 3 18 28-11 25 5 22-18 24 29 26 6-26-35 0-16-17-10 11-3 19-9 28 32 45-66-14-6-43 5-30 11-20-20 2-8 10-14 7-21 0-21 0-21 0-10 0-17-3-23-3-5-32 29 1-11-20 20 5-9 15-10 16-19-17-8-28 25-18-13-33 32-1 1 17 1 17 17 9-4-15 12 2-1-12 13 9 1-16 14 2-2-13-7-15-6 13-15-2-24 4 6-34 18 30 10-30 11 19 12-19 11 20 24-1 20 15 29-5 33-1 40-1 10 31-14 25 15 26 4 22-25-1-19-12-2-15-5-13 7-14 6 16 8 16 26 1 26-26-27-25-32-3 22-28 37 16-27 15M77 221l2 12 11 9-21 11 10 23-40 9-40 20-16-37 30-2 26 19 11-26 29 17 16 37 19 45 17 69-39 136 107-53 15-107-5-73 13-38-45-7-34 31-30-27-2-23 26 7 23-13 8-18 6-16-10-15-7-14-2-21-18-2-20-7 22-9 23-9-31-7-11 11-3 14 0 13 10 6 9 5 4 12 11 5 2 15-12-9-8 11 9 18-17 9-14-10-17 15 17 9-32 10-17 31 10 38 0 49-30 65 50 104 108 117-1-170-68-83 83-24-52-41-48-4-42 36-59 10 20-38-3-38-70 32 39-55 14-39 8-27 16-14-11-4 13-6-2 10 1 17-6 17 18 0-2-17 21 11 0-11 10-9 13-8-2 17 4 15-15 19 34 13-18 24-23 32-42-17 32-21-23-22-7-26-11-20-9-18-14 15-15 32-23-43 33-21 18-19 22-11 9 8-11 8 7 13-16 2 4 16-14 0M92 225l-15-4 8-5-3-5 1-6-2-6 6-5-1-4 10-3 0-2 11 0 10-5 20-6-1 17 19-15 17-3 13-8 15 4 0-12-10-15 13-24 18 27-7 21 25 7-19 9-13-2-14 2-8-17 15-8 14 9-14 3 7 11-5 9 10 4-7 7 9 8-1 14-14 5-12-3-13 2 15 12 26 6-8 26 37 0 36 40-71 20-47 32-19-46-48-3-33-6M103 176l14-9-8-11-1-12 23-2 8 16 16 18 7-27 8-30-27-29-22 19-7 18-19 5 2-22 18-20 6 19M107 185l-4-9 14 4 1 9 9-3-2 12 15 5 17-6 16-7-1-17 9 9 4-17M29 124l-30-34-2 35-14 25 2 26-25-13 23-13 27 8 21 0 13-6-14-11-33-16-37 1 23 24M46 224l2 18 8-13 13 13-1-14 11 5M37 225l9-1-8 18 12 17 19-6 25 4M39 215l-17-10M90 242l13-13 8 13 3-15 11 8 0 17 12 21 40 12-17-25 26-3-18-15-26 1-17-8-2-15 10 5-6-16 14 5 10-6 13 3 14 1 9 12 2-9 10 12 1-17 13 12 20-2 17 24 8-23 22 12-30 11 30 23-36 3-22 22-15-22-21-13 29-13-2-22M111 242l0 24 14-14M127 209l13-6 1 11M30 141l25 1-11 10M120 680l-28-117-132-43 82-61 89-32-59-33-39-28-73-6 53 44-53 36 82 19-29-55M40 680l52-117-132 37M-7 204l-33-13 25-15 26 9-1-27M-40 225l38 11 15 30 19-7M209 330l71 26-66 47 66 71-81 36 81 124M280 310l-58-18M177 285l30-15M143 316l-29 42-42-13-39 21M131 427l31-65M258 221l22-19-26-3-21 21M39 285l-9 43-31-23-39 6 23-43-23-1M280 173l-41 0M214 403l66 4M143 90l-2 34-10 18-17-15-17-17M113 289l24-16M31 158l2 16-2 16 12 3-1-11 6-15 8-13 5 6-13 7 12 5-8 14-10-4M68 151l-12 3M69 135l9 11 5-9 7 10 18-3 12 9-11 3-10-2 9-10M193 182l7-13M200 210l14-2 14-10-16-5 8-11M221 145l-21 12M160 260l-18-17M187 224l2 14-21 4-15-19 11-12 7-9-14-5-21-6-11 7M178 212l-4 14-21-3M199 510l81 44M21 239l5-18M155 176l18 14M-3 125l-37-35M151 208l6-11M90 147l5-15-12 5M117 167l-13-3 5-8M120 153l19 5-2 16-10 12M172 173l-10-24 28-7-20-23 5-29 28 28 8-28 32 27 37-27M243 117l5-27M69 135l12-11-13-2 1 13"/>')+'</g>'),
    l('blade',.9,'M13 45l6 76h47l6-76',dash('3 2')+' opacity=".8"')+[[41,84],[30,103.5],[52.5,103.5]].map(q=>at(...q,1,o('hair',0,0,11)+o('s-copper',0,0,9.3,'stroke-width="1.5" '+dash('1 .75'))+o('blade',0,0,8.3)+o('copper2',0,0,5.8)+l('copper',2.6,core,'transform="scale(.75)"'))).join('')+
     at(94,99,1,o('hair',0,0,8.5)+o('steel',0,0,7.4)+[0,120,240].map(a=>'<g transform="rotate('+a+')">'+o('blade',0,-3.7,3.3)+o('copper',0,-3.7,1.9)+'</g>').join(''))+
     mv('0%,18%{opacity:0}60%,88%{opacity:1}96%,100%{opacity:0}','',[[41,84],[30,103.5],[52.5,103.5]].map(q=>at(...q,.75,l('amber',2.6,core))).join(''))+
     card(8,5,58,23)+hot.map((c,i)=>'<path fill="#'+c+'" d="M'+(13+i*5.3)+' 11h5.4v6h-5.4z"/>').join('')+t('mono text',18,25.5,'20°',7)+t('mono text',55,25.5,'90°',7)+
     mv('0%,20%{'+T(-44)+'}58%,90%{transform:none}100%{'+T(-44)+'}','',p('panel s-ink-line','M58 12l-2.6-4h5.2Z','stroke-width="1.2"'))];
  },

  'substation-designer':()=>{
   var W='stroke-width=".9"',C=[-7,0,7],lay='translate(0,24px) scale(1,.56) rotate(30deg) scale(.9)';
   function P(u,v,h){return (60+.779*u-.45*v).toFixed(1)+' '+(84+.252*u+.436*v-(h||0)).toFixed(1);}
   function L(){return 'M'+[].map.call(arguments,q=>P(...q)).join('L');}
   function quad(c,u,v,w,d,h){return p(c,L([u,v,h],[u+w,v,h],[u+w,v+d,h],[u,v+d,h])+'Z');}
   function box(c,u,v,w,d,h,g,top){
    g=g||0;
    return quad(top||c,u,v,w,d,h)+(top?'':p('shine',L([u,v,h],[u+w,v,h],[u+w,v+d,h],[u,v+d,h])+'Z'))+p(c,L([u,v+d,g],[u,v+d,h],[u+w,v+d,h],[u+w,v+d,g])+'Z')+p(c,L([u+w,v+d,g],[u+w,v+d,h],[u+w,v,h],[u+w,v,g])+'Z')+p('shade',L([u+w,v+d,g],[u+w,v+d,h],[u+w,v,h],[u+w,v,g])+'Z');
   }
   function rise(a,v,b){return mv('0%,'+a+'%{transform:skewY(17.9deg) scaleY(0) skewY(-17.9deg);opacity:0}'+(a+1)+'%{opacity:1}'+(a+7)+'%,100%{transform:none}','transform-origin:'+P(0,v).replace(' ','px ')+'px',b);}
   function row(a,u,v,h){
    return rise(a,v,C.map(c=>quad('cast',u+c-1.4,v-1.4,5,2.8)).join('')+l('steel',1.1,C.map(c=>L([u+c,v],[u+c,v,h-6])).join('')+L([u-9,v,h-6],[u+9,v,h-6]))+l('copper2',1.9,C.map(c=>L([u+c,v,h-6],[u+c,v,h])).join(''),dash('1.1 .35'))+l('blade2',1.2,C.map(c=>L([u+c,v-1.5,h+.4],[u+c,v+1.5,h+.4])).join('')));
   }
   function gantry(a,u,v,w,h){
    var s='';for(var i=0;i < h-2;i+=3) s+=[-w,w].map(q=>L([u+q-1.1,v,i],[u+q+1.1,v,i+3],[u+q-1.1,v,i+3])).join('');
    return rise(a,v,l('steel',.9,[-w,w].map(q=>L([u+q-1.1,v],[u+q-1.1,v,h])+L([u+q+1.1,v],[u+q+1.1,v,h])).join('')+L([u-w,v,h],[u+w,v,h])+L([u-w,v,h-2.4],[u+w,v,h-2.4]))+l('steel',.5,s+each(w,i=>L([u-w+i*2,v,h],[u-w+i*2+1,v,h-2.4],[u-w+i*2+2,v,h]))));
   }
   function wire(q){return C.map(c=>L(...q.map(k=>[k[0]+c*(k[3]||1),k[1],k[2]]))).join('');}
   var bay=r('blade2 s-steel',-11,-17,22,2,0,'stroke-width=".5"')+l('blue',.9,'M-7-25V18M0-25V18M7-25V18')+l('steel',1,'M-9-9H9M-9-1H9M-9 7H9M-9 15H9')+l('accent-strong',2.6,'M-7-9h0m7 0h0m7 0h0M-7 7h0m7 0h0m7 0h0M-7 15h0m7 0h0m7 0h0')+l('accent-strong',2.2,'M-7-3v4m7-4v4m7-4v4','stroke-linecap="butt"'),
    tx=r('paper s-steel',-13,-9,26,18,0,W)+r('steel',-10,-5,3,10)+r('steel',7,-5,3,10)+r('pale s-accent-strong',-7,-6,14,12,0,W)+l('accent-strong',2.2,'M-4.5-3h0m4.5 0h0m4.5 0h0M-3 3h0m3 0h0m3 0h0'),
    hall=r('paper s-accent-strong',-9,-13,18,26,0,'stroke-width="1.2"')+l('steel',.7,'M-9-13 9 13M9-13-9 13')+r('pale s-accent-strong',-6,-9,4,3,0,W),
    set=[[25,-13,-24,.42,bay],[60,17,26,.8,tx],[94,-29,20,.7,hall]];
   function fence(q){return p('shine',L(...q)+L(...q.slice().reverse().map(k=>[k[0],k[1],5])).replace('M','L')+'Z')+l('steel',.5,L(...q.map(k=>[k[0],k[1],5]))+q.slice(1).map((k,i)=>each(9,j=>{var x=q[i][0]+(k[0]-q[i][0])*j/8,y=q[i][1]+(k[1]-q[i][1])*j/8;return L([x,y],[x,y,5]);})).join(''));}
   return[11,r('hill',-20,-150,160,450)+p('hill2','M-20 0q60-30 160-14V-60Q60-80-20-40ZM-20 150q70-24 160 4v60q-90-30-160 0Z')+tree(10,28,.9)+tree(111,160,1.1),
    mv(FADE,'',mv('0%,48%{opacity:1}52%,100%{opacity:0}','opacity:0',card(8,114,104,28)+set.map(q=>at(q[0],q[4]===bay?129:128,q[3],q[4])).join(''))+
     mv('0%,48%{transform:none}58%,100%{transform:'+lay+'}',org(60,60)+'transform:'+lay,at(60,60,1,r('paper s-accent-strong',-44,-51,88,102,0,'stroke-width="1.2"')+l('pale',.4,each(8,i=>'M'+(i*11-38)+'-51V51')+each(9,i=>'M-44 '+(i*11-44)+'H44'))+r('none s-accent-strong',-41,-48,82,96,0,'stroke-width=".7" stroke-dasharray="4 1.5 1 1.5"')+r('pale',-41,38,82,7)+r('pale',-8,45,8,6)+
       l('blue',.9,'M-26-3H32M-26 0H32M-26 3H32M10 3V20M17 3V20M24 3V20')+r('steel',-28,-6,2,12)+r('steel',32,-6,2,12)+l('steel',1,'M8 10H26')+l('accent-strong',2.4,'M10 10h0m7 0h0m7 0h0')+at(17,-24,1,bay))+
      set.map((q,i)=>mv('0%,'+(4+i*14)+'%{'+T(q[0]-60-q[1],(i?128:129)-60-q[2])+' scale('+q[3]+')}'+(7+i*14)+'%{'+T(q[0]-60-q[1],(i?120:112)-60-q[2])+'}'+(14+i*14)+'%,100%{transform:none}',org(60+q[1],60+q[2]),at(60+q[1],60+q[2],1,q[4]))).join(''))+
     mv('0%,45%{opacity:1}48%,100%{opacity:0}','opacity:0',mv(set.map((q,i)=>(i?i*14+1+'%,':'0%,')+(4+i*14)+'%{'+T(q[0],128)+'}'+(7+i*14)+'%{'+T(q[0],i?120:112)+'}'+(14+i*14)+'%{'+T(60+q[1],60+q[2])+'}').join('')+'100%{'+T(70,82)+'}','',p('panel s-ink-line','M0 0V14l3.4-3 2.4 5.4 2.6-1.2L6 10h4.6Z','stroke-width="1.2"')))),
    mv(FADE,'',mv(show(59),'',quad('wall2',-44,-51,88,102)+quad('road',-44,38,88,7)+quad('road',-8,45,8,6)+l('dash',.6,L([-42,41.5],[42,41.5]),dash('3 3'))+quad('wall',4,17,26,18)+quad('cast',-19,8,5,27)+fence([[-44,51],[-44,-51],[44,-51]]))+
     gantry(62,-13,-41,11,22)+gantry(62,17,-41,11,22)+row(64,-13,-33,13)+row(64,17,-33,13)+row(66,-13,-25,15)+row(66,17,-25,15)+row(68,-13,-17,13)+row(68,17,-17,13)+
     gantry(70,-27,0,0,17)+rise(70,0,[-3,0,3].map(k=>l('steel',.8,L([-27,k],[-27,k,14])+L([33,k],[33,k,14])+L([3,k],[3,k,14]))+l('blade2',1.3,L([-28,k,15],[34,k,15]))).join(''))+
     rise(74,20,box('wall',-38,7,18,26,11,0,'navy')+box('blade2',-34,11,4,4,13,11)+l('win',3,L([-36,33,6],[-26,33,6]),dash('2.4 1.8'))+p('iron',L([-24.5,33],[-24.5,33,7.5],[-21.5,33,7.5],[-21.5,33])+'Z'))+
     row(72,17,10,13)+
     rise(76,26,box('steel',7,21,3.4,10,8,1)+box('steel',10.4,20,13,12,10,0)+box('steel',23.4,21,3.4,10,8,1)+l('iron',.6,L([24.6,31,1.5],[24.6,31,7.5])+each(5,i=>L([26.8,22.5+i*2,1.5],[26.8,22.5+i*2,7.5]))+each(4,i=>L([7.7+i*.8,31,1.5],[7.7+i*.8,31,7.5])))+l('steel',3.4,L([12,29,14],[22,29,14]))+l('shine',1,L([12,29,15],[22,29,15]))+
      l('copper2',2,[12.5,17,21.5].map(u=>L([u,23,10],[u,23,18])).join('')+[14,17,20].map(u=>L([u,30.5,10],[u,30.5,13])).join(''),dash('1.1 .35')))+
     mv(show(84),'',l('steel',.5,wire([[-13,-230,64],[-13,-41,20],[-13,-33,13.5],[-13,-25,15.5],[-13,-17,13.5],[-13,0,15]])+wire([[17,-230,64],[17,-41,20],[17,-33,13.5],[17,-25,15.5],[17,-17,13.5],[17,0,15],[17,10,13.5],[17,23,18.5,.65]])))+
     mv(show(59),'',fence([[-44,51],[44,51],[44,-51]])))];
  },

  'pscad-scripter':()=>{
   var wave='M0 9q6-15 12 0'+each(13,()=>'t12 0');
   return[7,sky(20,14)+desk(112)+laptop(r('panel',14,76,92,22,1.5)+l('border-strong',.8,'M14 87h92M37 76v22M60 76v22M83 76v22')),
    mv(FADE,'',code([['accent',16,30],['accent2',22,42],['accent',22,26],['muted',16,34]],4)) +
     '<svg x="14" y="76" width="92" height="22" viewBox="0 -2 92 22">'+mv('to{'+T(-24)+'}','animation-timing-function:linear;animation-duration:2.5s',[['accent',0],['gold',-8],['accent2',-16]].map(q=>at(q[1],0,1,l(q[0],1.6,wave))).join(''))+'</svg>',
    mv(STAMP,org(86,106),'<ellipse cx="85" cy="104" rx="31" ry="10" fill="#FCD419" stroke="#0B1838" stroke-width="1.2"/><g fill="#0B1838">'+t('',72,108,'PS',11)+t('',95,108,'CAD',11)+'</g><path d="M80 108v8l2-1.8l2 3l1-.6l-2-3h3z" fill="#fff" stroke="#0B1838" stroke-width=".7"/>')];
  },

  'powerfactory-scripter':()=>[7,sky(74,14)+desk(112)+laptop(r('border-strong',60,47,.8,54)),
    mv(FADE,'',code([['accent',16,26],['accent2',21,32],['accent',21,22],['muted',26,24],['accent2',21,28],['accent',16,20]],4) +
     mv(run(30,36),org(84,0),r('accent-strong',68,56,32,2.6,1))+mv(show(35),'',l('accent',1.5,'M84 58v4m0 13v5')+o('s-accent',84,65.5,3.5,'stroke-width="1.5"')+o('s-accent',84,71,3.5,'stroke-width="1.5"'))+mv(run(38,44),org(84,0),r('accent-strong',68,80,32,2.6,1))+mv(show(45),'',l('accent',1.5,'M74 83v6m18-6v6')+p('gold','M71 88h7L74 93zm18 0h7L92 93z'))),
    mv(STAMP,org(94,104),'<g transform="rotate(-8 94 104)">'+r('cast',80,91,30,30,4)+'<rect x="78" y="89" width="30" height="30" rx="4" fill="#0052CC"/>'+t('',92,109,'PF',17).replace('class=""','fill="#fff"')+'<path d="M108 105v10a4 4 0 0 1-4 4h-10z" fill="#E4002B"/></g>')],

  borrowingcapacity:()=>{
   function by(a){return '0%,100%{transform:'+a+'}46%,76%{transform:none}';}
   function lamp(y,c,f){return o('shade',87,y,2.6)+mv(f,c === 'mint'?'opacity:0':'',o(c,87,y,2.6));}
   return[8,sky(60,40)+hills()+board(14,10,90,18,112)+ground(112,1)+tree(66,113,.8)+e('cast',34,112,32,2) +
    r('wall2',6,104,54,8)+r('wall',9,72,48,32)+r('iron',27,82,12,22)+r('wall2',6,68,54,5)+p('wall','M4 68L33 50L62 68Z')+p('shade','M33 50L62 68H33Z')+o('amber',33,62,4)+t('paper',33,64,'$',7) +
    [13,21,41,49].map(x=>r('wall',x,74,5,29)+r('shade',x+3,74,2,29)+r('wall2',x-1,73,7,2)+r('wall2',x-1,102,7,2)).join('')+house(94,112,.9)+l('dash',2,'M85 118v13','stroke-linecap="butt"'),
    r('border-strong',20,16,78,6,3,'opacity=".6"')+mv(by('scaleX(0)'),org(20,0),r('accent',20,16,62,6,3))+l('gold',2,'M83 13v12') +
     mv(by('translate(-88px,0px)'),'',at(35,0,1,van('navy',by('rotate(-1450deg)'),o('amber',15,113,4.6)+t('paper',15,116,'$',8)))),
    l('iron',2,'M87 138V124')+r('iron',83,104,8,21,2.5)+lamp(108,'negative','0%,38%{opacity:0}40%,80%{opacity:1}82%,100%{opacity:0}')+o('shade',87,114.5,2.5)+lamp(120.5,'mint','0%,38%{opacity:1}40%,80%{opacity:0}82%,100%{opacity:1}')];
  },

  'costofliving-comparator':()=>{
   function basket(x){
    return at(x,123,.95,e('cast',3,-1,19,2)+l('copper2',2,'M-15-17c0-29 30-29 30 0')+p('mint','M-3-17c-4-4-2-9 2-8c1-5 8-5 8 0c4 0 5 5 2 8z')+p('paper','M-13-15v-13l2.5-4h5l2 4v13z')+r('blue',-13,-25,10,5)+l('amber2',4.5,'m8-16 5-16')+o('tile',1,-18,3.8) +
     p('copper','M-17-17h34L13.5-1Q13 0 12 0h-24q-1 0-1-1Z')+l('copper2',1,'M-15-12.5H16m-33 4h32m-29 4h28',dash('3 2'))+p('shade','M8-17h9L13.5-1Q13 0 12 0H7Z')+r('copper2',-19,-19,37,3.2,1.5));
   }
   return[8,sky(48,4)+hills()+ground(104)+block('far',58,104,9,40)+p('wall','M22 96 23 48h3l1.5 48Z')+p('shade','M25 48h1l1.5 48H25Z')+p('wall2','M12 90h25l-4 8H16Z')+r('wall',10,98,29,6)+r('copper2',22,45,6,3,1)+p('amber','M22 45q-2-5 3-11Q29 40 27 45Z') +
     block('blue',68,104,14,48)+p('teal','M82 104V62l12-14v56Z')+l('win',1,'M83 74h11M83 84h11M83 94h11','opacity=".5"')+block('navy',94,104,13,60)+block('pale',107,104,14,38) +
     desk(120)+basket(21)+basket(79),
    mv(FADE,'',mv(drop(8),'',coin(41,124))+each(5,i=>mv(drop(16+i*9),'',coin(99,124-i*3.2))))];
  },

  dcasimulator:()=>{
   var y=[44,40,43,36,31,34,41,45,40,33,28,30,23,18];
   return[7,sky()+desk(116)+board(8,8,102,50,116)+l('border-strong',.8,'M14 22h90M14 34h90M14 46h90','stroke-dasharray="2 2"') +
    each(13,i=>{var a=Math.min(y[i],y[i+1]),h=Math.abs(y[i]-y[i+1]),u=y[i] > y[i+1]?'accent2':'negative';return l(u,.9,'M'+(17+i*7)+' '+(a-1-i*5 % 4)+'V'+(a+h+1+i*7 % 3))+r(u,15+i*7,a,4,h);})+e('cast',62,117,54,2) +
    each(5,i=>coin(8+i*22,118,i*2+1)),
    mv('0%,86%{opacity:1}94%,100%{opacity:0}','',each(5,i=>{
     var a=4+i*13,x=17+i*21,z=y[i*3+1];
     return mv(drop(a),'',coin(8+i*22,114.8-i*6.4))+mv(pop(a+8),org(x,z),o('gold s-panel',x,z,2.8,'stroke-width="1.2"'));
    }))];
  },

  financingvscash:()=>{
   function pan(x,b){return mv(sway(-5),org(x,40),l('steel',.9,'M'+(x-20)+' 84L'+x+' 40L'+(x+20)+' 84')+e('amber2',x,84,21,3)+b+p('amber','M'+(x-21)+' 84A21 3 0 0 0 '+(x+21)+' 84Q'+(x+16)+' 94 '+x+' 94T'+(x-21)+' 84Z')+p('shade','M'+(x+4)+' 87Q'+(x+16)+' 86 '+(x+21)+' 84Q'+(x+16)+' 94 '+x+' 94Z'));}
   return[6,sky(74,12)+desk(114)+e('cast',62,115,26,1.8)+p('amber2','M40 115q2-7 15-8 3-3 3-9h4q0 6 3 9 13 1 15 8Z')+r('amber',57.5,36,5,64,1)+r('shade',60,38,2,62),
    mv(sway(5),org(60,38),p('amber','M22 39q19-5 38-5t38 5v2q-18-2-38-1t-38 1Z') +
     pan(23,'<g transform="rotate(-14 23 78)">'+r('navy',9,66,28,18,2)+p('shine','M11 66H25L17 84H9V68Z')+r('amber',12,71,6,4.5,1)+o('copper',30,79,2.4)+o('amber',33,79,2.4,'opacity=".8"')+'</g>') +
     pan(97,each(3,i=>{var u=84+i*5 % 3,v=79.5-i*6;return r('teal',u,v,25,5.6,.6)+l('mint',.7,'M'+u+' '+(v+2.8)+'h25')+r('paper',u+9,v,7,5.5)+r('shade',u+16,v,9,6);})+coin(88,68.5,2)))+o('amber2',60,37,4)+o('amber',60,37,2)];
  },

  financialfreedom:()=>{
   function there(a,b){return '0%,69.9%,100%{opacity:'+a+'}70%,99.9%{opacity:'+b+'}';}
   function leg(c,w){
    var s='animation-duration:.9s;animation-delay:'+w+'s';
    return mv('0%,100%{transform:rotate(-24deg)}50%{transform:rotate(21deg)}',org(0,-9.5)+s,l(c,2.6,'M0-10v5')+mv('0%,40%,100%{transform:rotate(3deg)}70%{transform:rotate(58deg)}',org(0,-5)+s,l(c,2,'M0-5V-1')+l('copper2',1.8,'M0-.6h1.5')));
   }
   return[12,sky()+sun(94,18,8)+p('far','M-20 130 6 66l18 22 20-30 28 38 24-34 44 48v20Z') +
    p('hill2','m-20 140 34-36 20-8 16-22 12-8 14-24 10 18 12 18 42 46v76H-20Z')+p('shade','m76 42 10 18 12 18 42 46v76H92l-10-80-12-28 8-26Z')+p('paper','m76 42 10 18-4-2-4 7-5-7-6 2 2-6Z')+l('amber',1.5,'m4 116 10-10 20-8 16-22 12-8 11-20','stroke-dasharray="2.5 3"'),
    mv('0%,100%{transform:none}50%{'+T(16)+'}','',cloud(84,82,.9))+l('iron',1.6,'M76 43V18')+mv('0%,100%{transform:none}50%{transform:scaleX(.8) skewY(9deg)}',org(76,22)+'animation-duration:1.5s',p('copper','M76 18q8-3 17 3-9 3-17 7Z')) +
     mv(along([[-22,141],[4,117],[14,106],[34,98],[50,76],[62,68],[71,51]],0,70)+'92%{'+T(71,51)+';opacity:1}97%{'+T(71,51)+';opacity:0}98%,100%{'+T(-22,141)+';opacity:0}',T(50,76)+';animation-timing-function:linear',
      mv(there(1,0),'',leg('iron',-.45)+leg('navy',0))+mv(there(0,1),'opacity:0',l('navy',2,'M-.8-9.5V-1M1-9.5V-1')+l('copper2',1.8,'M-.8-.6H.6m.4 0h1.5'))+'<g transform="rotate(7 0 -10)">'+r('tile',-6,-19,5,9,2)+l('blue',4.6,'M0-17v5')+o('skin',.6,-22,2)+p('hair','M-1.9-22q-.4-3.5 2.5-3.5T2.9-23q-1.9-.5-3.4-.2Z')+'</g>' +
      mv(sway(-9),org(1,-16.5)+'animation-duration:.9s',l('amber2',.9,'M6-14L7.5-.5')+l('blue',1.5,'m1-16.5 1.5 4 3.5-1')+o('skin',6,-14,.9))),
    ground(134)+tree(18,136,1.1)+tree(106,138,1.2)];
  },

  'global-income-tax-calculator':()=>{
   function cut(w,b){return mv('0%,24%{transform:none;opacity:1;animation-timing-function:ease-in}38%,60%{'+T(0,34)+';opacity:1}61%{'+T(0,34)+';opacity:0}62%{transform:none;opacity:0}74%,100%{transform:none;opacity:1}','animation-delay:-'+w+'s',b);}
   return[6,sky(82,18)+desk(116)+e('cast',36,117,34,1.6)+e('cast',92,117,18,2)+r('cast',8,31,60,77,2)+r('paper',5,28,60,80,2)+r('navy',5,28,60,13,2)+o('amber',13,34,3)+l('dash',2,'M20 35H43')+l('muted',1.6,'M11 48h21m-21 5h15m20-5h11m-8 5h8','opacity=".6"')+r('blue',11,59,46,8,2)+r('teal',11,88,27,9,1.5)+r('accent-strong',11,73,27,8,2),
    cut(0,r('copper',39,73,11,8,1))+cut(.3,r('amber',50,73,7,8,1)),r('copper',1,104,68,12,2)+t('blade',35,113,'TAX',8)+globe(93,82,19,116,12)];
  },

  pisahvsgabung:()=>{
   function near(a,b){return '0%,14%,92%,100%{'+a+'}38%,76%{'+(b || 'transform:none')+'}';}
   function turn(a){return 'transform:rotate('+a+'deg)';}
   function side(d,c){
    return (d < 0?'<g transform="matrix(-1 0 0 1 120 0)">':'<g>')+l(c,9,'M50 72q8 18 3 28l-21 3.5')+l('shade',.8,'M46 76q4 14 1 20.5')+l('skin',5.5,'m27 104-3.5.5') +
     mv(near(T(-8)),'',p('cast','m33 123 3.5-17h24v17Z')+p('paper','m33 122 3.5-17H60v17Z')+l(c,2,'M41 109H51')+l('muted',1.2,'M46 113h10m-10.5 3H53m-10.5 3H55','opacity=".6"')) +
     mv(near(turn(11.9)),org(15.5,64),l(c,10,'m16 73-4 25')+l('shade',.8,'m20 76-3 17') +
      mv(near(turn(-8.3)),org(12,98.5),l('shade',8,'m13 101 16 9')+l(c,8.5,'m12 98.5 16 9')+p('skin','M29 105.5 36 108q5 1.5 8.5 4.5 1 1.5-1 1.5l-5.5-.4q-6-.1-10-2Z')+l('skin',2,'M36 108q4-1 6 1')+l('shade',.5,'m38 111 5 2')))+'</g>';
   }
   return[8,sky(52,10)+person(33,52,2,34,'blue',0,near(turn(-3),turn(4)))+person(87,53,2,34,'teal','wood2',near(turn(3),turn(-5))),desk(98,30),
    side(1,'blue')+side(-1,'teal')+mv('0%,42%,84%,100%{transform:scale(1.6);opacity:0}48%{transform:scale(.92);opacity:1}52%,76%{transform:none;opacity:1}',org(60,114),'<g transform="translate(60 114) scale(1 .6)">'+o('paper s-copper',0,0,9,'stroke-width="2"')+p('copper','M0 6-6 0A3.3 3.3 0 0 1 0-4a3.3 3.3 0 0 1 5 4Z')+'</g>')];
  },

  rentvsownhouse:()=>{
   function sign(x,b,d){return e('cast',x+1,143,5,1)+l('blade',2.4,'M'+x+' 143V107')+l('blade',2,'M'+(x-2)+' 110H'+(x+22))+mv(sway(3),org(x+12,110)+'animation-duration:3s;animation-delay:-'+d+'s',l('iron',.8,'M'+(x+5)+' 110v4M'+(x+19)+' 110v4')+card(x+3,114,18,14)+b);}
   return[8,sky(30,26)+hills()+ground(112,1)+block('pale',74,112,34,82)+r('navy',72,28,38,4,1)+r('steel',94,22,7,6)+r('iron',86,100,10,12)+r('amber',83,97,16,3,1)+house(37,112,1.15),
    mv('0%,6%{'+T(-52)+'}94%,100%{'+T(136)+'}',T(34)+';animation-timing-function:linear',van('blue','0%{transform:none;animation-timing-function:linear}to{transform:rotate(2992deg)}')),
    sign(5,o('s-gold',14,121,2.5,'stroke-width="2"')+l('gold',2,'M16.5 121h6m-2 0v2'),0)+sign(92,o('gold',104,121,4.5)+t('panel',104,124,'$',8),1.4)];
  },

  superdasp:()=>[8,sky(20,40),mv('0%{'+T(-30,40)+' rotate(-9deg)}70%,100%{'+T(160,0)+' rotate(-9deg)}','animation-timing-function:linear;transform:translate(74px,20px) rotate(-9deg)',plane(0,0,1)),
    desk(114)+e('cast',38,115,26,1.8)+p('paper2','M18 54h36v6q4 3 4 9v39q0 7-7 7H21q-7 0-7-7V69q0-6 4-9Z','opacity=".55"')+r('copper2',70,64,44,34,4)+r('wall2',73,67,38,30,2)+l('copper2',1.4,'M73 78h38') +
     coin(17,109,6)+coin(39,109,8)+coin(19,113,4)+coin(37,113,5)+coin(28,114,6),
    mv('0%,10%{transform:none}38%,100%{'+T(69)+'}','animation-duration:4s;animation-timing-function:linear',mv('0%,10%{transform:none;animation-timing-function:cubic-bezier(.33,.67,.67,1)}24%{'+T(0,-52)+';animation-timing-function:cubic-bezier(.33,0,.67,.33)}38%,100%{'+T(0,9)+'}','animation-duration:4s',
     mv('0%,10%{transform:scaleY(.25)}14.5%,24%,33.5%{transform:none}19%,29%{transform:scaleY(-.1)}38%,100%{transform:none}',org(31,91)+'animation-duration:4s',o('amber2',31,91.6,7)+o('amber',31,91,7)+t('amber2',31,94,'$',10)))),
    r('shine',19,66,4,42,2)+p('glass','M18 54h36v6q4 3 4 9v39q0 7-7 7H21q-7 0-7-7V69q0-6 4-9Z','opacity=".22"')+l('paper2',2.6,'M17 54H55M18 59H54')+e('cast',94,114,24,1.5)+r('copper',70,88,44,26,4)+r('shade',104,88,10,26,4)+l('copper2',2.4,'M80 88v26m24-26v26')+p('s-iron','M86 96v5h12v-5','stroke-width="2.5"')],

  valuateeverything:()=>{
   var dots=[[22,50],[31,52],[40,41],[49,43],[68,33],[79,29],[88,24],[97,21]];
   return[7,sky()+hills()+ground(112,1)+board(8,8,102,58,112)+l('border-strong',.8,'M15 24h89M15 38h89','stroke-dasharray="2 2"')+l('muted',1.2,'M15 13v47h89'),
    mv(FADE,'',dots.map((q,i)=>mv(pop(3+i*3),org(q[0],q[1]),o('accent',q[0],q[1],2.6))).join('')+mv(run(30,44,'scale'),org(18,55),l('accent-strong',2.2,'m18 55 84-38'))+mv(pop(48),org(58,22),l('gold',1.2,'M58 22V36','stroke-dasharray="2 2"')+o('gold s-panel',58,22,4,'stroke-width="1.5"'))),
    at(26,125,1,e('cast',36,0,38,2)+p('blue','M1-7v-6q0-4 4-4l9-1Q21-27 30-27h10q7 0 15 8L65-17q6 1 6 6v4q0 2-2 2H3Q1-5 1-7Z')+p('shade','M1-10h70v3q0 2-2 2H3Q1-5 1-7Z')+p('glass','M18-19q6-6.7 13-6.7H34v7ZM36-25h4q5 0 12 6.7H36Z')+l('shade',.8,'M35-26v20m17-12q2 8-1 12')+l('shine',1,'M4-14.5H68')+r('paper',28,-16,4,1.4,.7) +
     [15,57].map(x=>o('iron',x,-5.8,7)+o('hair',x,-5.8,6)+o('steel',x,-5.8,3.4)+o('paper2',x,-5.8,1)).join('')),
    mv(sway(5),org(56,110)+'animation-duration:3s',l('ink-line',.7,'M56 110v4')+p('gold','M49.5 117l3.5-4h6l3.5 4v11h-13z')+o('panel',56,115,1.1)+t('text-inv',56,126,'$',10))];
  },

  'gantt-chart-maker':()=>{
   var bars=[[14,18,24],[38,27,26],[38,36,14],[64,45,24]],link=['M38 22h5v4m-2-2 2 2 2-2','M64 31h5v13m-2-2 2 2 2-2','M88 49h5'];
   function goal(c){return p(c,'M97 44l5 5-5 5-5-5z');}
   function trip(f){
    return '0%,3%{'+f(-30,27)+'}'+each(3,i=>{var a=3+19*i;return (a+3)+'%{'+f(-30,0)+'}'+(a+8)+'%{'+f(0,0)+'}'+(a+12)+'%{'+f(0,27-11*i)+'}'+(a+15)+'%{'+f(0,0)+'}'+(i < 2?(a+17)+'%{'+f(-30,0)+'}'+(a+19)+'%{'+f(-30,27)+'}':'92%{'+f(0,0)+'}100%{'+f(-30,27)+'}');});
   }
   return[12,sky()+hills()+ground(118)+e('cast',88,118,22,1.8)+board(6,8,106,50,118)+l('accent',9,'M7 30.5H111M7 48.5H111','opacity=".08" stroke-linecap="butt"')+l('border-strong',.8,'M14 14h90','stroke-dasharray="9 2"') +
     r('wall2',28,115,12,3)+l('amber',1.2,'M31.5 115V60M36.5 115V60M31.5 114l5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6M13 70.5H106M37 66.5H100L106 70.5M40 70.5l4-4'+each(7,()=>' 4 4 4-4')+'')+l('amber2',.7,'M34 58 14 70m20-12 46 8')+p('amber','m31 61 3-5 3 5Z')+r('iron',13,70,9,7)+r('amber',35,71,7,6,1),
    mv(FADE,'',each(3,i=>{
     var y=107-i*11,a=3+19*i;
     return mv('0%,'+a+'%{'+T(-30,11*i)+'}'+(a+3)+'%{'+T(-30,11*i-27)+'}'+(a+8)+'%{'+T(0,11*i-27)+'}'+(a+12)+'%,100%{transform:none}','',r('glass',70,y,28,11)+r('shade',88,y,10,11)+l('wall',2,'M71 '+y+'v11M80 '+y+'v11M89 '+y+'v11M97 '+y+'v11','stroke-linecap="butt"')+r('wall2',69,y,30,2));
    })) +
     mv(trip(x=>T(x)),'',mv(trip((x,y)=>'transform:scaleY('+(1+y/4)+')'),org(0,71),r('iron',83.6,71,.8,4))+mv(trip((x,y)=>T(0,y)),'',l('iron',.8,'m74 80 10-5 10 5'))+r('iron',81,70,6,2.5)),
    mv(FADE,'',bars.map((b,i)=>mv(run([3,22,22,41][i],[15,34,30,53][i]),org(b[0],0),r('accent',b[0],b[1],b[2],7,1.6))).join('')+link.map((d,i)=>mv(show([15,34,53][i]),'',l('accent-strong',1.3,d))).join('')+mv(show(54),'',goal('accent-strong')) +
     mv(show(62),'',[0,1,3].map(i=>r('negative',bars[i][0],bars[i][1],bars[i][2],7,1.6)).join('')+l('negative',1.3,link.join(''))+goal('negative')))];
  },

  'network-diagram-maker':()=>{
   var N=[[24,58],[60,32],[60,86],[97,58]];
   function note(i,a){var x=N[i][0],y=N[i][1];return mv(pop(a),org(x,y),o('cast',x+1,y+2,11.5)+o('paper',x,y,11.5)+t('text',x,y+8,i+1,13));}
   function pin(i,a,j){return mv(show(a),'',[i,j || i].map(k=>{var x=N[k][0],y=N[k][1]-7;return o('cast',x+1,y+1,3)+o('copper',x,y,2.6)+o('shine',x-.7,y-.7,1);}).join(''));}
   function thread(i,j,a,c){var A=N[i],B=N[j],y=A[1]-7,z=B[1]-7;return mv(run(a,a+9,'scale'),org(A[0],y),l('shade',1.6,'M'+A[0]+' '+(y+2)+'L'+B[0]+' '+(z+2))+l(c,1.6,'M'+A[0]+' '+y+'L'+B[0]+' '+z)+at((A[0]+B[0])/2,(y+z)/2,1,p(c,'m4 0-7-4v8Z','transform="rotate('+(z > y?36:-36)+')"')));}
   return[9,sky()+desk(107)+r('steel',3,10,114,97,3)+r('blade2',3,10,112,95,3)+r('wood',8,15,104,87)+r('shade',8,15,104,3)+l('wood2',2,'M12 25h96M20 46h88M15 71h93M24 95h84','stroke-dasharray="0 19"'),
    mv(FADE,'',note(0,2)+note(1,16)+note(2,16)+note(3,34)+mv(show(26),'',l('text',1.4,'M60 44v28m-2.5-4 3 4 2.5-4','stroke-dasharray="3 3"'))+thread(0,1,11,'blue')+thread(1,3,29,'blue')+thread(0,2,11,'blue')+thread(2,3,29,'blue')+mv(show(50),'',thread(0,2,48,'negative')+thread(2,3,57,'negative'))+pin(0,5)+pin(1,19,2)+pin(3,37))];
  },

  's-curve-generator':()=>{
   var way=[[24,98],[33,96],[42,89],[51,80],[60,74]].map((q,i)=>(i?8+i*11:'0%,8')+'%{'+T(q[0],q[1])+' rotate(-58deg);animation-timing-function:linear}').join('');
   return[9,sky(88,12)+desk(120)+e('cast',60,121,58,2)+p('s-teal','M108 95h5q4 0 4 5t-9 11','stroke-width="3"')+p('teal','M86 89h24v27q0 5-5 5H86Z')+e('teal',98,89,12,3)+e('copper2',98,89,10.2,2)+r('copper',6,20,84,101,4)+r('paper',12,28,74,88,1)+l('gold',2.6,'M24 98q10 0 18-9t18-15'),
    mv('0%,8%{transform:none}52%,90%{transform:scaleX(0)}97%,100%{transform:none}',org(63,0)+'animation-timing-function:linear;transform:scaleX(0)',r('paper',21,68,42,34)),
    l('border-strong',.7,'M22 52h58M22 68h58M22 84h58M36 38v62m14-62v62m14-62v62m14-62v62','opacity=".8"')+l('muted',1.4,'M22 38v62h60')+l('accent',2.6,'M24 98c26 0 28-54 56-56')+r('steel',36,16,26,9,2)+r('blade2',42,12,14,7,3),
    mv('0%,56%{transform:scaleY(0)}62%,88%{transform:none;opacity:1}95%,100%{transform:none;opacity:0}',org(0,100),l('muted',1.2,'M60 40v60','stroke-dasharray="2.5 2.5"')+l('negative',1.8,'M67 58v15m-2-15h4m-4 15h4')) +
     mv(way+'62%,90%{'+T(10,118.7)+' rotate(0deg)}98%,100%{'+T(24,98)+' rotate(-58deg)}',T(10,118.7),r('amber',7,-2.3,34,4)+r('amber2',7,.7,34,1.6)+p('skin','M0 0L7-2.3L8 0L7 2Z')+p('hair','M0 0L2.5-.8V.8Z')+r('blade2',41,-2,4,5)+r('tile',45,-2,4,4,1))];
  },

  'swimlane-diagram-maker':()=>{
   function step(a,x,y,w){return mv(pop(a),org(x+13,y+9),r('cast',x+2,y+3,26,18,3)+r('paper',x,y,26,18,3)+r(w,x,y,5,18,2)+l('muted',1.6,'M'+(x+9)+' '+(y+6.5)+'h12M'+(x+9)+' '+(y+11.5)+'h8'));}
   function hand(a,d){return mv(show(a),'',l('shade',3,d,'transform="translate(1 2)"')+l('blade',2.2,d));}
   return[9,r('wall2',-20,-150,160,450)+l('wall',160,'M60-150V300',dash('1.2 13'))+r('water2',15,4,130,124)+r('water',18,7,130,118) +
    [46,86].map(y=>l('shade',3,'M18 '+(y+2)+'H140')+l('paper',3,'M18 '+y+'H140')+l('tile',3,'M18 '+y+'H140',dash('5 5'))).join('') +
    ['blue','teal','copper'].map((c,i)=>{var y=18+i*40;return r('cast',2,y+1,13,18,2)+r(c,0,y-1,13,18,2)+t('blade',6.5,y+12,i+1,11);}).join(''),
    mv('0%{'+T(47)+';opacity:0}5%{opacity:1}100%{'+T(150)+';opacity:1}',T(50)+';animation-timing-function:linear',l('water2',1.4,'M-24 119h-4m3 3h-5')+mv(sway(3),org(-14,120)+'animation-duration:.5s',l('skin',2,'m-14 119-8-.6m8 2.5-8 .6')) +
     [1,-1].map(d=>mv('0%,100%{transform:none;opacity:1}50%{transform:scaleX(-1);opacity:1}55%,95%{opacity:.5}',org(-2,0)+'animation-duration:1.6s;animation-delay:-'+(d+1)*.4+'s',l('skin',2,'M-2 '+(120+d*2.6)+'L3 '+(120+d*4)+'L8 '+(120+d*2.6)))).join('') +
     p('skin','M0 117q-6 .2-13 1.6v3q7 1.5 13 1.6 2-3 0-6Z')+p('navy','m-10 117-5.5.4v4l5.5.4Z')+o('copper',2,120,2.5)),
    mv(FADE,'',hand(14,'M50 29h12v24m-3-3 3 3 3-3')+hand(28,'M75 66h13v22m-3-3 3 3 3-3')+hand(42,'M99 102h8V41m-3 3 3-3 3 3')+step(4,24,20,'blue')+step(18,49,57,'teal')+mv(pop(32),org(88,102),p('cast','m90 92 12 12-12 12-12-12Z')+p('paper','m88 90 12 12-12 12-12-12Z')+l('copper',2,'M83 102l3.5 4l6-7'))+step(46,90,20,'blue'))];
  },

  'organisation-chart-maker':()=>{
   function who(a,x,y,c,hair){return mv(pop(a),org(x+16,y+16),card(x,y,32,32)+r(c,x+1,y+1,30,21,4,'opacity=".25"')+person(x+16,y+14,.9,9,c,hair)+l('muted',1.8,'M'+(x+9)+' '+(y+27)+'h14'));}
   function line(a,b,x,y,dx,dy){return mv(run(a,b,dx?'scaleX':'scaleY'),org(x,y),l('ink-line',1.6,'M'+x+' '+y+'l'+dx+' '+dy));}
   return[9,r('wall2',-20,-150,160,450)+r('cast',3,0,120,146,3)+r('blade2',0,-4,120,146,3)+r('panel',3,-1,114,138,1)+r('steel',24,140,72,4,1)+r('negative',44,137.5,16,2.5,1),
    mv(FADE,'',line(10,14,60,40,0,12)+line(14,20,60,51,-38,0)+line(14,20,60,51,38,0)+[22,60,98].map(x=>line(20,23,x,51,0,10)).join('')+line(34,38,22,90,0,16)+line(42,46,60,90,0,16)+mv(show(56),'',l('ink-line',1.6,'M98 95v23H79','stroke-dasharray="3 3"')) +
     who(3,44,6,'blue')+who(22,6,58,'teal','copper2')+who(25,44,58,'navy')+who(28,82,58,'copper')+who(37,6,102,'teal')+who(45,44,102,'navy','wood2'))];
  },

  canvasbuilder:()=>[1,sky()+desk(110)+card(4,18,110,90)+l('border-strong',1.8,'M26 19v63m22-63v63m22-63v63m22-63v63M5 82h108M26 50h22m22 0h22M59 82v25') +
    [[8,30,'amber'],[30,26,'mint'],[30,58,'blue'],[52,38,'copper'],[74,26,'blue'],[96,44,'amber'],[74,58,'mint'],[22,87,'copper'],[78,87,'amber']].map(q=>r('cast',q[0]+1.5,q[1]+2,15,15,1)+r(q[2],q[0],q[1],15,15,1)+p('shade','M'+(q[0]+15)+' '+(q[1]+10)+'v5h-5z')).join('')],

  graphvisualiser:()=>[1,sky()+desk(120)+screen(l('border-strong',1.2,'M20 44h84M20 60h84M20 76h84')+[[22,26],[39,42],[56,34],[73,54],[90,46]].map((b,i)=>r(['accent','accent2','accent','gold','accent'][i],b[0],92-b[1],12,b[1],2)+r('shade',b[0]+8,92-b[1],4,b[1])).join('')+l('muted',2,'M16 32v60h92')+l('ink-line',2.4,'m28 56 17-14 17 8 17-18 17 6'))],

  jsonvisualiser:()=>[1,sky()+desk(120)+screen(l('muted',2,'M60 46v10M30 66V56h60v10M30 80v6m60-6v6m-72 0h24m36 0h24')+r('accent',42,30,36,17,5)+t('mono text-inv',60,42.5,'{}',13).replace('font-size','font-weight:700;font-size')+r('accent2',17,65,26,13,4)+r('gold',77,65,26,13,4)+[13,37,73,97].map((x,i)=>r(i % 2?'accent-strong':'accent',x,85,11,8,2.5)).join(''))],

  'online-3d-viewer':()=>{
   function at3(x,y,z){return (60+(x-y)*.87).toFixed(1)+' '+(78+(x+y)/2-z).toFixed(1);}
   function box(x,y,z,w,d,h){
    var f=(c,a)=>p(c,'M'+a.map(q=>at3.apply(0,q)).join('L')+'Z'),X=x+w,Y=y+d,Z=z+h;
    return f('pale',[[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]])+f('blue',[[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]])+f('navy',[[X,y,z],[X,Y,z],[X,Y,Z],[X,y,Z]]);
   }
   return[1,sky(4,6)+e('cast',62,90,58,36)+box(-54,-54,-5,108,108,5)+l('paper',1.2,each(7,i=>{var k=i*18-54;return 'M'+at3(k,-54,0)+'L'+at3(k,54,0)+'M'+at3(-54,k,0)+'L'+at3(54,k,0);}),'opacity=".5"') +
    e('shade',60,92,46,24)+box(-28,-28,0,56,56,12)+box(-28,-28,12,14,56,40)+r('blue',58,64,26,14)+e('blue',71,78,13,7.5)+p('shade','M71 86A13 8 0 0 0 84 78V64H71Z')+e('pale',71,64,13,7.5)+e('navy',71,64,6.5,4)];
  },

  sankeycreator:()=>[1,sky()+desk(112)+card(4,16,110,94)+'<g opacity=".5">'+p('accent','M20 38c20 0 20-12 38-12v30c-18 0-18 12-38 12Zm44-12c18 0 18-2 34-2v18c-16 0-16 2-34 2Z')+p('accent2','M20 68c20 0 20 8 38 8v22c-18 0-18-8-38-8Zm44 18c18 0 18 4 34 4v12c-16 0-16-4-34-4Z')+p('gold','M64 44c18 0 18 8 34 8v12c-16 0-16-8-34-8Zm0 32c18 0 18-12 34-12v10c-16 0-16 12-34 12Z')+'</g>' +
    r('accent-strong',13,38,8,52,2)+r('accent',57,26,8,30,2)+r('accent2',57,76,8,22,2)+r('accent',97,24,8,18,2)+r('gold',97,52,8,22,2)+r('accent2',97,90,8,12,2)],

  'epub-to-pdf-md':()=>{
   var page='M60 34C48 24 26 22 8 27v61c18-5 40-3 52 6Z',rows='M17 40c11-2 23-1 33 4m-33 8c11-2 23-1 33 4m-33 8c11-2 23-1 33 4';
   function side(a){return '<g'+a+'>'+p('navy','M60 38 4 32v62q26-6 56 5Z')+p('paper2','M60 36c-12-9-34-11-54-6v61c20-5 42-3 54 6Z')+p('paper',page)+l('muted',2.4,rows,'opacity=".6"')+p('shade','M60 34c-4-4-8-6-12-7v60c5 1 9 4 12 7Z','opacity=".5"')+'</g>';}
   return[1,sky()+desk(99)+side('')+side(' transform="matrix(-1 0 0 1 120 0)"')+badge(5,98,53,'PDF','copper')+badge(63,98,50,'MD','teal')];
  },

  mdtopdf:()=>{
   function sheet(x,y,b){return r('cast',x+3,y+3,62,82,2)+p('paper','M'+x+' '+y+'h46l16 16v66h-62z')+p('paper2','M'+(x+46)+' '+y+'v16h16z')+b;}
   return[1,sky()+desk(120)+sheet(6,34,l('accent2',3.2,'m20 45-3 16m11-16-3 16M14 50h17m-18 6h17')+l('muted',3,'M14 72h40M14 82h34M14 92h40','opacity=".6"'))+sheet(50,38,l('accent-strong',5,'M60 54H84')+l('muted',3,'M60 66h42M60 75h36M60 84h42','opacity=".6"')+r('mint',60,92,18,16,1)+p('teal','M60 108l6-9l4 5l3-3l5 7z'))+badge(62,104,53,'PDF','copper')];
  },

  'video-trimmer-captioner':()=>[1,sky()+desk(114)+r('steel',36,68,22,12)+r('iron',6,12,82,58,5)+shot(10,16,74,50)+r('cast',24,54,46,8,3)+l('blade',2.4,'M30 58H64')+o('blade',47,40,9)+p('navy','m44 35 8 5-8 5Z') +
    r('iron',2,78,116,36,4)+r('blue',7,84,46,14,3)+r('amber',58,84,26,14,3)+r('teal',89,84,24,14,3)+l('dash',2.4,'M8 106h42m10 0h20m11 0h19')+l('blade',2.6,'M30 80v32')+p('blade','M24 76h12v4l-6 6-6-6Z') +
    l('copper',4,'M89.5 56L94 40M83.5 56L79 40')+e('s-copper',97,30,6.5,9,'stroke-width="4.5"')+e('s-copper',76,30,6.5,9,'stroke-width="4.5"')+p('blade2','m80 57 6-4 11 38Z')+p('blade','m93 57-6-4-11 38Z')+o('iron',86,62,2)],

  videotogif:()=>[1,sky()+desk(120)+r('cast',-6,34,132,66)+r('hair',-6,30,132,66)+l('dash',6,'M-4 37H126M-4 89H126',dash('6 6'))+shot(-28,45,40,36,1)+shot(16,45,40,36,2)+shot(60,45,40,36,3)+shot(104,45,40,36,4)+badge(58,88,54,'GIF','copper')],

  eggprice:()=>{
   function egg(x,y,c){return p(c,'M'+x+' '+y+'c8.5 0 15 12.5 15 22c0 9-6 14-15 14s-15-5-15-14c0-9 6.5-22 15-22z')+p('shade','M'+x+' '+y+'c8.5 0 15 12.5 15 22c0 9-6 14-15 14c9-4 12-24 0-36z')+e('shine',x-6,y+13,3,5);}
   return[1,sky()+desk(118)+e('cast',62,118,56,2.5)+p('blade2','M12 34q-1-4 4-4h88q5 0 4 4l-4 50H16Z')+p('shade','M17 36h86l-4 36H21Z')+[31,61,91,27,60,93].map((x,i)=>egg(x,i < 3?42:55,i % 2?'blade':'copper')).join('') +
    p('blade2','M4 78q8-1 12 5t22 1q5-10 11 0t22 0q5-10 11 0t22-1q4-6 12-5l-2 8q-4 18-7 32H81l-4-18-4 18H47l-4-18-4 18H13q-3-14-7-32Z')+p('shade','M6 86q4 4 37 4t71-4l-7 32H81l-4-18-4 18H47l-4-18-4 18H13Z','opacity=".8"') +
    l('ink-line',1,'m92 82-4 6')+p('gold','M74 92l7-8h12l7 8v24H74z')+o('panel',87,89,2)+t('text-inv',87,112,'$',21)];
  },

  randompicker:()=>{
   var c=['blue','amber','teal','paper','copper','navy','mint','pale'];
   return[1,sky()+desk(120)+e('cast',62,121,38,2.5)+p('iron','M56 2h8v58h4l18 60H76L60 74l-16 46H34l18-60h4Z')+o('cast',62,65,49)+o('navy',60,62,49)+c.map((k,i)=>p(k,'M60 62V19A43 43 0 0 1 90.4 31.6Z','transform="rotate('+i*45+' 60 62)"')+o('amber',60,16,2.2,'transform="rotate('+(i*45+22)+' 60 62)"')).join('')+o('paper',60,62,9)+o('steel',60,62,4)+p('tile','M50 4H70L60 26Z')];
  },

  worldclock:()=>{
   function clock(x,c,h,m){return l('iron',4,'M'+(x-11)+' 113l-3 5M'+(x+11)+' 113l3 5M'+x+' 82v-5')+l('amber2',9,'M'+(x-11)+' 83.5l2-1.5M'+(x+11)+' 83.5l-2-1')+o(c,x,100,19)+o('paper',x,100,15)+l('text',2.6,'M'+x+' 100l'+h)+l('text',2,'M'+x+' 100l'+m)+o('tile',x,100,1.5);}
   return[1,sky()+desk(120)+e('cast',62,120,58,2)+globe(60,56,36,120,9)+clock(21,'copper','-6-6','0-11')+clock(99,'teal','0-8','9 4')];
  }
 };

 function draw(panel){
  key=panel.getAttribute('data-anim');
  if (!Object.prototype.hasOwnProperty.call(ART,key) || panel.firstElementChild) return;
  var art=ART[key](),html='';
  for (var i=1;i < art.length;i++){
   html += '<svg class="ta" style="--d:'+art[0]+'s" viewBox="0 0 120 148" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+art[i]+'</svg>';
  }
  if (fresh.length) style.appendChild(document.createTextNode(fresh.join('')));
  fresh=[];
  panel.innerHTML=html;
 }

 var style;
 function init(){
  var panels=document.querySelectorAll('.tool-anim[data-anim]'),i;
  if (!panels.length || style) return;
  style=document.createElement('style');
  style.id='home-anim-style';
  style.textContent=css();
  document.head.appendChild(style);

  if (!('IntersectionObserver' in window)){
   for (i=0;i < panels.length;i++){draw(panels[i]);panels[i].classList.add('is-playing');}
   return;
  }
  var near=new IntersectionObserver(seen=>{
   seen.forEach(s=>{if (s.isIntersecting){near.unobserve(s.target);draw(s.target);}});
  },{rootMargin: '400px 0px'});
  var play=new IntersectionObserver(seen=>{
   seen.forEach(s=>{s.target.classList.toggle('is-playing',s.isIntersecting);});
  });
  for (i=0;i < panels.length;i++){near.observe(panels[i]);play.observe(panels[i]);}
 }

 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init);
 else init();
})();
