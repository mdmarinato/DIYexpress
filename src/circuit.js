/* DIYexpress — local, nominal-only Circuit2DSP v0.10.1 interchange.
 * No network, code execution, model simulation or hardware identification.
 */
;(function(root,factory){
  const api=factory()
  if(typeof module==='object'&&module.exports)module.exports=api
  else root.PatchCircuit=api
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict'
  const LIMIT=500000, MAX_ROWS=10000, MAX_QTY=999999
  const passive=new Set(['R','C','L','VR'])
  const types={R:'Resistor',C:'Capacitor',L:'Indutor',VR:'Potenciômetro',IC:'CI',D:'Diodo',Q:'Transistor bipolar',J:'JFET',M:'MOSFET'}
  const measures={R:'Ω',VR:'Ω',C:'F',L:'H'}
  const scales={g:9,meg:6,k:3,m:-3,u:-6,n:-9,p:-12,'':0}
  const prefixes={9:'G',6:'M',3:'k',0:'','-3':'m','-6':'µ','-9':'n','-12':'p','-15':'f','-18':'a'}
  const knownNominal={
    'R:1e4':'R10','R:1e5':'R100','C:1e-8':'C10','C:1e-7':'C100','C:1e-6':'C1','C:1e-5':'E10','VR:1e5':'P'
  }
  const knownModel={'IC:CD40106BE':'OSC','IC:CD4017BE':'SEQ','D:1N4148':'D'}
  const extra={
    BOARD:['830PT','BOARD','Protoboard 830 pontos'],
    PCB:['ISOLATED-PAD-70X90MM','PCB','Placa universal de ilhas 70 × 90 mm'],
    WIRE:['INSULATED-SOLID-1M','WIRE','Fio de ligação isolado 22–26 AWG (1 m)'],
    SOLDER:['ELECTRONICS-FLUX-CORE-10G','SOLDER','Solda eletrônica com fluxo (10 g)'],
    JUMP:['SET','JUMP','Conjunto de jumpers para protoboard'],
    HOLDER:['3AAA','HOLDER','Suporte 3 AAA com chave e fios'],
    CELL:['AAA','CELL','Pilha AAA alcalina'],
    JACK:['P10-TS','J','Jack P10 TS fêmea com adaptação']
  }
  const notes={
    R:'Confira potência, tolerância e encapsulamento.',C:'Confirme tensão nominal, tolerância, dielétrico e polaridade.',
    L:'Confirme corrente, resistência, núcleo e encapsulamento.',VR:'Confirme curva linear/log, terminais, eixo e adaptação.',
    IC:'Confira modelo, sufixo, encapsulamento, pinagem e alimentação.',D:'Confirme número, encapsulamento e características elétricas.',
    Q:'Confira modelo, encapsulamento, pinagem e polarização.',J:'Confira modelo e pinagem.',M:'Confira modelo, tipo de canal e pinagem.'
  }
  const knownNotes={
    C1:'A matriz pede 1 µF não polarizado; confirme o tipo antes de usar.',E10:'A matriz pede 10 µF radial eletrolítico; confirme polaridade e tensão.',
    P:'A matriz pede B100K linear com fios/adaptação; confirme a curva e terminais.',OSC:'A matriz pede CD40106BE DIP14; confirme encapsulamento e pinagem.',
    SEQ:'A matriz pede CD4017BE DIP16; confirme encapsulamento e pinagem.',D:'A matriz pede 1N4148 axial; confirme encapsulamento.'
  }
  const controls=/[\p{Cc}\p{Cf}]/u
  function cleanText(s){
    if(typeof s!=='string'||!s.trim())throw Error('Nenhum conteúdo para importar.')
    if(s.length>LIMIT)throw Error('Arquivo muito grande; máximo de 500.000 caracteres.')
    if(s.includes('\0'))throw Error('Arquivo binário não suportado. Exporte texto, CSV ou grafo JSON.')
    return s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  }
  function validName(name){
    if(typeof name!=='string')throw Error('Nome de projeto inválido.')
    name=name.trim()
    if(!name||name.length>100||controls.test(name)||/[<>]/.test(name)||['__proto__','constructor','prototype'].includes(name.toLowerCase()))throw Error('Nome de projeto inválido.')
    return name
  }
  function filenameName(filename){
    const f=typeof filename==='string'?filename.split(/[\\/]/).at(-1).replace(/\.[a-z0-9]+$/i,'').trim():''
    return f&&f.length<=100&&!controls.test(f)&&!/[<>]/.test(f)?f:'Circuito importado'
  }
  function nominal(raw,type,source){
    if(typeof raw!=='string'||raw.length>32||controls.test(raw))return null
    let s=raw.trim().replace(/[µμ]/g,'u')
    // Stock guide rejects a bare capital M; in SPICE, M is milli. MΩ and 2M2 mean mega.
    if(source==='csv'&&s.endsWith('M'))return null
    if(source==='csv'&&type==='VR'&&/^B100K$/i.test(s))s='100k'
    if(type==='R'||type==='VR'){
      s=s.replace(/M(?=Ω$|[Oo][Hh][Mm][Ss]?$|\d)/g,'meg').replace(/Ω$|ohms?$/i,'')
    }else if(type==='C')s=s.replace(/F$/i,'')
    else if(type==='L')s=s.replace(/H$/i,'')
    s=s.toLowerCase()
    if(type==='R'||type==='VR'){
      if(/^\d+r$/.test(s))s=s.slice(0,-1)
      if(/^r\d+$/.test(s))s='0.'+s.slice(1)
    }
    const embedded=/^(\d+)(meg|[rkmunp])(\d+)$/.exec(s)
    if(embedded){
      if(embedded[2]==='r'&&type!=='R'&&type!=='VR')return null
      s=embedded[1]+'.'+embedded[3]+(embedded[2]==='r'?'':embedded[2])
    }
    let m=/^(\d+(?:\.\d*)?|\.\d+)(meg|[gkmunp]?)$/.exec(s),exp=0
    if(m)exp=scales[m[2]]
    else{
      m=/^(\d+(?:\.\d*)?|\.\d+)e([+-]?\d{1,3})$/.exec(s)
      if(!m)return null
      exp=Number(m[2])
    }
    const pieces=m[1].split('.')
    let digits=pieces.join('').replace(/^0+/,'')
    if(!digits)return null
    exp-=(pieces[1]||'').length
    while(digits.endsWith('0')){digits=digits.slice(0,-1);exp++}
    const order=digits.length-1+exp
    if(order<-18||order>12||digits.length>16)return null
    return {digits,exp,order,key:digits+'e'+exp,number:Number(digits+'e'+exp)}
  }
  function decimal(digits,shift){
    const i=digits.length+shift
    return i<=0?'0.'+'0'.repeat(-i)+digits:i>=digits.length?digits+'0'.repeat(i-digits.length):digits.slice(0,i)+'.'+digits.slice(i)
  }
  function displayNominal(spec,type){
    const prefix=Math.max(-18,Math.min(9,Math.floor(spec.order/3)*3))
    return decimal(spec.digits,spec.exp-prefix)+' '+prefixes[prefix]+measures[type]
  }
  function dynamicNominalCode(spec,type){
    // Injective for supported canonical decimals, not a truncated hash. Equal SI values share one ID.
    const code='EXT_'+type+'_'+spec.digits+'E'+(spec.exp<0?'N':'P')+Math.abs(spec.exp)
    return code.length<=32?code:null
  }
  function modelCode(type,raw,source){
    if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(raw))return null
    const model=raw.toUpperCase()
    if(/^(?:DSI|DGE|DSCHOTTKY|IDEAL|GENERIC|UNKNOWN|OPAMP|DEFAULT|DIODE|SCHOTTKY|NMOS|PMOS|NPN|PNP|QMOD|MOD|MODEL)$/.test(model))return null
    if(source!=='csv'&&type==='D'&&!/^(?:1N\d|BAT\d|BAV\d|BAS\d|BZX\d|SB\d|SS\d|STPS\d|MBR\d)/.test(model))return null
    if(source!=='csv'&&['Q','J','M'].includes(type)&&!/^(?:2N\d|BC\d|BD\d|BF\d|BS\d|IRF\d|IRL\d|MMBT\d|MPS\d|TIP\d|J\d|AO\d|SI\d)/.test(model))return null
    // Escaping keeps dots and underscores distinct. Don't truncate long model IDs.
    const encoded=model.replace(/_/g,'_U').replace(/\./g,'_D')
    const code=knownModel[type+':'+model]||'EXT_'+type+'_'+encoded
    return code.length<=32?{code,model}:null
  }
  function resolve(row,source){
    if(row.reason)return row
    const {type,value}=row
    if(typeof value!=='string'||!value||controls.test(value)||value.length>256)return {...row,reason:'Valor ausente ou ilegível; confira a origem.'}
    if(!passive.has(type)&&!Object.hasOwn(types,type)&&!Object.hasOwn(extra,type))return {...row,reason:'Tipo sem correspondência física confirmada; revise no esquema.'}
    if(Object.hasOwn(extra,type)){
      const [literal,code,label]=extra[type]
      if(value.toUpperCase()!==literal)return {...row,reason:'Dimensão ou variante não confirmada; confira no esquema.'}
      return {...row,code,label,term:label,note:'Confira a variante, conteúdo e compatibilidade.'}
    }
    if(passive.has(type)){
      const spec=nominal(value,type,source)
      if(!spec)return {...row,reason:'Valor nominal inválido ou ambíguo (use meg para mega, m para milli, n/u etc.).'}
      if(row.graphValue!==undefined&&(typeof row.graphValue!=='number'||!Number.isFinite(row.graphValue)||row.graphValue<=0||Math.abs(row.graphValue-spec.number)>Math.max(Math.abs(spec.number),Math.abs(row.graphValue))*1e-12))
        return {...row,reason:'Valor numérico e literal do grafo não coincidem; confira no esquema.'}
      const code=knownNominal[type+':'+spec.key]||dynamicNominalCode(spec,type)
      if(!code)return {...row,reason:'Valor com precisão excessiva para identificação inequívoca.'}
      const label=types[type]+' '+displayNominal(spec,type)
      let note=knownNotes[code]||notes[type]
      if(type!=='R'&&type!=='VR'&&/^\d+$/.test(value)&&source==='csv')note+=' Valor sem unidade interpretado em SI, não como marcação SMD; confirme.'
      return {...row,code,label,term:label,note}
    }
    const model=modelCode(type,value,source)
    if(!model)return {...row,reason:'Modelo genérico, simulado, não reconhecível ou sem identificação física inequívoca.'}
    const label=types[type]+' '+model.model
    return {...row,code:model.code,label,term:label,note:knownNotes[model.code]||notes[type]}
  }
  function fields(line,delimiter,number){
    if(!delimiter)return line.trim().split(/\s+/)
    const cells=[];let value='',quoted=false,closed=false
    for(let i=0;i<line.length;i++){
      const c=line[i]
      if(quoted){
        if(c==='"'){if(line[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}
        else value+=c
      }else if(c===delimiter){cells.push(value.trim());value='';closed=false}
      else if(c==='"'){if(value.trim()||closed)throw Error('Aspas CSV inválidas na linha '+number+'.');quoted=true}
      else if(closed&&!/\s/.test(c))throw Error('CSV inválido após aspas na linha '+number+'.')
      else value+=c
    }
    if(quoted)throw Error('Feche as aspas CSV na linha '+number+'.')
    cells.push(value.trim());return cells
  }
  function csvRows(text){
    const rows=[]
    text.split('\n').forEach((line,i)=>{
      if(!line.trim())return
      const n=i+1, del=line.includes(';')?';':line.includes(',')?',':null
      const f=fields(line,del,n)
      if(f.map(x=>x.toLowerCase()).join(',')==='type,value,qty'&&rows.length===0)return
      if(f.length!==3)throw Error('Use três campos tipo, valor, quantidade na linha '+n+'.')
      if(!/^[1-9]\d{0,5}$/.test(f[2]))throw Error('Quantidade inválida na linha '+n+'.')
      if(f[0].length>32||f[1].length>256||controls.test(f[0]+f[1]))throw Error('Campo inválido na linha '+n+'.')
      rows.push({line:n,type:f[0].toUpperCase(),value:f[1],qty:Number(f[2])})
    })
    return rows
  }
  function markdownRows(text){
    const lines=text.split('\n'), blocks=[];let opening=null
    for(let i=0;i<lines.length;i++){
      const f=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(lines[i])
      if(!f)continue
      const marker=f[1][0],length=f[1].length
      if(!opening)opening={marker,length,language:f[2].trim().split(/\s+/)[0].toLowerCase(),start:i}
      else if(marker===opening.marker&&length>=opening.length&&!f[2].trim()){
        if(['spice','netlist','cir','net'].includes(opening.language))blocks.push({text:lines.slice(opening.start+1,i).join('\n'),offset:opening.start+1,start:opening.start,end:i})
        opening=null
      }
    }
    if(opening&&['spice','netlist','cir','net'].includes(opening.language))throw Error('Feche o bloco de netlist Markdown.')
    const outside=lines.filter((_,i)=>!blocks.some(b=>i>=b.start&&i<=b.end))
    if(blocks.length>1||blocks.length&&outside.some(l=>/^\s*\.netlist\s*$/i.test(l)))throw Error('Use somente um bloco de netlist.')
    if(blocks.length===1)return blocks[0]
    const headers=lines.map((l,i)=>/^\s*\.netlist\s*$/i.test(l)?i:-1).filter(i=>i>=0)
    if(headers.length!==1)throw Error('Use um bloco de netlist Markdown.')
    const start=headers[0],end=lines.findIndex((l,i)=>i>start&&/^\s*\.end\s*$/i.test(l))
    if(end<0)throw Error('Feche o bloco .netlist com .end.')
    return {text:lines.slice(start,end+1).join('\n'),offset:start}
  }
  function spiceRows(text,offset=0,allowTitle=false,warnings=[]){
    const lines=text.split('\n'),seen=new Set(),models=new Set()
    const rows=[]
    const tokens=line=>line.split(/[;$]|\/\//,1)[0].trim().split(/\s+/)
    for(let i=0;i<lines.length;i++){
      const f=tokens(lines[i]);if(!f[0]||f[0].startsWith('*'))continue
      const command=f[0].toLowerCase()
      if(/^\.(?:inc|include|lib|if|elseif|else|endif|subckt|ends|param)(?:\(|$)/.test(command))throw Error('Diretiva SPICE '+command+' não aceita na linha '+(offset+i+1)+'. Exporte uma netlist plana com valores definidos.')
      if(command==='.model'&&f[1])models.add(f[1].toUpperCase())
    }
    let ended=false,started=false,wrapper=false,first=true
    for(let i=0;i<lines.length;i++){
      const line=offset+i+1, f=tokens(lines[i]);if(!f[0]||f[0].startsWith('*'))continue
      if(ended)throw Error('Conteúdo após .end na linha '+line+'. Separe os circuitos.')
      const raw=f[0],command=raw.toLowerCase()
      // A .cir file can have a conventional title. Do not hide a plausible component row.
      const proseTitle=/^[A-Za-z]{5,}$/.test(raw)&&f.length>=6&&/[()]/.test(f.slice(1).join(' '))
      if(first&&allowTitle&&!raw.startsWith('.')&&(proseTitle||! /^(?:vr|[rclodqjmvixszbegfhktuwy])[a-z0-9_.$-]*$/i.test(raw)&&f.length>1&&/[A-Za-z]/.test(f.slice(1).join(' ')))){
        first=false;warnings.push('Título SPICE ignorado (linha '+line+').');continue
      }
      first=false
      if(command.startsWith('.')){
        if(command==='.end'){ended=true;continue}
        if(command==='.netlist'){
          if(wrapper||started)throw Error('Use um bloco único de netlist.')
          wrapper=true;continue
        }
        if(!/^\.(?:model|tran|ac|dc|op|option|options|opt|temp|ic|title|endc|save|print|plot|probe|measure|meas)$/.test(command))throw Error('Diretiva SPICE não suportada '+command+' na linha '+line+'.')
        warnings.push('Diretiva '+raw+' ignorada na extração (linha '+line+'); nenhuma simulação executada.')
        continue
      }
      if(!/^[A-Za-z][A-Za-z0-9_.$-]{1,79}$/.test(raw))throw Error('Registro de componente inválido na linha '+line+'.')
      if(seen.has(raw.toUpperCase()))throw Error('Componente duplicado na linha '+line+': '+raw+'.')
      seen.add(raw.toUpperCase());started=true
      const kind=/^vr/i.test(raw)?'VR':raw[0].toUpperCase()
      const row={line,id:raw,type:kind,value:f.at(-1)||'',qty:1}
      if(passive.has(kind)){
        row.value=f[3]||''
        if(f.length!==4&&!(kind==='C'&&f.length===5&&/^ic=[-+]?\d+(?:\.\d+)?$/i.test(f[4])))row.reason='Registro passivo contém parâmetros/expressões ou pinos não suportados; confirme o valor.'
      }else if(['D','Q','J','M'].includes(kind)){
        const expected={D:4,Q:5,J:5,M:6}[kind]
        row.value=f[expected-1]||''
        if(f.length!==expected)row.reason='Modelo ou parâmetros adicionais não resolvidos.'
        else if(models.has(row.value.toUpperCase()))row.reason='Modelo definido para simulação; confirme a peça física em separado.'
      }else if(kind==='O'){row.value='';row.reason='Amplificador operacional ideal sem modelo físico identificado.'}
      else row.reason='Elemento ou estímulo SPICE não corresponde automaticamente a uma peça física.'
      rows.push(row)
    }
    if(wrapper&&!ended)throw Error('Feche o bloco .netlist com .end.')
    return rows
  }
  function graphRows(text){
    let src;try{src=JSON.parse(text)}catch{throw Error('JSON inválido. Exporte o grafo reconhecido do Circuit2DSP.')}
    const graph=src&&Object.hasOwn(src,'graph')?src.graph:src
    if(!graph||graph.version!==1||!Array.isArray(graph.components)||!Array.isArray(graph.nodes)||!graph.nodes.length)
      throw Error('Use o grafo reconhecido do Circuit2DSP, versão 1; JSON de inspeção provisória não é BOM.')
    const seen=new Set()
    return graph.components.map((component,i)=>{
      if(!component||typeof component.id!=='string'||!/^[A-Za-z][A-Za-z0-9_.$-]{1,79}$/.test(component.id)||typeof component.kind!=='string'||!Array.isArray(component.pins))throw Error('Componente inválido no grafo, posição '+(i+1)+'.')
      if(seen.has(component.id.toUpperCase()))throw Error('Componente duplicado no grafo: '+component.id+'.')
      seen.add(component.id.toUpperCase())
      const type=component.kind.toUpperCase()
      const row={line:Number.isSafeInteger(component.origin?.line)&&component.origin.line>0?component.origin.line:i+1,id:component.id,type,value:typeof component.literal==='string'?component.literal:'',qty:1}
      if(passive.has(type)){row.graphValue=component.value;if(typeof component.value!=='number')row.reason='Valor numérico do grafo ausente; confira a origem.'}
      const pinCount=passive.has(type)||type==='D'?2:({Q:3,J:3,M:4,O:3})[type]
      if(!component.pins.length||(pinCount&&component.pins.length!==pinCount)||component.pins.some(p=>!p||typeof p.node!=='string'||!p.node||typeof p.role!=='string'))row.reason='Pinos do grafo incompletos; confira a origem.'
      if(type==='O')row.reason='Amplificador operacional ideal sem modelo físico identificado.'
      return row
    })
  }
  function classify(text,opts){
    const ext=typeof opts.filename==='string'?opts.filename.toLowerCase().split('.').at(-1):''
    if(['xml','pdf','png','jpg','jpeg','gif','dch','sch','asc','kicad_sch'].includes(ext)||/^\s*<\?xml|^\s*<export\b/i.test(text))throw Error('Formato CAD, XML ou imagem não aceito diretamente. Exporte uma netlist plana ou grafo reconhecido pelo Circuit2DSP.')
    if(opts.format&&opts.format!=='auto'){
      const requested=String(opts.format).toLowerCase()
      if(['stock','bom','csv','inventory'].includes(requested))return 'csv'
      if(['spice','netlist','cir'].includes(requested))return 'spice'
      if(['graph','json'].includes(requested))return 'graph'
      if(['md','markdown'].includes(requested))return 'markdown'
      throw Error('Formato de importação não suportado.')
    }
    if(ext==='json'||/^\s*\{/.test(text))return 'graph'
    if(['md','markdown'].includes(ext)||/^\s*(?:`{3,}|~{3,})(?:spice|netlist|cir|net)\b/im.test(text))return 'markdown'
    if(ext==='csv')return 'csv'
    if(['sp','spice','cir','net','netlist'].includes(ext))return 'spice'
    const first=text.split('\n').find(l=>l.trim())?.trim()||''
    if(/^(?:type|R|C|L|VR|IC|D|Q|J|M|BOARD|JUMP|PCB|WIRE|SOLDER|HOLDER|CELL|JACK)(?:[;,]|\s)/i.test(first)&&!/^\s*[*.]/.test(first))return 'csv'
    if(/(?:^|\n)\s*(?:\.netlist|[A-Za-z][A-Za-z0-9_]+\s+\S+\s+\S+)/i.test(text))return 'spice'
    throw Error('Formato não reconhecido. Use CSV, netlist plana, Markdown ou grafo JSON.')
  }
  function parse(input,opts={}){
    if(!opts||typeof opts!=='object'||Array.isArray(opts))throw Error('Opções inválidas.')
    const text=cleanText(input),detected=classify(text,opts),warnings=['Cobertura nominal não confirma eletrônica, tolerância, encapsulamento, potência, alimentação, conexões ou segurança. Revise antes de comprar.','Itens externos (fios, fonte, contatos e ferramentas) podem não aparecer na origem.']
    let rows
    if(detected==='csv')rows=csvRows(text)
    else if(detected==='graph')rows=graphRows(text)
    else if(detected==='markdown'){
      const block=markdownRows(text);rows=spiceRows(block.text,block.offset,false,warnings)
    }else rows=spiceRows(text,0,typeof opts.filename==='string'&&/\.(?:cir|sp|spice)$/i.test(opts.filename),warnings)
    if(!rows.length)throw Error('Nenhum componente encontrado.')
    if(rows.length>MAX_ROWS)throw Error('Use até 10.000 linhas de componentes.')
    const name=validName(opts.name??filenameName(opts.filename))
    const source=detected==='csv'?'csv':detected==='graph'?'graph':'spice'
    const parts={},labels={},unresolved=[],reviewRequired=[],queries={}
    rows=rows.map(row=>{
      const out=resolve(row,source)
      if(!out.code){unresolved.push(out);return out}
      const n=(parts[out.code]||0)+out.qty
      if(n>MAX_QTY)throw Error('Quantidade acumulada excede 999999: '+out.label+'.')
      if(labels[out.code]&&labels[out.code]!==out.label)throw Error('Identificação ambígua de peças: '+out.code+'.')
      parts[out.code]=n;labels[out.code]=out.label;queries[out.code]=out.term
      reviewRequired.push(out)
      return out
    })
    if(unresolved.length)warnings.push('Há '+unresolved.length+' registro(s) sem peça física identificada. Não é uma BOM completa; não some como um projeto coberto.')
    const completeNominal=unresolved.length===0
    const project={name,parts,completeNominal,requiresReview:true}
    const suggestions=Object.keys(parts).map(code=>({code,quantity:parts[code],term:queries[code],label:labels[code]}))
    return {format:detected==='markdown'?'spice':detected,name,rows,parts,labels,unresolved,warnings,reviewRequired,suggestions,project,customProjects:completeNominal?{[name]:parts}:{},completeNominal,requiresReview:true}
  }
  function exportReport(report){
    if(!report||!Array.isArray(report.rows)||report.rows.length>MAX_ROWS)throw Error('Importe um circuito ou lista antes de exportar.')
    const source=report.format==='csv'?'csv':report.format==='graph'?'graph':'spice'
    const accumulated=new Map(),omitted=[]
    for(const row of report.rows){
      if(!row||!row.code||!Number.isSafeInteger(row.qty)||row.qty<1||row.qty>MAX_QTY||!['R','C','L','VR','IC','D'].includes(row.type)){
        omitted.push(row);continue
      }
      let value
      if(passive.has(row.type)){
        const spec=nominal(row.value,row.type,source)
        if(spec){
          const prefix=Math.max(-12,Math.min(9,Math.floor(spec.order/3)*3))
          value=decimal(spec.digits,spec.exp-prefix)+({9:'g',6:'meg',3:'k',0:'','-3':'m','-6':'u','-9':'n','-12':'p'})[prefix]
          if(value.length>24)value=null
        }
      }else if(typeof row.value==='string'&&/^[A-Za-z0-9][A-Za-z0-9.-]{0,31}$/.test(row.value))value=row.value.toUpperCase()
      if(!value){omitted.push(row);continue}
      const key=row.type+','+value,n=(accumulated.get(key)||0)+row.qty
      if(n>MAX_QTY)throw Error('Quantidade acumulada excede o limite CSV: '+key+'.')
      accumulated.set(key,n)
    }
    const csv=['type,value,qty',...[...accumulated].map(([key,n])=>key+','+n)].join('\r\n')+'\r\n'
    return {csv,omitted,requiresReview:true}
  }
  const exportCSV=report=>exportReport(report).csv
  return Object.freeze({parse,exportReport,exportCSV})
})
