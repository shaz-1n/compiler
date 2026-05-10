// ══════════════════════════════════════
//  Visual Compiler IDE — app.js
//  UI logic, tab switching, rendering
// ══════════════════════════════════════

let currentLang = 'c';
let lastResult  = null;
let phaseTimer  = null;

const SAMPLES = {
  c: `#include <stdio.h>

int factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

int main() {
    int x = 5;
    int y = 10;
    int z = x + y;
    int result = factorial(z);
    return result;
}`,
  cpp: `#include <iostream>
using namespace std;

int add(int a, int b) {
    return a + b;
}

int main() {
    int x = 3;
    int y = 4;
    int sum = add(x, y);
    int sq = sum * sum;
    cout << sq;
    return 0;
}`,
  python: `def fibonacci(n):
    if n <= 1:
        return n
    a = fibonacci(n - 1)
    b = fibonacci(n - 2)
    return a + b

x = 10
result = fibonacci(x)
print(result)`,
  javascript: `function isPrime(n) {
    if (n < 2) return false;
    let i = 2;
    while (i < n) {
        if (n % i == 0) return false;
        i = i + 1;
    }
    return true;
}

let num = 17;
let result = isPrime(num);
console.log(result);`
};

// ─── INIT ────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  const editor = document.getElementById('code-editor');
  editor.value = SAMPLES['c'];
  syncLineNumbers();
  document.getElementById('phase-progress').style.display = 'flex';
  updateEditorMeta();

  editor.addEventListener('keyup', updateEditorMeta);
  editor.addEventListener('click', updateEditorMeta);
  editor.addEventListener('scroll', () => {
    document.getElementById('line-numbers').scrollTop = editor.scrollTop;
  });
});

// ─── NAVIGATION ──────────────────────
function showSection(name) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('section-' + name).classList.add('active');
  document.getElementById('nav-' + name).classList.add('active');
}

// ─── EDITOR HELPERS ──────────────────
function syncLineNumbers() {
  const editor = document.getElementById('code-editor');
  const lines  = editor.value.split('\n');
  document.getElementById('line-numbers').innerHTML =
    lines.map((_,i) => `<div>${i+1}</div>`).join('');
  document.getElementById('char-count').textContent = editor.value.length + ' chars';
}

function updateEditorMeta() {
  const editor = document.getElementById('code-editor');
  const txt = editor.value.substring(0, editor.selectionStart);
  const ln  = txt.split('\n').length;
  const col = txt.split('\n').pop().length + 1;
  document.getElementById('cursor-pos').textContent = `Ln ${ln}, Col ${col}`;
  document.getElementById('char-count').textContent = editor.value.length + ' chars';
}

function handleTab(e) {
  if (e.key === 'Tab') {
    e.preventDefault();
    const editor = document.getElementById('code-editor');
    const s = editor.selectionStart, end = editor.selectionEnd;
    editor.value = editor.value.substring(0,s) + '    ' + editor.value.substring(end);
    editor.selectionStart = editor.selectionEnd = s + 4;
    syncLineNumbers();
  }
}

function setLanguage(lang) {
  currentLang = lang;
  document.getElementById('lang-label').textContent = 'Language: ' + lang.toUpperCase();
  if (!document.getElementById('code-editor').value.trim() ||
      Object.values(SAMPLES).includes(document.getElementById('code-editor').value)) {
    document.getElementById('code-editor').value = SAMPLES[lang] || '';
    syncLineNumbers();
  }
}

function loadSample() {
  document.getElementById('code-editor').value = SAMPLES[currentLang] || '';
  syncLineNumbers();
  toast('Sample code loaded ✅');
}

function clearEditor() {
  document.getElementById('code-editor').value = '';
  syncLineNumbers();
  resetOutputs();
  toast('Editor cleared');
}

// ─── TAB SWITCHING ───────────────────
function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  document.getElementById('content-' + name).classList.add('active');
}

// ─── PHASE STEPPER ───────────────────
const STEPS = ['lexer','syntax','semantic','ir','opt','target'];

function resetSteps() {
  STEPS.forEach(s => {
    const dot = document.querySelector(`#step-${s} .step-dot`);
    if (dot) { dot.classList.remove('done','active'); }
  });
  document.querySelectorAll('.progress-line').forEach(l => l.classList.remove('done'));
}

async function animateSteps(onStep) {
  resetSteps();
  for (let i=0; i<STEPS.length; i++) {
    const dot = document.querySelector(`#step-${STEPS[i]} .step-dot`);
    if (dot) dot.classList.add('active');
    await delay(280);
    if (onStep) onStep(STEPS[i], i);
    if (dot) { dot.classList.remove('active'); dot.classList.add('done'); }
    const lines = document.querySelectorAll('.progress-line');
    if (lines[i]) lines[i].classList.add('done');
    await delay(120);
  }
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

// ─── COMPILE ─────────────────────────
async function runCompiler() {
  const source = document.getElementById('code-editor').value;
  if (!source.trim()) { toast('⚠️ Editor is empty'); return; }

  const btn = document.getElementById('compile-btn');
  btn.classList.add('running');
  btn.textContent = '⏳ Compiling…';

  resetOutputs();
  showConsole([]);

  try {
    const result = compile(source, currentLang);
    lastResult = result;

    await animateSteps((step) => {
      if (step==='lexer') renderTokens(result.tokens);
      else if (step==='syntax') renderAST(result.ast);
      else if (step==='semantic') renderSemantic(result.symbols, result.messages);
      else if (step==='ir') document.getElementById('ir-output').textContent = result.ir;
      else if (step==='opt') renderOptimized(result.optimized, result.applied);
      else if (step==='target') document.getElementById('assembly-output').textContent = result.assembly;
    });

    const consoleLines = [
      {cls:'console-ok', text:`✅ Compilation successful`},
      {cls:'console-info', text:`🔤 Tokens: ${result.tokens.length}`},
      {cls:'console-info', text:`🌳 AST nodes: ${countNodes(result.ast)}`},
      {cls:'console-info', text:`⚡ Optimizations: ${result.applied.join(', ')}`},
    ];
    result.messages.filter(m=>m.kind==='warn').forEach(m =>
      consoleLines.push({cls:'console-warn', text:`⚠️ ${m.text}`})
    );
    showConsole(consoleLines);
    toast('Compilation complete ✅');

  } catch(err) {
    showConsole([{cls:'console-error', text:`❌ ${err.message}`}]);
    toast('Compilation error ❌');
  }

  btn.classList.remove('running');
  btn.innerHTML = '<span class="btn-icon">▶</span> Compile';
}

function countNodes(node) {
  if (!node) return 0;
  return 1 + (node.children||[]).reduce((a,c) => a+countNodes(c), 0);
}

// ─── RENDERERS ───────────────────────
function renderTokens(tokens) {
  const grid = document.getElementById('token-output');
  grid.innerHTML = '';
  tokens.forEach((tok, idx) => {
    const chip = document.createElement('div');
    chip.className = `token-chip token-${tok.type.toLowerCase()}`;
    chip.style.animationDelay = (idx * 20) + 'ms';
    chip.innerHTML = `<span class="chip-val">${escHtml(tok.value)}</span><span class="chip-type">${tok.type}</span>`;
    chip.title = `Type: ${tok.type}\nValue: ${tok.value}`;
    grid.appendChild(chip);
  });
}

function renderAST(ast) {
  const container = document.getElementById('ast-output');
  container.innerHTML = '';
  const tree = document.createElement('div');
  tree.className = 'ast-tree';
  renderASTNode(ast, tree, '', true);
  container.appendChild(tree);
}

function renderASTNode(node, parent, prefix, isLast) {
  if (!node) return;
  const el = document.createElement('div');
  el.className = 'ast-node';
  const connector = prefix + (isLast ? '└─ ' : '├─ ');
  let label = `<span class="ast-type">${node.type}</span>`;
  if (node.name)       label += ` <span class="ast-val">"${escHtml(node.name)}"</span>`;
  if (node.value)      label += ` <span class="ast-val">= ${escHtml(node.value)}</span>`;
  if (node.op)         label += ` <span class="ast-val">[${escHtml(node.op)}]</span>`;
  if (node.dataType)   label += ` <span style="color:#c792ea"> :${escHtml(node.dataType)}</span>`;
  if (node.returnType) label += ` <span style="color:#c792ea"> →${escHtml(node.returnType)}</span>`;
  el.innerHTML = `<span class="ast-indent" style="white-space:pre">${escHtml(connector)}</span>${label}`;
  parent.appendChild(el);
  const children = node.children || [];
  children.forEach((child, i) => {
    renderASTNode(child, parent, prefix + (isLast ? '   ' : '│  '), i===children.length-1);
  });
}

function renderSemantic(symbols, messages) {
  const out = document.getElementById('semantic-output');
  // Symbol table
  let html = '<table class="symbol-table"><thead><tr><th>Name</th><th>Type</th><th>Scope</th><th>Value</th></tr></thead><tbody>';
  symbols.forEach(s => {
    html += `<tr><td class="sym-name">${escHtml(s.name)}</td><td class="sym-type">${escHtml(s.type||'?')}</td><td class="sym-scope">${escHtml(s.scope||'global')}</td><td class="sym-val">${escHtml(s.value||'?')}</td></tr>`;
  });
  if (!symbols.length) html += '<tr><td colspan="4" style="color:var(--text-muted);text-align:center">No symbols found</td></tr>';
  html += '</tbody></table>';
  // Messages
  messages.forEach(m => {
    const cls = m.kind==='ok' ? 'sem-ok' : m.kind==='warn' ? 'sem-warn' : 'sem-error';
    const icon = m.kind==='ok' ? '✅' : m.kind==='warn' ? '⚠️' : '❌';
    html += `<div class="semantic-msg ${cls}">${icon} ${escHtml(m.text)}</div>`;
  });
  out.innerHTML = html;
}

function renderOptimized(code, applied) {
  document.getElementById('optimized-output').textContent = code;
  const infoEl = document.getElementById('opt-info');
  const badges = applied.map(a => `<span class="opt-badge">⚡ ${escHtml(a)}</span>`).join('');
  infoEl.innerHTML = `<div class="opt-badges">${badges}</div>`;
}

// ─── CONSOLE ─────────────────────────
function showConsole(lines) {
  const cons = document.getElementById('error-console');
  cons.style.display = 'block';
  document.getElementById('console-content').innerHTML =
    lines.map(l => `<div class="${l.cls}">${escHtml(l.text)}</div>`).join('');
}

function resetOutputs() {
  document.getElementById('token-output').innerHTML   = '<div class="empty-state">Click <strong>Compile</strong> to see token analysis</div>';
  document.getElementById('ast-output').innerHTML     = '<div class="empty-state">Click <strong>Compile</strong> to visualize AST</div>';
  document.getElementById('semantic-output').innerHTML= '<div class="empty-state">Click <strong>Compile</strong> to run semantic analysis</div>';
  document.getElementById('ir-output').textContent    = 'Click Compile to generate IR...';
  document.getElementById('optimized-output').textContent = 'Click Compile to see optimizations...';
  document.getElementById('assembly-output').textContent  = 'Click Compile to generate assembly...';
  document.getElementById('opt-info').innerHTML = '';
  resetSteps();
}

// ─── PHASE MODALS ────────────────────
const PHASE_INFO = {
  lexer: {
    title:'🔤 Lexical Analysis',
    desc:'The lexer (tokenizer) reads raw source code character-by-character and groups characters into meaningful units called tokens.',
    example:`Input: int x = 5 + 3;

Tokens:
  [TYPE]        int
  [IDENTIFIER]  x
  [OPERATOR]    =
  [NUMBER]      5
  [OPERATOR]    +
  [NUMBER]      3
  [PUNCTUATION] ;`
  },
  syntax: {
    title:'🌳 Syntax Analysis (Parsing)',
    desc:'The parser checks whether the token stream conforms to the grammatical rules of the language and builds an Abstract Syntax Tree (AST).',
    example:`VarDecl :int "x"
  └─ BinaryOp [+]
       ├─ Literal = 5
       └─ Literal = 3`
  },
  semantic: {
    title:'🔍 Semantic Analysis',
    desc:'Checks for semantic correctness beyond grammar: type compatibility, scope rules, undeclared variables, and function signatures.',
    example:`Symbol Table:
  x  | int | global | 8
  
Checks:
  ✅ x declared as 'int'
  ✅ Types compatible in expression
  ✅ No undeclared identifiers`
  },
  ir: {
    title:'📦 Intermediate Code (TAC)',
    desc:'The AST is flattened into Three-Address Code (TAC): each instruction has at most one operator and three operands.',
    example:`t1 = 5 + 3
x = t1`
  },
  opt: {
    title:'⚡ Code Optimization',
    desc:'Optimizations are applied to the IR to improve speed and reduce code size without changing the semantics.',
    example:`Before:  t1 = 5 + 3
After (Constant Folding):
         t1 = 8    ; [folded: 5+3]

Techniques:
 • Constant Folding
 • Dead Code Elimination
 • Common Subexpression Elimination`
  },
  codegen: {
    title:'🖥️ Target Code Generation',
    desc:'The optimized IR is translated into pseudo-assembly instructions mimicking real x86/MIPS architecture.',
    example:`  MOV   R0, 5
  ADD   R0, 3
  MOV   x, R0`
  }
};

function openPhaseModal(phase) {
  const info = PHASE_INFO[phase];
  if (!info) return;
  document.getElementById('modal-content').innerHTML =
    `<h2>${info.title}</h2><p>${escHtml(info.desc)}</p><code>${escHtml(info.example)}</code>`;
  document.getElementById('modal-overlay').classList.add('open');
}
function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
}

// ─── UTILS ───────────────────────────
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}
