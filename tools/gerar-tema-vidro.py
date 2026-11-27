#!/usr/bin/env python3
"""
Gera src/design-system/theme-vidro.css: tema claro "Vidro" do Hermes (fundo em degradê, cartões de vidro,
pílulas pretas para ação principal, cartões em carvão para destaque, verde Stone como acento).
Vale com  <html data-theme="stone" data-mode="vidro">.  Só as regras de cor por classe são geradas
(slate e emerald); o restante é manual. Rode de novo se surgirem classes de cor novas:
    python3 tools/gerar-tema-vidro.py
"""
import re, glob, pathlib
RAIZ = pathlib.Path(__file__).resolve().parent.parent
P = ':root[data-theme="stone"][data-mode="vidro"]'

BG = {
 'slate':   {50:'rgba(245,255,245,.5)',100:'rgba(30,40,30,.045)',200:'rgba(30,40,30,.08)',300:'rgba(30,40,30,.13)',400:'#96A096',500:'#647064',600:'#505A50',700:'#3C463C',800:'#2B332B',900:'#1E281E',950:'#141B14'},
 'emerald': {50:'rgba(0,215,0,.07)',100:'rgba(165,250,0,.13)',200:'rgba(165,250,0,.2)',300:'#87FF4B',400:'#00D700',500:'#007D00',600:'#00461E',700:'#003317',800:'#00461E',900:'#003317',950:'#00240F'},
}
TX = {
 'slate':   {50:'#F5FFF5',100:'#ECF1EB',200:'#C8D2C8',300:'#647064',400:'#505A50',500:'#505A50',600:'#3C463C',700:'#2B332B',800:'#1E281E',900:'#1E281E',950:'#141B14'},
 'amber':   {400:'#8A5200',500:'#A35F00',600:'#965600',700:'#7A4700',800:'#653A00',900:'#4D2C00'},
 'red':     {400:'#C23030',500:'#CC2E2E',600:'#BF2B2B',700:'#A82020',800:'#8C1A1A',900:'#701414'},
 'emerald': {50:'#F5FFF5',100:'#D2FF7D',200:'#A5FA00',300:'#87FF4B',400:'#007D00',500:'#007D00',600:'#00461E',700:'#003317',800:'#003317',900:'#00240F',950:'#00240F'},
}
BD = {
 'slate':   {50:'rgba(30,40,30,.04)',100:'rgba(30,40,30,.06)',200:'rgba(30,40,30,.09)',300:'rgba(30,40,30,.14)',400:'rgba(30,40,30,.22)',500:'rgba(30,40,30,.3)',600:'rgba(30,40,30,.4)',700:'rgba(30,40,30,.5)'},
 'emerald': {100:'rgba(0,215,0,.18)',200:'rgba(165,250,0,.3)',300:'rgba(0,125,0,.45)',400:'#007D00',500:'#00461E',600:'#00461E',700:'#003317'},
}
TABELA = {'bg':BG,'from':BG,'via':BG,'to':BG,'text':TX,'placeholder':TX,'stroke':TX,'fill':TX,'accent':TX,
          'border':BD,'ring':BD,'divide':BD,'outline':BD}
PROP = {'placeholder':'color','bg':'background-color','text':'color','border':'border-color','divide':'border-color','stroke':'stroke','fill':'fill','accent':'accent-color','outline':'outline-color'}
ESTADO = {'hover':':hover','focus':':focus','focus-visible':':focus-visible','active':':active','disabled':':disabled','focus-within':':focus-within'}

def perto(tab, passo): return tab[min(tab, key=lambda k: abs(k-passo))]
def alpha(cor, a):
    if a is None: return cor
    al = int(a)/100
    if cor.startswith('#'):
        return f'rgba({int(cor[1:3],16)},{int(cor[3:5],16)},{int(cor[5:7],16)},{al:g})'
    m = re.match(r'rgba\((\d+),(\d+),(\d+),([\d.]+)\)', cor)
    return f'rgba({m.group(1)},{m.group(2)},{m.group(3)},{float(m.group(4))*al:.3g})' if m else cor
def esc(c): return re.sub(r'([:/.\[\]%#])', r'\\\1', c)

toks = set()
for f in glob.glob(str(RAIZ/'src/**/*.tsx'), recursive=True):
    for m in re.finditer(r'(?<![\w-])((?:[a-z-]+:)*)(text|bg|border|ring|divide|from|to|via|fill|stroke|placeholder|accent|outline)-(slate|emerald|amber|red)-(\d{2,3})(?:/(\d+))?', open(f,encoding='utf-8').read()):
        toks.add(m.groups())

regras = []
for var, prop, pal, passo, a in sorted(toks, key=lambda t:(t[1],t[2],int(t[3]),t[0],t[4] or '')):
    vs = [v for v in var.rstrip(':').split(':') if v]
    if any(v not in ESTADO and v != 'placeholder' for v in vs): continue
    tab = TABELA[prop].get(pal)
    if not tab: continue
    cor = alpha(perto(tab, int(passo)), a)
    cls = f'{var}{prop}-{pal}-{passo}' + (f'/{a}' if a else '')
    sel = '.' + esc(cls)
    for v in vs:
        sel += ESTADO.get(v, '::placeholder' if v == 'placeholder' else '')
    if prop == 'placeholder': sel += '::placeholder'
    if prop in ('from','via','to'): corpo = f'--tw-gradient-{prop}:{cor}'
    elif prop == 'ring': corpo = f'--tw-ring-color:{cor}'
    elif prop == 'divide': sel = '.' + esc(cls) + ' > :not(:last-child)'; corpo = f'border-color:{cor}'
    else: corpo = f'{PROP[prop]}:{cor}'
    regras.append(f'{P} {sel}{{{corpo}}}')

ESCUROS = ['.bg-slate-800','.bg-slate-900','.bg-slate-950','.bg-emerald-800','.bg-emerald-900','[class*="from-slate-9"]','[class*="from-slate-8"]','[class*="from-emerald-9"]','[data-st="hero"]']
def _desc(n): return ', '.join(f'{P} {e} .text-slate-{n}' for e in ESCUROS)
ESCURO_200, ESCURO_300, ESCURO_400, ESCURO_500 = _desc(200), _desc(300), _desc(400), _desc(500)

CSS = f'''/* ===========================================================================
   TEMA VIDRO (claro): vale com  <html data-theme="stone" data-mode="vidro">.
   Camada por cima do Stone: fundo em degradê suave, cartões de vidro translúcido, navegação central
   em pílula (visão ativa em preto), botões de ação em círculos, cartões em carvão só para destaque.
   Acento: verde Stone (a marca do Hermes). Regras de cor geradas por tools/gerar-tema-vidro.py.
   =========================================================================== */

{P} {{
  color-scheme: light;
  --v-ink: #00461E;
  --v-charcoal: #1E281E;
  --v-glass: rgba(255,255,255,.64);
  --v-glass-line: rgba(255,255,255,.82);
  --v-shadow: 0 10px 34px rgba(34,46,40,.08);
  --color-slate-50:#F5FFF5; --color-slate-100:#ECF1EB; --color-slate-200:#C8D2C8; --color-slate-300:#96A096;
  --color-slate-400:#647064; --color-slate-500:#505A50; --color-slate-600:#3C463C; --color-slate-700:#2B332B;
  --color-slate-800:#1E281E; --color-slate-900:#1E281E; --color-slate-950:#141B14;
  --color-emerald-400:#00D700; --color-emerald-500:#007D00; --color-emerald-600:#00461E;
  --color-emerald-700:#003317; --color-emerald-800:#00461E; --color-emerald-900:#003317; --color-emerald-950:#00240F;
}}
{P} {{ background:#C8D2C8; }}
{P} ::selection {{ background: rgba(0,215,0,.28); }}

/* ---------- Fundo: degradê suave de ponta a ponta (fixo, sem repintar ao rolar) ---------- */
{P} body {{ background: transparent; }}
{P} body::before {{
  content:""; position:fixed; inset:0; z-index:-1; pointer-events:none;
  background:
    radial-gradient(58rem 38rem at 4% -8%, rgba(0,215,0,.06), transparent 66%),
    radial-gradient(52rem 34rem at 98% 5%, rgba(0,130,103,.07), transparent 64%),
    linear-gradient(135deg, #96A096 0%, #C8D2C8 38%, #ECF1EB 76%, #F5FFF5 100%);
}}
{P} .min-h-screen.bg-slate-50, {P} .min-h-screen.bg-slate-100 {{ background-color: transparent; }}

/* ---------- Superfícies de vidro ---------- */
{P} .bg-white {{ background-color: var(--v-glass); }}
{P} .bg-white\\\\/90, {P} .bg-white\\\\/95 {{ background-color: rgba(255,255,255,.78); }}
{P} .bg-white[class*="border-slate-"] {{ border-color: var(--v-glass-line); }}
{P} .shadow-sm {{ box-shadow: var(--v-shadow); }}
{P} .shadow-md, {P} .shadow-lg, {P} .shadow-xl {{ box-shadow: 0 18px 44px rgba(34,46,40,.14); }}
@media (min-width: 768px) {{
  {P} .bg-white.rounded-2xl, {P} .bg-white.rounded-3xl, {P} [data-st="card"] {{
    -webkit-backdrop-filter: blur(22px) saturate(150%); backdrop-filter: blur(22px) saturate(150%);
  }}
}}
{P} [role="dialog"].bg-white {{ background-color: rgba(255,255,255,.93); }}

/* ---------- Tipografia: títulos em peso médio, mais apertados ---------- */
{P} h1, {P} h2 {{ font-family: "ABC Gravity", "Roobert", system-ui, sans-serif; font-weight: 400; letter-spacing: -0.035em; }}
{P} .font-black, {P} .font-extrabold {{ font-weight: 600; }}

/* ---------- Cabeçalho: marca à esquerda, visões no centro, ações em círculos à direita ---------- */
{P} [data-st="header"] {{ background: transparent; border: 0; }}
{P} [data-st="header-inner"] {{
  background: transparent; border: 0; border-radius:0; box-shadow:none;
  -webkit-backdrop-filter:none; backdrop-filter:none;
}}
{P} [data-st="app-shell"] {{ min-height:100vh; background:transparent; isolation:isolate; }}
{P} [data-st="workspace"] {{ width:min(calc(100% - 64px),1840px); max-width:none; margin:0 auto; padding:clamp(22px,2vw,34px) 0 56px; }}
{P} [data-st="header-inner"] {{ min-height:62px; padding:8px 18px; transition:transform .3s cubic-bezier(.2,.8,.36,1); }}
@media (min-width:1280px) {{ {P} [data-st="header-inner"] {{ width:min(calc(100% - 64px),1840px); max-width:none; margin:0 auto; }} }}
{P} [data-st="header-inner"]:hover {{ box-shadow:none; }}
{P} [data-st="header-inner"] button[class*="bg-emerald-600"] {{ background-color: var(--v-ink); color: #fff; }}
{P} [data-st="header-views"] {{ background: rgba(255,255,255,.7); border-color: rgba(255,255,255,.9); }}
{P} [data-st="header-views"] button {{ position:relative; isolation:isolate; transition:color .2s ease, transform .2s ease; }}
{P} [data-st="header-views"] button:hover {{ transform:translateY(-1px); }}
{P} [data-st="header-views"] button:active {{ transform:scale(.97); }}
@media (min-width: 1280px) {{
  {P} [data-st="header-views"] {{ position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); }}
  {P} [data-st="header-user-text"], {P} [data-st="header-label"] {{ display:none; }}
  {P} [data-st="header-iconbtn"] {{ width:44px; height:44px; padding:0; justify-content:center; background: rgba(255,255,255,.7); border-color: rgba(255,255,255,.9); }}
  {P} [data-st="header-user"] {{ border-left: 0; padding-left: 0; }}
}}

/* ---------- Menu lateral da Performance (telas largas) ---------- */
@media (min-width: 1024px) {{
  {P} [data-st="perf-nav"] {{ background: var(--v-glass); border: 1px solid var(--v-glass-line); box-shadow: var(--v-shadow); -webkit-backdrop-filter: blur(22px); backdrop-filter: blur(22px); }}
  {P} [data-st="perf-nav"] button svg {{ color: #505A50; }}
  {P} [data-st="perf-nav"] button:hover {{ background: rgba(30,40,30,.06); }}
  {P} [data-st="perf-nav"] button[data-active="true"], {P} [data-st="perf-nav"] button[data-active="true"]:hover {{ background: var(--v-ink); }}
  {P} [data-st="perf-nav"] button[data-active="true"] svg {{ color: #fff; }}
}}
{P} [data-st="perf-nav"] {{ background-color: var(--v-glass); }}

/* ---------- Cartões, destaque em carvão ---------- */
{P} [data-st="card"] {{ background-color: var(--v-glass); border: 1px solid var(--v-glass-line); box-shadow: var(--v-shadow); }}
{P} [data-st="card"]:not(.border-emerald-200) {{ border-color: var(--v-glass-line); }}
{P} [data-st="hero"] {{ background: var(--v-charcoal); border: 0; box-shadow: 0 18px 44px rgba(34,46,40,.22); }}
{P} [data-st="hero"] button.bg-emerald-500 {{ background-color: #00D700; color: #1E281E; }}
{P} .bg-emerald-800, {P} .bg-emerald-900 {{ background-color: var(--v-charcoal); }}
{P} .bg-emerald-800 {{ box-shadow: 0 18px 44px rgba(34,46,40,.2); }}
{P} .bg-emerald-500.text-white, {P} .bg-emerald-400.text-white {{ color: #1E281E; }}
/* Medalhas douradas: número escuro */
{P} .bg-amber-300.text-white, {P} .bg-amber-400.text-white, {P} .bg-amber-500.text-white {{ color: #3B2600; }}
/* Etiquetas coloridas pelas cores do gráfico (fundo definido na hora): texto escuro */
{P} [class*="text-white"][style*="background"] {{ color: #1E281E; }}
/* Dentro de botões e abas pretos: selos e textos verdes ficam claros */
{P} .bg-emerald-600 [class*="bg-emerald-50"], {P} .bg-emerald-600 [class*="bg-emerald-100"], {P} .bg-emerald-600 [class*="bg-emerald-200"] {{ background-color: rgba(255,255,255,.18); }}
{P} .bg-emerald-600 [class*="text-emerald-"] {{ color: #D2FF7D; }}
{P} .bg-emerald-600 svg {{ color: inherit; }}

/* ---------- Painéis escuros (carvão): textos de apoio ficam claros ---------- */
{ESCURO_200} {{ color: #F5FFF5; }}
{ESCURO_300} {{ color: #C8D2C8; }}
{ESCURO_400} {{ color: #96A096; }}
{ESCURO_500} {{ color: #96A096; }}

/* ---------- Campos ---------- */
{P} input, {P} select, {P} textarea {{ color-scheme: light; }}

/* ---------- Painel operacional: entrada escalonada e superfície de vidro ---------- */
@keyframes hm-rise-in {{ from {{ opacity:0; transform:translateY(18px); filter:blur(7px); }} to {{ opacity:1; transform:translateY(0); filter:blur(0); }} }}
{P} [data-st="app-shell"] > [data-st="header"] {{ animation:hm-rise-in .65s cubic-bezier(.22,1,.36,1) both; }}
{P} [data-st="overview-row"] {{ min-height:116px; gap:clamp(28px,5vw,80px); }}
{P} [data-st="overview-row"] h2 {{ font-size:clamp(40px,2.8vw,52px); line-height:1; }}
@media (min-width:1280px) {{ {P} [data-st="admin-dashboard"] {{ padding-left:clamp(144px,8vw,168px); }} }}
{P} .hm-dock-button {{ display:grid; width:48px; height:48px; place-items:center; border-radius:999px; color:#505A50; transition:transform .24s cubic-bezier(.22,1,.36,1),background .2s ease,color .2s ease,box-shadow .2s ease; }}
{P} [data-st="admin-dock"] .hm-dock-button {{ width:40px; height:40px; }}
{P} .hm-dock-button:hover {{ transform:translateY(-2px) scale(1.04); background:rgba(255,255,255,.78); color:var(--v-ink); box-shadow:0 8px 18px rgba(30,40,30,.1); }}
{P} .hm-dock-button[data-active="true"] {{ color:var(--v-ink); background:rgba(165,250,0,.55); }}
{P} .hm-dock-button:focus-visible {{ outline:2px solid #00461E; outline-offset:2px; }}
{P} [data-st="metric-grid"] {{ gap:clamp(8px,1.4vw,24px); }}
{P} [data-st="metric"] {{ min-height:unset; border:0; border-radius:18px; padding:12px 8px; background:transparent; box-shadow:none; backdrop-filter:none; transition:transform .25s cubic-bezier(.2,.8,.2,1); }}
{P} [data-st="metric"]::after {{ display:none; }}
{P} [data-st="metric"][data-accent="primary"] {{ background:transparent; }}
{P} [data-st="metric"]:hover {{ box-shadow:none; transform:translateY(-3px); }}
{P} [data-st="admin-toolbar"] {{ border:0; border-radius:0; padding:0; background:transparent; box-shadow:none; backdrop-filter:none; -webkit-backdrop-filter:none; }}
{P} [data-st="franchise-grid"] > [data-st="franchise-card"] {{ min-height:360px; border-radius:26px; background:rgba(255,255,255,.58); border-color:rgba(255,255,255,.85); box-shadow:0 12px 34px rgba(30,40,30,.075); -webkit-backdrop-filter:blur(20px) saturate(145%); backdrop-filter:blur(20px) saturate(145%); transition:transform .38s cubic-bezier(.22,1,.36,1), box-shadow .38s cubic-bezier(.22,1,.36,1), border-color .28s ease, background .28s ease; }}
{P} [data-st="franchise-grid"] > [data-st="franchise-card"]:hover {{ transform:translateY(-4px); border-color:rgba(0,125,0,.3); box-shadow:0 22px 48px rgba(30,40,30,.14); }}
{P} [data-st="franchise-avatar"] {{ background:linear-gradient(145deg,rgba(210,255,125,.78),rgba(255,255,255,.74)); box-shadow:inset 0 1px 0 rgba(255,255,255,.9); }}
{P} [data-st="franchise-grid"] > [data-st="franchise-card"]:nth-child(4n + 2) [data-st="franchise-avatar"] {{ background:linear-gradient(145deg,rgba(135,255,75,.28),rgba(255,255,255,.82)); }}
{P} [data-st="franchise-grid"] > [data-st="franchise-card"]:nth-child(4n + 3) [data-st="franchise-avatar"] {{ background:linear-gradient(145deg,rgba(33,125,145,.2),rgba(255,255,255,.82)); }}
{P} [data-st="franchise-grid"] > [data-st="franchise-card"]:nth-child(4n) [data-st="franchise-avatar"] {{ background:linear-gradient(145deg,rgba(35,80,150,.18),rgba(255,255,255,.82)); }}
{P} [data-st="franchise-stats"] {{ border:0; border-radius:18px; padding:12px; background:rgba(30,40,30,.065); }}
{P} [data-st="franchise-stats"] > div {{ border-radius:12px; background:transparent; padding:4px 7px; text-align:left; }}
{P} [data-st="franchise-stats"] > div + div {{ border-left:1px solid rgba(30,40,30,.12); }}
{P} [data-st="franchise-stats"] > div span:first-child {{ letter-spacing:.04em; font-weight:500; }}
{P} [data-st="workspace"] [role="tablist"] {{ padding:5px; border-radius:999px; border-color:var(--v-glass-line); background:rgba(255,255,255,.65); -webkit-backdrop-filter:blur(18px); backdrop-filter:blur(18px); }}
{P} [data-st="workspace"] [role="tab"] {{ transition:background .25s ease, color .25s ease, transform .2s ease; }}
{P} [data-st="workspace"] [role="tab"]:hover {{ transform:translateY(-1px); }}
@media (min-width: 1600px) {{ {P} [data-st="franchise-grid"] {{ grid-template-columns:repeat(5,minmax(0,1fr)); gap:18px; }} }}
@media (max-width: 1279px) {{ {P} [data-st="workspace"] {{ width:100%; margin:0 auto; padding:24px 22px 48px; }} }}
@media (max-width: 640px) {{ {P} [data-st="admin-toolbar"] {{ border-radius:26px; }} {P} [data-st="metric"] {{ padding:8px 5px; }} }}
@media (prefers-reduced-motion: reduce) {{ {P} *, {P} *::before, {P} *::after {{ animation-duration:.01ms !important; animation-iteration-count:1 !important; scroll-behavior:auto !important; transition-duration:.01ms !important; }} }}

/* ---------- Entrada: identidade clara e vidro com a paleta Stone ---------- */
{P} .hm-login {{ background:#ECF1EB; color:#1E281E; }}
{P} .hm-login [class~="text-white/25"], {P} .hm-login [class~="text-white/30"], {P} .hm-login [class~="text-white/45"], {P} .hm-login [class~="text-white/50"], {P} .hm-login [class~="text-white/55"], {P} .hm-login [class~="text-white/60"] {{ color:#505A50; }}
{P} .hm-login main section {{ background:rgba(255,255,255,.64); border-color:rgba(255,255,255,.82); box-shadow:0 20px 54px rgba(30,40,30,.12); -webkit-backdrop-filter:blur(22px) saturate(150%); backdrop-filter:blur(22px) saturate(150%); }}
{P} .hm-login main section input {{ color:#1E281E; background:rgba(255,255,255,.48); border-color:rgba(30,40,30,.16); }}
{P} .hm-login main section input::placeholder {{ color:#647064; }}
{P} .hm-login section > div[class*="bg-gradient-to-t"] {{ background:linear-gradient(to top,#ECF1EB 0%,rgba(236,241,235,.7) 48%,transparent 100%); }}
{P} .hm-login svg [fill="#fff"] {{ fill:#96A096; }}
{P} .hm-login svg [stroke="#fff"] {{ stroke:rgba(80,90,80,.2); }}

@media (prefers-reduced-transparency: reduce) {{
  {P} .bg-white, {P} [data-st="card"], {P} [data-st="header-inner"], {P} [data-st="perf-nav"] {{ background-color: #fff; -webkit-backdrop-filter:none; backdrop-filter:none; }}
}}

/* ===========================================================================
   REGRAS DE COR GERADAS ({len(regras)}): slate e emerald, texto/fundo/borda/anel/degradê
   =========================================================================== */
''' + '\n'.join(regras) + '\n'
(RAIZ/'src/design-system/theme-vidro.css').write_text(CSS, encoding='utf-8')
print(f'ok: {len(regras)} regras ->', 'src/design-system/theme-vidro.css')
