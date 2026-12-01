// Lógica de revisão da versão 1 do caderno, guardada como referência.
// Os testes de migração comparam a situação de cada ponto com o que esta lógica calculava. A página não usa este arquivo.
/*LOGICA-INICIO*/
var CAUSAS=["Não sabia","Esqueci","Confundi","Interpretei mal","Pegadinha","Desatenção"];
var LEITURAS={ac:"Acertei tendo certeza",ad:"Acertei na dúvida",ed:"Errei na dúvida",ec:"Errei tendo certeza"};
var SITS={sem:"Está sem pendência",tratar:"Falta tratar",acomp:"Está em acompanhamento",resolvido:"Está resolvido"};
var FRASES={ac:"você acertou tendo certeza",ad:"você acertou na dúvida",ed:"você errou na dúvida",ec:"você errou tendo certeza"};
function norm(s){return String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/\s+/g," ").trim();}
function somaDias(iso,n){var p=iso.split("-");var d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function difDias(a,b){var x=a.split("-"),y=b.split("-");return Math.round((Date.UTC(+y[0],+y[1]-1,+y[2])-Date.UTC(+x[0],+x[1]-1,+x[2]))/86400000);}
function leitura(r){var ok=r.marquei===r.gabarito;var c=r.certeza==="certeza";return ok?(c?"ac":"ad"):(c?"ec":"ed");}
function ordenar(rs){return rs.slice().sort(function(a,b){return a.data<b.data?-1:a.data>b.data?1:(a.criado||0)-(b.criado||0);});}
/* Junta as tentativas por ponto e calcula a situação e a próxima revisão. */
function pontos(registros){
  var mapa={},ordem=[];
  ordenar(registros).forEach(function(r){var k=norm(r.ponto);if(!mapa[k]){mapa[k]={chave:k,nome:r.ponto,seq:[]};ordem.push(k);}mapa[k].seq.push(r);});
  return ordem.map(function(k){
    var p=mapa[k],seq=p.seq,cods=seq.map(leitura),ult=seq[seq.length-1];
    var prim=cods.findIndex(function(c){return c!=="ac";});
    p.ultimo=ult;p.ultimaLeitura=cods[cods.length-1];p.voltou=0;p.resolvidoEm=null;
    if(prim<0){p.sit="sem";p.proxima=null;return p;}
    for(var i=prim+1;i<cods.length;i++){if(cods[i]==="ec"||cods[i]==="ed")p.voltou++;}
    var serie=0;for(var j=cods.length-1;j>=0&&cods[j]==="ac";j--)serie++;
    if(serie===0){p.sit=ult.mudanca&&ult.mudanca.trim()?"acomp":"tratar";p.proxima=somaDias(ult.data,1);return p;}
    var ini=seq[seq.length-serie];
    if(serie>=2&&difDias(ini.data,ult.data)>=7){
      p.sit="resolvido";p.proxima=somaDias(ult.data,30);
      for(var m=seq.length-serie+1;m<seq.length;m++){if(difDias(ini.data,seq[m].data)>=7){p.resolvidoEm=seq[m].data;break;}}
      return p;
    }
    p.sit="acomp";
    p.proxima=serie===1?somaDias(ult.data,7):(function(){var a=somaDias(ult.data,1),b=somaDias(ini.data,7);return a>b?a:b;})();
    return p;
  });
}
function paraHoje(ps,hoje){return ps.filter(function(p){return p.sit==="tratar"||(p.proxima&&p.proxima<=hoje&&p.sit!=="sem");});}
function resumo(registros,hoje){
  var ps=pontos(registros),n=registros.length,ac=registros.filter(function(r){return leitura(r)==="ac";}).length;
  var conta=function(s){return ps.filter(function(p){return p.sit===s;}).length;};
  var causas={};CAUSAS.forEach(function(c){causas[c]=0;});
  registros.forEach(function(r){if(leitura(r)!=="ac"&&r.causa&&causas[r.causa]!==undefined)causas[r.causa]++;});
  var semana=somaDias(hoje,-6);
  return {registros:n,pctCerteza:n?Math.round(100*ac/n):null,tratar:conta("tratar"),acomp:conta("acomp"),resolvido:conta("resolvido"),
    resolvidosSemana:ps.filter(function(p){return p.resolvidoEm&&p.resolvidoEm>=semana&&p.resolvidoEm<=hoje;}).length,
    voltou:ps.reduce(function(s,p){return s+p.voltou;},0),causas:causas,pontos:ps};
}
/*LOGICA-FIM*/
