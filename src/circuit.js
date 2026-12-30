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
    if(source==='kicad'&&(type==='R'||type==='VR')&&s.endsWith('M'))s=s.slice(0,-1)+'meg'
    if((source==='csv'||source==='kicad')&&type==='VR'&&/^B100K$/i.test(s))s='100k'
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
    if(source!=='csv'&&source!=='kicad'&&type==='D'&&!/^(?:1N\d|BAT\d|BAV\d|BAS\d|BZX\d|SB\d|SS\d|STPS\d|MBR\d)/.test(model))return null
    if(source!=='csv'&&source!=='kicad'&&['Q','J','M'].includes(type)&&!/^(?:2N\d|BC\d|BD\d|BF\d|BS\d|IRF\d|IRL\d|MMBT\d|MPS\d|TIP\d|J\d|AO\d|SI\d)/.test(model))return null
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
    const model=modelCode(type,source==='kicad'&&row.mpn?row.mpn:value,source)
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
  // KiCad BOM formats are declarative data, not schematic execution. Keep
  // physical designator counts and all relevant source attributes separate.
  const kicadAliases=new Map(Object.entries({
    reference:['reference','references','ref','refs','refdes','referencedesignator','referencedesignators'],
    qty:['qty','quantity'],value:['value'],footprint:['footprint'],
    mpn:['mpn','manf#','manfpartnumber','manufacturerpartnumber','mfrpartnumber','manufacturerpartno','mfrpn','manfpn'],
    manufacturer:['manufacturer','manf','mfr'],dnp:['dnp','donotpopulate'],
    excludeFromBom:['excludefrombom','excludedfrombom'],symbol:['symbol','symbolname','libsource'],
    description:['description']
  }).flatMap(([key,aliases])=>aliases.map(a=>[a,key])))
  const kicadHeader=s=>kicadAliases.get(String(s||'').trim().toLowerCase().replace(/^\$\{(.*)\}$/,'$1').replace(/[\s_.()-]/g,''))
  function kicadDelimiter(text){
    const first=text.split('\n').find(x=>x.trim())||''
    const valid=[]
    for(const delimiter of [',',';','\t']){
      try{const names=fields(first,delimiter,1).map(kicadHeader);if(names.includes('reference')&&names.includes('value'))valid.push(delimiter)}catch{}
    }
    if(valid.length>1)throw Error('Ambiguous KiCad CSV delimiter.')
    return valid[0]||null
  }
  function delimitedRows(text,delimiter){
    const rows=[];let line=1,start=1,field='',cells=[],quoted=false,closed=false
    const pushField=()=>{cells.push(field.trim());field='';closed=false;if(cells.length>100)throw Error('KiCad CSV exceeds 100 columns.')}
    const pushRow=()=>{pushField();if(cells.some(Boolean))rows.push({line:start,cells});cells=[];start=line+1;if(rows.length>MAX_ROWS+1)throw Error('KiCad CSV exceeds 10,000 component rows.')}
    for(let i=0;i<text.length;i++){
      const c=text[i]
      if(quoted){
        if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}
        else{field+=c;if(c==='\n')line++}
      }else if(c===delimiter)pushField()
      else if(c==='\n'){pushRow();line++}
      else if(c==='"'){if(field.trim()||closed)throw Error('Invalid KiCad CSV quote at line '+line+'.');quoted=true}
      else if(closed&&!/\s/.test(c))throw Error('Invalid KiCad CSV after quote at line '+line+'.')
      else field+=c
    }
    if(quoted)throw Error('Unclosed KiCad CSV quote at line '+start+'.')
    if(field||cells.length)pushRow()
    return rows
  }
  function kicadRefs(raw){
    if(typeof raw!=='string'||!raw.trim()||raw.length>50000||controls.test(raw))return null
    const refs=[],seen=new Set()
    const add=(prefix,num)=>{
      const ref=prefix.toUpperCase()+num
      if(seen.has(ref))throw Error('Duplicate KiCad reference: '+ref+'.')
      seen.add(ref);refs.push(ref)
      if(refs.length>MAX_ROWS)throw Error('KiCad reference limit exceeded.')
    }
    for(const token of raw.trim().replace(/\s*[–-]\s*/g,'-').split(/[\s,;]+/)){
      const range=/^([A-Za-z]{1,12})(\d{1,7})-([A-Za-z]{1,12})?(\d{1,7})$/.exec(token)
      if(range){
        const a=Number(range[2]),b=Number(range[4])
        if((range[3]&&range[3].toUpperCase()!==range[1].toUpperCase())||b<a||b-a>MAX_ROWS||range[2]!==String(a)||range[4]!==String(b))return null
        for(let n=a;n<=b;n++)add(range[1],n)
      }else{
        const ref=/^([A-Za-z]{1,12})(\d{1,7})$/.exec(token)
        if(!ref||ref[2]!==String(Number(ref[2])))return null
        add(ref[1],ref[2])
      }
    }
    return refs.length?refs:null
  }
  function kicadFlag(raw,kind,{present=false}={}){
    if(raw==null)return present?true:null
    const value=raw.trim().toLowerCase()
    if(!value)return present
    if(/^(?:0|false|no|off|n)$/.test(value))return false
    if(/^(?:1|true|yes|on|x|y)$/.test(value))return true
    if(kind==='dnp'&&/^(?:dnp|do not populate)$/.test(value))return true
    if(kind==='excludeFromBom'&&/^(?:exclude(?:d)? from bom|exclude_from_bom)$/.test(value))return true
    return undefined
  }
  function kicadType(references,symbol){
    const prefix=new Set((references||[]).map(x=>x.replace(/\d+$/,'')))
    if(prefix.size!==1)return null
    const ref=[...prefix][0]
    if(ref==='Q'){
      if(/(?:^|:)Transistor_BJT\b/i.test(symbol||''))return 'Q'
      if(/(?:^|:)Transistor_FET\b/i.test(symbol||'')&&/\b(?:JFET)\b/i.test(symbol||''))return 'J'
      if(/(?:^|:)Transistor_FET\b/i.test(symbol||'')&&/\b(?:MOSFET)\b/i.test(symbol||''))return 'M'
      return null
    }
    return ({R:'R',RV:'VR',VR:'VR',C:'C',L:'L',U:'IC',IC:'IC',D:'D'})[ref]||null
  }
  function makeKicadRow(data,line,format,seen){
    const rawRefs=String(data.reference||''),references=kicadRefs(rawRefs),value=String(data.value||'').trim()
    if(references)for(const ref of references){if(seen.has(ref))throw Error('Duplicate KiCad reference: '+ref+'.');seen.add(ref);if(seen.size>MAX_ROWS)throw Error('KiCad reference limit exceeded.')}
    const qtyText=data.qty==null?null:String(data.qty).trim(),specified=qtyText!=null&&/^[1-9]\d{0,5}$/.test(qtyText)?Number(qtyText):null
    const qty=references&&(qtyText==null||specified===references.length)?references.length:null
    const dnp=kicadFlag(data.dnp,'dnp',{present:data.dnpPresent===true}),excludeFromBom=kicadFlag(data.excludeFromBom,'excludeFromBom',{present:data.excludePresent===true})
    const metadata=key=>data[key]==null||!String(data[key]).trim()?null:String(data[key]).trim()
    const row={line,sourceFormat:format,references:references||[],referenceText:rawRefs,type:kicadType(references,data.symbol)||'',value,qty,
      declaredQty:specified,footprint:metadata('footprint'),mpn:metadata('mpn'),manufacturer:metadata('manufacturer'),symbol:metadata('symbol'),description:metadata('description'),
      dnp:dnp??null,excludeFromBom:excludeFromBom??null}
    if(!references||qty==null)row.reason='KiCad reference group or quantity is ambiguous; export exact refs and quantity.'
    else if(dnp===undefined||excludeFromBom===undefined)row.reason='KiCad DNP or exclude-from-BOM status is ambiguous.'
    else if(dnp===true||excludeFromBom===true){row.excluded=true;return row}
    else if(!row.type)row.reason='KiCad component type is unsupported or grouped reference types differ.'
    else if(!value||value.length>256||controls.test(value))row.reason='KiCad nominal value is absent or unreadable.'
    else if(['footprint','mpn','manufacturer','symbol','description'].some(k=>row[k]&&(row[k].length>(k==='description'?1000:256)||controls.test(row[k])||/[<>]/.test(row[k]))))row.reason='KiCad component metadata is invalid or oversized.'
    else if(row.mpn&&!/^[A-Za-z0-9][A-Za-z0-9._+:/-]{0,79}$/.test(row.mpn))row.reason='KiCad manufacturer part number is ambiguous; export one explicit MPN per component.'
    else if(row.footprint&&(!/(?:_THT:|Package_DIP:|(?:^|:)DIP-\d|(?:^|:)TO-\d|(?:^|:)R_Axial|(?:^|:)C_(?:Disc|Rect|Radial)|(?:^|:)CP_Radial|(?:^|:)D_Axial|through[_ -]?hole)/i.test(row.footprint)||/\b(?:SMD|SOIC|SSOP|TSSOP|QFN|BGA|LGA)\b|[,;|]/i.test(row.footprint)))row.reason='KiCad footprint is not a supported through-hole package; review the physical BOM separately.'
    else if((row.type==='C'||row.type==='L')&&/^\d+(?:[.,]\d+)?$/.test(value))row.reason='KiCad capacitor/inductor value has no explicit unit; verify the nominal value.'
    return row
  }
  function kicadCSVRows(text){
    const delimiter=kicadDelimiter(text)
    if(!delimiter)throw Error('KiCad CSV needs explicit Reference and Value columns.')
    const entries=delimitedRows(text,delimiter),head=entries.shift(),names=head.cells.map(kicadHeader),seen=new Set()
    const recognized=names.filter(Boolean)
    if(new Set(recognized).size!==recognized.length)throw Error('Duplicate KiCad CSV field aliases.')
    return entries.map(({line,cells})=>{
      if(cells.length!==names.length)throw Error('Invalid KiCad CSV column count at line '+line+'.')
      const data=Object.fromEntries(names.flatMap((key,i)=>key?[[key,cells[i]]]:[]))
      return makeKicadRow(data,line,'kicad-csv',seen)
    })
  }
  // Deliberate, bounded XML subset for KiCad's native export. No parser
  // callbacks, DTDs, custom entities, external files, namespaces or evaluation.
  function xmlDecode(value){
    if(value.includes('<'))throw Error('Invalid XML text or attribute.')
    return value.replace(/&(?:amp|lt|gt|apos|quot|#\d{1,7}|#x[0-9a-fA-F]{1,6});|&/g,token=>{
      const basic={'&amp;':'&','&lt;':'<','&gt;':'>','&apos;':"'",'&quot;':'"'}
      if(Object.hasOwn(basic,token))return basic[token]
      if(token==='&')throw Error('Unknown or malformed XML entity.')
      const n=token.startsWith('&#x')?parseInt(token.slice(3,-1),16):Number(token.slice(2,-1))
      if(!Number.isSafeInteger(n)||!(n===9||n===10||n===13||n>=32&&n<=0xd7ff||n>=0xe000&&n<=0xfffd||n>=0x10000&&n<=0x10ffff))throw Error('Invalid XML character reference.')
      return String.fromCodePoint(n)
    })
  }
  function xmlTree(text){
    let i=0,line=1,count=0,root=null,stack=[]
    const advance=end=>{for(let n=i;n<end;n++)if(text[n]==='\n')line++;i=end}
    while(i<text.length){
      if(text.startsWith('<!--',i)){
        const end=text.indexOf('-->',i+4)
        if(end<0||text.slice(i+4,end).includes('--'))throw Error('Invalid XML comment.')
        advance(end+3);continue
      }
      if(text.startsWith('<?xml',i)&&!root&&!stack.length&&text.slice(0,i).trim()===''){
        const end=text.indexOf('?>',i+5)
        if(end<0||!/^<\?xml\s+version\s*=\s*['"]1\.[01]['"](?:\s+(?:encoding|standalone)\s*=\s*['"][A-Za-z0-9-]+['"])*\s*\?>$/.test(text.slice(i,end+2)))throw Error('Invalid XML declaration.')
        advance(end+2);continue
      }
      if(text.startsWith('<!',i)||text.startsWith('<?',i))throw Error('XML declarations, DTDs and processing instructions are not accepted (except the XML header).')
      if(text[i]!=='<'){
        let end=text.indexOf('<',i);if(end<0)end=text.length
        const value=xmlDecode(text.slice(i,end));if(stack.length)stack.at(-1).text+=value;else if(value.trim())throw Error('XML text outside the document root.')
        advance(end);continue
      }
      const close=/^<\/([A-Za-z_][A-Za-z0-9_.-]*)\s*>/.exec(text.slice(i))
      if(close){
        if(!stack.length||stack.at(-1).name!==close[1])throw Error('Mismatched XML closing tag.')
        stack.pop();advance(i+close[0].length);continue
      }
      const opening=/^<([A-Za-z_][A-Za-z0-9_.-]*)/.exec(text.slice(i))
      if(!opening)throw Error('Invalid XML opening tag.')
      const node={name:opening[1],attrs:Object.create(null),children:[],text:'',line};let end=i+opening[0].length,empty=false
      for(;;){
        const ws=/^\s*/.exec(text.slice(end))[0];end+=ws.length
        if(text.startsWith('/>',end)){end+=2;empty=true;break}
        if(text[end]==='>'){end++;break}
        if(!ws.length)throw Error('Malformed XML attribute spacing.')
        const attr=/^([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(['"])([^<]*?)\2/.exec(text.slice(end))
        if(!attr||Object.hasOwn(node.attrs,attr[1]))throw Error('Malformed or duplicate XML attribute.')
        node.attrs[attr[1]]=xmlDecode(attr[3]);end+=attr[0].length
        if(Object.keys(node.attrs).length>100)throw Error('XML attribute limit exceeded.')
      }
      if(++count>50000||stack.length>=32)throw Error('XML node or depth limit exceeded.')
      if(stack.length)stack.at(-1).children.push(node)
      else{if(root)throw Error('Multiple XML document roots.');root=node}
      if(!empty)stack.push(node)
      advance(end)
    }
    if(stack.length||!root)throw Error('Incomplete XML document.')
    return root
  }
  function xmlUnique(node,name){
    const found=node.children.filter(x=>x.name===name)
    if(found.length>1)throw Error('Duplicate XML '+name+' element.')
    return found[0]||null
  }
  function xmlField(node){if(!node)return null;if(node.children.length)throw Error('Unexpected nested XML field.');return node.text.trim()}
  function kicadXMLRows(text){
    const root=xmlTree(text)
    if(root.name!=='export')throw Error('Expected KiCad XML export root.')
    const components=xmlUnique(root,'components')
    if(!components||!components.children.length||components.children.some(n=>n.name!=='comp'))throw Error('KiCad XML export contains no valid components.')
    if(components.children.length>MAX_ROWS)throw Error('KiCad XML component limit exceeded.')
    const seen=new Set()
    return components.children.map(comp=>{
      if(!comp.attrs.ref||!/^[A-Za-z]{1,12}\d{1,7}$/.test(comp.attrs.ref))throw Error('Invalid KiCad XML component reference.')
      const data={reference:comp.attrs.ref,value:xmlField(xmlUnique(comp,'value')),footprint:xmlField(xmlUnique(comp,'footprint')),description:xmlField(xmlUnique(comp,'description'))}
      const source=xmlUnique(comp,'libsource')
      if(source&&(source.attrs.lib||source.attrs.part))data.symbol=[source.attrs.lib,source.attrs.part].filter(Boolean).join(':')
      const fieldsNode=xmlUnique(comp,'fields'),mapped=new Set()
      for(const field of fieldsNode?.children||[]){
        if(field.name!=='field'||typeof field.attrs.name!=='string')throw Error('Invalid KiCad XML component field.')
        const key=kicadHeader(field.attrs.name)
        if(!['mpn','manufacturer','dnp','excludeFromBom','description'].includes(key))continue
        if(mapped.has(key))throw Error('Duplicate KiCad XML field: '+key+'.')
        mapped.add(key);const value=xmlField(field)
        if(data[key]&&data[key]!==value)throw Error('Conflicting KiCad XML field: '+key+'.')
        data[key]=value
      }
      for(const prop of comp.children.filter(n=>n.name==='property')){
        const key=kicadHeader(prop.attrs.name)
        if(!['dnp','excludeFromBom'].includes(key))continue
        if(mapped.has(key))throw Error('Duplicate KiCad XML status: '+key+'.')
        mapped.add(key)
        const val=prop.attrs.value??xmlField(prop)
        data[key]=val;data[key==='dnp'?'dnpPresent':'excludePresent']=true
      }
      // In native XML these fabrication status properties occur only when set.
      if(!mapped.has('dnp'))data.dnp='false'
      if(!mapped.has('excludeFromBom'))data.excludeFromBom='false'
      return makeKicadRow(data,comp.line,'kicad-xml',seen)
    })
  }

  function classify(text,opts){
    const ext=typeof opts.filename==='string'?opts.filename.toLowerCase().split('.').at(-1):''
    if(['pdf','png','jpg','jpeg','gif','dch','sch','asc','kicad_sch'].includes(ext))throw Error('Formato CAD ou imagem não aceito diretamente. Exporte uma BOM KiCad, netlist plana ou grafo reconhecido pelo Circuit2DSP.')
    if(opts.format&&opts.format!=='auto'){
      const requested=String(opts.format).toLowerCase()
      if(['kicad-csv','kicad-xml'].includes(requested))return requested
      if(['stock','bom','csv','inventory'].includes(requested))return 'csv'
      if(['spice','netlist','cir'].includes(requested))return 'spice'
      if(['graph','json'].includes(requested))return 'graph'
      if(['md','markdown'].includes(requested))return 'markdown'
      throw Error('Formato de importação não suportado.')
    }
    if(ext==='xml'||/^\s*</.test(text))return 'kicad-xml'
    if(kicadDelimiter(text))return 'kicad-csv'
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
    if(detected==='kicad-csv')rows=kicadCSVRows(text)
    else if(detected==='kicad-xml')rows=kicadXMLRows(text)
    else if(detected==='csv')rows=csvRows(text)
    else if(detected==='graph')rows=graphRows(text)
    else if(detected==='markdown'){
      const block=markdownRows(text);rows=spiceRows(block.text,block.offset,false,warnings)
    }else rows=spiceRows(text,0,typeof opts.filename==='string'&&/\.(?:cir|sp|spice)$/i.test(opts.filename),warnings)
    if(!rows.length)throw Error('Nenhum componente encontrado.')
    if(rows.length>MAX_ROWS)throw Error('Use até 10.000 linhas de componentes.')
    const name=validName(opts.name??filenameName(opts.filename))
    const isKicad=detected.startsWith('kicad-'),source=isKicad?'kicad':detected==='csv'?'csv':detected==='graph'?'graph':'spice'
    const parts={},labels={},unresolved=[],excluded=[],reviewRequired=[],queries={}
    rows=rows.map(row=>{
      if(row.excluded)return row
      const out=resolve(row,source)
      if(isKicad&&out.code){
        if((out.code==='OSC'||out.code==='SEQ')&&out.footprint&&!new RegExp('DIP[-_ ]?'+(out.code==='OSC'?'14':'16')+'(?:[^0-9]|$)','i').test(out.footprint))return {...row,reason:'KiCad footprint pin count conflicts with the required DIP package.'}
        if(out.code==='C1'&&out.footprint&&/CP_Radial|electrolytic/i.test(out.footprint))return {...row,reason:'KiCad polarized footprint conflicts with the nonpolar capacitor required by this identity.'}
        if(out.code==='E10'&&out.footprint&&!/CP_Radial|electrolytic/i.test(out.footprint))return {...row,reason:'KiCad footprint does not identify the radial electrolytic capacitor required by this identity.'}
        if(out.mpn)out.term=(out.term+' '+out.mpn).slice(0,100)
        out.note+=' Review the original KiCad footprint and manufacturer part number; nominal compatibility is not a fit guarantee.'
      }
      return out
    })
    if(isKicad){
      const signatures=new Map(),ambiguous=new Set()
      for(const row of rows)if(row.code){
        const signature=JSON.stringify([row.footprint,row.mpn,row.manufacturer])
        if(signatures.has(row.code)&&signatures.get(row.code)!==signature)ambiguous.add(row.code)
        signatures.set(row.code,signature)
      }
      rows=rows.map(row=>{if(!ambiguous.has(row.code))return row;const {code,...rest}=row;return {...rest,reason:'KiCad rows share a nominal identity but have conflicting footprint or MPN metadata; do not merge them.'}})
      if(rows.some(row=>row.dnp===null||row.excludeFromBom===null))warnings.push('Some KiCad population/exclusion attributes are not present in the export. Verify the selected variant before purchasing.')
    }
    rows=rows.map(out=>{
      if(out.excluded){excluded.push(out);return out}
      if(!out.code){unresolved.push(out);return out}
      const n=(parts[out.code]||0)+out.qty
      if(n>MAX_QTY)throw Error('Quantidade acumulada excede 999999: '+out.label+'.')
      if(labels[out.code]&&labels[out.code]!==out.label)throw Error('Identificação ambígua de peças: '+out.code+'.')
      parts[out.code]=n;labels[out.code]=out.label;queries[out.code]=out.term
      reviewRequired.push(out)
      return out
    })
    if(unresolved.length)warnings.push('Há '+unresolved.length+' registro(s) sem peça física identificada. Não é uma BOM completa; não some como um projeto coberto.')
    const completeNominal=unresolved.length===0&&(!isKicad||Object.keys(parts).length>0)
    const project={name,parts,completeNominal,requiresReview:true}
    const suggestions=Object.keys(parts).map(code=>({code,quantity:parts[code],term:queries[code],label:labels[code]}))
    if(excluded.length)warnings.push(excluded.length+' KiCad BOM row(s) explicitly excluded by source attributes.')
    return {format:detected==='markdown'?'spice':detected,name,rows,parts,labels,unresolved,excluded,warnings,reviewRequired,suggestions,project,customProjects:completeNominal?{[name]:parts}:{},completeNominal,requiresReview:true}
  }
  function exportReport(report){
    if(!report||!Array.isArray(report.rows)||report.rows.length>MAX_ROWS)throw Error('Importe um circuito ou lista antes de exportar.')
    const source=String(report.format||'').startsWith('kicad-')?'kicad':report.format==='csv'?'csv':report.format==='graph'?'graph':'spice'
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
      }else{const literal=source==='kicad'&&row.mpn?row.mpn:row.value;if(typeof literal==='string'&&/^[A-Za-z0-9][A-Za-z0-9.-]{0,31}$/.test(literal))value=literal.toUpperCase()}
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
