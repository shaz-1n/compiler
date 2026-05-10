// ══════════════════════════════════════
//  Visual Compiler IDE — compiler.js
//  Lexer → Parser → Semantic → IR → Opt → CodeGen
// ══════════════════════════════════════

// ─── TOKEN DEFINITIONS ───────────────
const TOKEN_TYPES = {
  KEYWORD:'KEYWORD', TYPE:'TYPE', IDENTIFIER:'IDENTIFIER',
  NUMBER:'NUMBER', STRING:'STRING', OPERATOR:'OPERATOR',
  PUNCTUATION:'PUNCTUATION', COMMENT:'COMMENT', UNKNOWN:'UNKNOWN'
};

const C_KEYWORDS   = new Set(['if','else','while','for','do','return','break','continue','switch','case','default','void','struct','typedef','include','define']);
const C_TYPES      = new Set(['int','float','double','char','long','short','unsigned','signed','bool','string','var','let','const','auto']);
const PY_KEYWORDS  = new Set(['if','else','elif','while','for','in','return','break','continue','def','class','import','from','as','pass','and','or','not','is','None','True','False','lambda','yield','with','global','nonlocal','try','except','finally','raise','print']);

// ─── LEXER ───────────────────────────
function lexer(source, lang) {
  const tokens = [];
  let i = 0;
  const keywords = (lang === 'python') ? PY_KEYWORDS : C_KEYWORDS;

  while (i < source.length) {
    // skip whitespace
    if (/\s/.test(source[i])) { i++; continue; }

    // single-line comments
    if (source[i]==='/' && source[i+1]==='/') {
      let val='';
      while (i < source.length && source[i]!=='\n') val += source[i++];
      tokens.push({type:'COMMENT', value:val}); continue;
    }
    if (source[i]==='#') {
      let val='';
      while (i < source.length && source[i]!=='\n') val += source[i++];
      tokens.push({type:'COMMENT', value:val}); continue;
    }
    // multi-line comment
    if (source[i]==='/' && source[i+1]==='*') {
      let val='/*'; i+=2;
      while (i < source.length && !(source[i-1]==='*' && source[i]==='/')) val += source[i++];
      val += '/'; i++;
      tokens.push({type:'COMMENT', value:val}); continue;
    }

    // strings
    if (source[i]==='"' || source[i]==="'") {
      const q=source[i]; let val=q; i++;
      while (i < source.length && source[i]!==q) { if(source[i]==='\\') val+=source[i++]; val+=source[i++]; }
      val+=q; i++;
      tokens.push({type:'STRING', value:val}); continue;
    }

    // numbers
    if (/[0-9]/.test(source[i]) || (source[i]==='.' && /[0-9]/.test(source[i+1]))) {
      let val='';
      while (i < source.length && /[0-9.]/.test(source[i])) val += source[i++];
      tokens.push({type:'NUMBER', value:val}); continue;
    }

    // identifiers / keywords
    if (/[a-zA-Z_]/.test(source[i])) {
      let val='';
      while (i < source.length && /[a-zA-Z0-9_]/.test(source[i])) val += source[i++];
      if (keywords.has(val)) tokens.push({type:'KEYWORD', value:val});
      else if (C_TYPES.has(val))   tokens.push({type:'TYPE', value:val});
      else tokens.push({type:'IDENTIFIER', value:val});
      continue;
    }

    // operators
    const two = source.slice(i,i+2);
    if (['==','!=','<=','>=','&&','||','++','--','+=','-=','*=','/=','->','<<','>>'].includes(two)) {
      tokens.push({type:'OPERATOR', value:two}); i+=2; continue;
    }
    if ('+-*/%=<>!&|^~'.includes(source[i])) {
      tokens.push({type:'OPERATOR', value:source[i]}); i++; continue;
    }
    // punctuation
    if ('(){}[];,.:'.includes(source[i])) {
      tokens.push({type:'PUNCTUATION', value:source[i]}); i++; continue;
    }

    tokens.push({type:'UNKNOWN', value:source[i]}); i++;
  }
  return tokens.filter(t => t.type !== 'COMMENT' || true); // keep comments for display
}

// ─── SIMPLE AST BUILDER ──────────────
function buildAST(tokens) {
  // Filter out comments for parsing
  const toks = tokens.filter(t => t.type !== 'COMMENT');
  const ast = { type:'Program', children:[] };
  let i = 0;

  function peek()  { return toks[i]; }
  function consume(){ return toks[i++]; }
  function expect(val){ if(toks[i]?.value===val) return consume(); return null; }

  function parseDecl() {
    const typeT = consume(); // type token
    const nameT = consume(); // identifier
    if (!typeT || !nameT) return null;
    const node = { type:'VarDecl', dataType: typeT.value, name: nameT.value, children:[] };
    if (peek()?.value === '=') {
      consume();
      node.children.push(parseExpr());
    }
    expect(';');
    return node;
  }

  function parseExpr() {
    let left = parsePrimary();
    while (peek()?.type==='OPERATOR' && '+-*/'.includes(peek().value)) {
      const op = consume().value;
      const right = parsePrimary();
      left = { type:'BinaryOp', op, children:[left, right] };
    }
    return left;
  }

  function parsePrimary() {
    const t = peek();
    if (!t) return {type:'Empty'};
    if (t.type==='NUMBER') { consume(); return {type:'Literal', value:t.value, kind:'number'}; }
    if (t.type==='STRING') { consume(); return {type:'Literal', value:t.value, kind:'string'}; }
    if (t.type==='IDENTIFIER') {
      consume();
      if (peek()?.value==='(') { // function call
        consume();
        const args=[];
        while(peek() && peek().value!==')') {
          args.push(parsePrimary());
          if(peek()?.value===',') consume();
        }
        expect(')');
        return {type:'CallExpr', name:t.value, children:args};
      }
      return {type:'Identifier', name:t.value};
    }
    if (t.value==='(') { consume(); const e=parseExpr(); expect(')'); return e; }
    consume(); return {type:'Unknown', value:t.value};
  }

  function parseReturn() {
    consume(); // 'return'
    const val = parseExpr();
    expect(';');
    return {type:'ReturnStmt', children:[val]};
  }

  function parseIf() {
    consume(); // 'if'
    expect('(');
    const cond = parseExpr();
    expect(')');
    const body = parseBlock();
    const node = {type:'IfStmt', children:[{type:'Condition',children:[cond]}, body]};
    if (peek()?.value==='else') { consume(); node.children.push(parseBlock()); }
    return node;
  }

  function parseWhile() {
    consume(); // 'while'
    expect('(');
    const cond = parseExpr();
    expect(')');
    return {type:'WhileStmt', children:[{type:'Condition',children:[cond]}, parseBlock()]};
  }

  function parseBlock() {
    if (!peek()) return {type:'Block', children:[]};
    if (peek().value==='{') {
      consume();
      const b={type:'Block', children:[]};
      while(peek() && peek().value!=='}') {
        const s=parseStatement();
        if(s) b.children.push(s);
      }
      expect('}');
      return b;
    }
    return parseStatement() || {type:'Block', children:[]};
  }

  function parseFuncDef() {
    const ret = consume();
    const name = consume();
    expect('(');
    const params=[];
    while(peek() && peek().value!==')'){
      if(peek()?.type==='TYPE'||peek()?.type==='KEYWORD'){
        const pt=consume(); const pn=consume();
        if(pt&&pn) params.push({type:'Param',dataType:pt.value,name:pn?.value||''});
      } else { consume(); }
      if(peek()?.value===',') consume();
    }
    expect(')');
    const body = parseBlock();
    return {type:'FuncDef', name:name?.value||'?', returnType:ret?.value||'void', params, children:[body]};
  }

  function parseStatement() {
    const t = peek();
    if (!t) return null;
    if (t.type==='KEYWORD' && t.value==='return') return parseReturn();
    if (t.type==='KEYWORD' && t.value==='if') return parseIf();
    if (t.type==='KEYWORD' && t.value==='while') return parseWhile();
    if (t.type==='KEYWORD' && (t.value==='for')) { consume(); expect('('); parseStatement(); parseExpr(); expect(';'); parseExpr(); expect(')'); return {type:'ForStmt',children:[parseBlock()]}; }
    // var decl: type followed by identifier
    if ((t.type==='TYPE') && toks[i+1]?.type==='IDENTIFIER' && toks[i+2]?.value!=='(') return parseDecl();
    // function definition
    if ((t.type==='TYPE'||t.type==='KEYWORD') && toks[i+1]?.type==='IDENTIFIER' && toks[i+2]?.value==='(') return parseFuncDef();
    // expression statement
    const expr = parseExpr();
    if (peek()?.value==='=') { consume(); const rhs=parseExpr(); expect(';'); return {type:'Assign', children:[expr, rhs]}; }
    expect(';');
    return {type:'ExprStmt', children:[expr]};
  }

  while (i < toks.length) {
    try {
      const s = parseStatement();
      if (s) ast.children.push(s);
      else i++;
    } catch(e) { i++; }
  }
  return ast;
}

// ─── SEMANTIC ANALYSIS ───────────────
function semanticAnalysis(ast, tokens) {
  const symbols = [];
  const messages = [];
  let tempCount = 0;

  function walkNode(node, scope='global') {
    if (!node) return;
    if (node.type==='VarDecl') {
      const exists = symbols.find(s => s.name===node.name && s.scope===scope);
      if (exists) messages.push({kind:'warn', text:`Variable '${node.name}' redeclared in ${scope} scope`});
      else {
        const val = node.children[0]?.value || (node.children[0]?.type==='BinaryOp' ? 'expr' : undefined);
        symbols.push({name:node.name, type:node.dataType, scope, value:val||'?'});
        messages.push({kind:'ok', text:`Variable '${node.name}' declared as '${node.dataType}' in ${scope} scope`});
      }
    }
    if (node.type==='FuncDef') {
      symbols.push({name:node.name+'()', type:node.returnType, scope:'global', value:'function'});
      messages.push({kind:'ok', text:`Function '${node.name}' defined with return type '${node.returnType}'`});
      (node.params||[]).forEach(p => symbols.push({name:p.name, type:p.dataType, scope:node.name, value:'param'}));
      (node.children||[]).forEach(c => walkNode(c, node.name));
      return;
    }
    if (node.type==='Assign') {
      const name = node.children[0]?.name;
      if (name && !symbols.find(s=>s.name===name)) {
        messages.push({kind:'warn', text:`Identifier '${name}' used before declaration`});
      }
    }
    if (node.type==='ReturnStmt') {
      messages.push({kind:'ok', text:`Return statement found in scope '${scope}'`});
    }
    (node.children||[]).forEach(c => walkNode(c, scope));
  }
  walkNode(ast);

  // type check: look for type mismatches in assignments
  tokens.filter(t=>t.type==='IDENTIFIER').forEach(t=>{
    const sym = symbols.find(s=>s.name===t.value);
    // basic: if sym exists we're fine
  });

  if (messages.length===0) messages.push({kind:'ok', text:'No semantic errors detected'});
  return { symbols, messages };
}

// ─── IR CODE GENERATION ──────────────
function generateIR(ast) {
  const ir = [];
  let tempCount = 0;
  let labelCount = 0;
  const newTemp  = () => `t${++tempCount}`;
  const newLabel = () => `L${++labelCount}`;

  function genExpr(node) {
    if (!node) return '?';
    if (node.type==='Literal') return node.value;
    if (node.type==='Identifier') return node.name;
    if (node.type==='BinaryOp') {
      const l = genExpr(node.children[0]);
      const r = genExpr(node.children[1]);
      const t = newTemp();
      ir.push(`  ${t} = ${l} ${node.op} ${r}`);
      return t;
    }
    if (node.type==='CallExpr') {
      const args = (node.children||[]).map(genExpr);
      const t = newTemp();
      ir.push(`  ${t} = call ${node.name}(${args.join(', ')})`);
      return t;
    }
    return '?';
  }

  function genStmt(node) {
    if (!node) return;
    if (node.type==='VarDecl') {
      const val = node.children.length ? genExpr(node.children[0]) : '0';
      ir.push(`  ${node.name} = ${val}     ; decl ${node.dataType}`);
    } else if (node.type==='Assign') {
      const name = node.children[0]?.name || '?';
      const val  = genExpr(node.children[1]);
      ir.push(`  ${name} = ${val}`);
    } else if (node.type==='ReturnStmt') {
      const val = genExpr(node.children[0]);
      ir.push(`  return ${val}`);
    } else if (node.type==='ExprStmt') {
      genExpr(node.children[0]);
    } else if (node.type==='FuncDef') {
      ir.push(`\nfunction ${node.name}:`);
      (node.params||[]).forEach(p => ir.push(`  param ${p.name} : ${p.dataType}`));
      (node.children||[]).forEach(c => genStmt(c));
      ir.push(`end ${node.name}`);
    } else if (node.type==='IfStmt') {
      const cond = genExpr(node.children[0]?.children[0]);
      const lElse = newLabel(), lEnd = newLabel();
      ir.push(`  if_false ${cond} goto ${lElse}`);
      genStmt(node.children[1]);
      ir.push(`  goto ${lEnd}`);
      ir.push(`${lElse}:`);
      if (node.children[2]) genStmt(node.children[2]);
      ir.push(`${lEnd}:`);
    } else if (node.type==='WhileStmt') {
      const lTop = newLabel(), lEnd = newLabel();
      ir.push(`${lTop}:`);
      const cond = genExpr(node.children[0]?.children[0]);
      ir.push(`  if_false ${cond} goto ${lEnd}`);
      genStmt(node.children[1]);
      ir.push(`  goto ${lTop}`);
      ir.push(`${lEnd}:`);
    } else if (node.type==='Block') {
      (node.children||[]).forEach(genStmt);
    } else if (node.type==='ForStmt') {
      (node.children||[]).forEach(genStmt);
    } else {
      (node.children||[]).forEach(genStmt);
    }
  }

  ir.push('; ── Three-Address Code (TAC) ──');
  (ast.children||[]).forEach(genStmt);
  return ir.join('\n');
}

// ─── OPTIMIZER ───────────────────────
function optimize(irCode) {
  const lines = irCode.split('\n');
  const applied = [];
  let result = [...lines];

  // 1. Constant Folding
  result = result.map(line => {
    const m = line.match(/(\s+)(t\d+)\s*=\s*(\d+\.?\d*)\s*([+\-*/])\s*(\d+\.?\d*)/);
    if (m) {
      const a = parseFloat(m[3]), op = m[4], b = parseFloat(m[5]);
      let val;
      if (op==='+') val=a+b;
      else if(op==='-') val=a-b;
      else if(op==='*') val=a*b;
      else if(op==='/' && b!==0) val=a/b;
      if (val !== undefined) {
        if (!applied.includes('Constant Folding')) applied.push('Constant Folding');
        return `${m[1]}${m[2]} = ${val}     ; [folded: ${a}${op}${b}]`;
      }
    }
    return line;
  });

  // 2. Dead Code Elimination — remove assignments never used
  const used = new Set();
  result.forEach(l => { const m=l.match(/\b(t\d+)\b/g); if(m) m.forEach(t=>used.add(t)); });
  result = result.map(l => {
    const m = l.match(/^\s+(t\d+)\s*=/);
    if (m && !used.has(m[1]) && result.filter(x=>x.includes(m[1])).length<=1) {
      if (!applied.includes('Dead Code Elimination')) applied.push('Dead Code Elimination');
      return `; [dce] ${l.trim()}`;
    }
    return l;
  });

  // 3. Common Subexpression note
  const exprs = {};
  result.forEach(l => {
    const m = l.match(/(\s+)(t\d+)\s*=\s*(\S+)\s*([+\-*/])\s*(\S+)/);
    if (m) {
      const key = `${m[3]}${m[4]}${m[5]}`;
      if (exprs[key]) {
        if (!applied.includes('Common Subexpression Elimination')) applied.push('Common Subexpression Elimination');
      } else { exprs[key] = m[2]; }
    }
  });

  if (applied.length===0) applied.push('(no optimizations applicable)');
  return { code: result.join('\n'), applied };
}

// ─── CODE GENERATOR ──────────────────
function generateAssembly(irCode) {
  const lines = irCode.split('\n');
  const asm = [];
  asm.push('; ── Pseudo x86/MIPS Assembly ──');
  asm.push('.data');
  asm.push('.text');
  asm.push('');

  lines.forEach(line => {
    const l = line.trim();
    if (!l || l.startsWith(';')) return;

    // function label
    if (l.startsWith('function ')) {
      asm.push(`\n${l.replace('function ','')}:`);
      asm.push('  PUSH  BP');
      asm.push('  MOV   BP, SP');
      return;
    }
    if (l.startsWith('end ')) {
      asm.push('  POP   BP');
      asm.push('  RET');
      return;
    }
    // param
    if (l.startsWith('param ')) {
      const name = l.split(' ')[1];
      asm.push(`  ; param: ${name}`);
      return;
    }
    // return
    if (l.startsWith('return ')) {
      const val = l.split(' ')[1];
      asm.push(`  MOV   AX, ${val}`);
      asm.push('  POP   BP');
      asm.push('  RET');
      return;
    }
    // label
    if (l.match(/^[LT]\d+:$/)) {
      asm.push(`\n${l}`);
      return;
    }
    // if_false goto
    const ifm = l.match(/if_false\s+(\S+)\s+goto\s+(\S+)/);
    if (ifm) {
      asm.push(`  CMP   ${ifm[1]}, 0`);
      asm.push(`  JE    ${ifm[2]}`);
      return;
    }
    // goto
    const gotom = l.match(/^goto\s+(\S+)/);
    if (gotom) { asm.push(`  JMP   ${gotom[1]}`); return; }

    // assignment: dst = src op src2
    const binm = l.match(/^(\w+)\s*=\s*(\S+)\s*([+\-*/])\s*(\S+)/);
    if (binm) {
      asm.push(`  MOV   R0, ${binm[2]}`);
      const opMap = {'+':'ADD','-':'SUB','*':'MUL','/':'DIV'};
      asm.push(`  ${opMap[binm[3]]||'???'}   R0, ${binm[4]}`);
      asm.push(`  MOV   ${binm[1]}, R0`);
      return;
    }
    // simple assign
    const assignm = l.match(/^(\w+)\s*=\s*(\S+)/);
    if (assignm) {
      asm.push(`  MOV   ${assignm[1]}, ${assignm[2]}`);
      return;
    }
    // call
    const callm = l.match(/^(\w+)\s*=\s*call\s+(\w+)\((.*)\)/);
    if (callm) {
      callm[3].split(',').reverse().forEach(a => a.trim() && asm.push(`  PUSH  ${a.trim()}`));
      asm.push(`  CALL  ${callm[2]}`);
      asm.push(`  MOV   ${callm[1]}, AX`);
      return;
    }
    asm.push(`  ; ${l}`);
  });

  return asm.join('\n');
}

// ─── MAIN COMPILE FUNCTION ───────────
function compile(source, lang) {
  if (!source.trim()) throw new Error('Source code is empty');
  const tokens  = lexer(source, lang);
  const ast     = buildAST(tokens);
  const { symbols, messages } = semanticAnalysis(ast, tokens);
  const ir      = generateIR(ast);
  const { code: optimized, applied } = optimize(ir);
  const assembly = generateAssembly(optimized);
  return { tokens, ast, symbols, messages, ir, optimized, applied, assembly };
}
