import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { DeliveryLogo } from './DeliveryLogo';
import { signIn } from '../services/api';

interface LoginScreenProps {
  onLoginSuccess: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;
const DISPLAY = '"ABC Gravity", "Roobert", system-ui, sans-serif';
const SANS = '"Roobert", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/* Rotas da malha logística (viewBox 900 x 900). As três primeiras são as
   rotas ativas (verde); as demais são só a malha de fundo. */
const ROUTES_ACTIVE = [
  'M300 200 C 380 200, 450 330, 560 330', // Estoque -> Em trânsito
  'M560 330 C 650 330, 700 200, 780 200', // Em trânsito -> Produção
  'M560 330 C 600 430, 640 520, 700 520', // Em trânsito -> Manutenção
];
const ROUTES_MESH = [
  'M300 200 C 340 160, 390 140, 430 130',
  'M430 130 C 500 110, 570 110, 640 120',
  'M640 120 C 700 125, 740 160, 780 200',
  'M300 200 C 290 260, 290 320, 300 380',
  'M300 380 C 350 420, 400 440, 440 460',
  'M440 460 C 490 440, 530 380, 560 330',
  'M560 330 C 660 340, 770 360, 840 400',
  'M840 400 C 810 450, 760 490, 700 520',
];

const HUBS = [
  { x: 300, y: 200, label: '01  Estoque', dx: -14, dy: -26, anchor: 'start' as const },
  { x: 560, y: 330, label: '02  Em trânsito', dx: 0, dy: -30, anchor: 'middle' as const },
  { x: 780, y: 200, label: '03  Produção', dx: 0, dy: -26, anchor: 'middle' as const },
  { x: 700, y: 520, label: '04  Manutenção', dx: 26, dy: 4, anchor: 'start' as const },
];
const SMALL_NODES = [
  [430, 130], [640, 120], [300, 380], [440, 460], [840, 400],
];

const RouteMap: React.FC<{ reduce: boolean }> = ({ reduce }) => (
  <svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 900 900"
    preserveAspectRatio="xMaxYMin slice"
    className="hm-login-route-map absolute right-0 top-8 h-48 w-[115%] lg:left-auto lg:right-[2.375rem] lg:top-[0.25rem] lg:h-[min(47.5rem,47.5vw)] lg:w-[min(47.5rem,47.5vw)] max-lg:[mask-image:linear-gradient(to_bottom,#000_60%,transparent)]"
  >
    <defs>
      <pattern id="hm-dots" width="30" height="30" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r="1" fill="#fff" fillOpacity=".16" />
      </pattern>
      <radialGradient id="hm-fade" cx="62%" cy="38%" r="55%">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <mask id="hm-mask">
        <rect width="900" height="900" fill="url(#hm-fade)" />
      </mask>
    </defs>

    <rect width="900" height="900" fill="url(#hm-dots)" mask="url(#hm-mask)" />

    <g fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth="1.2" strokeLinecap="round">
      {ROUTES_MESH.map((d) => (
        <path key={d} d={d} />
      ))}
    </g>

    <g fill="none" stroke="#00D700" strokeWidth="2" strokeLinecap="round">
      {ROUTES_ACTIVE.map((d, i) => (
        <motion.path
          key={d}
          d={d}
          strokeOpacity={0.85}
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.6, delay: 0.5 + i * 0.25, ease: EASE }}
        />
      ))}
    </g>

    {SMALL_NODES.map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r="3" fill="#fff" fillOpacity=".35" />
    ))}

    {HUBS.map((h, i) => (
      <motion.g
        key={h.label}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.6 + i * 0.25, ease: EASE }}
      >
        <circle cx={h.x} cy={h.y} r="15" fill="none" stroke="#00D700" strokeOpacity=".35" />
        <circle cx={h.x} cy={h.y} r="5.5" fill="#00D700" />
        <text
          x={h.x + h.dx}
          y={h.y + h.dy}
          textAnchor={h.anchor}
          className="max-sm:hidden"
          fill="#fff"
          fillOpacity=".6"
          fontSize="11"
          letterSpacing="2.4"
          style={{ fontFamily: SANS, textTransform: 'uppercase' }}
        >
          {h.label}
        </text>
      </motion.g>
    ))}

    {/* Pacotes em movimento: só quando o usuário não pediu menos animação */}
    {!reduce &&
      ROUTES_ACTIVE.map((d, i) => (
        <circle key={`pkt-${i}`} r="4" fill="#fff">
          <animateMotion
            dur={`${8 + i * 3}s`}
            begin={`${2.2 + i * 1.4}s`}
            repeatCount="indefinite"
            path={d}
            keyPoints="0;1"
            keyTimes="0;1"
            calcMode="linear"
          />
        </circle>
      ))}
  </svg>
);

/**
 * Tela de login real: autentica contra o Supabase Auth (e-mail + senha).
 * Não existe mais "entrar como qualquer agente" ou senha ignorada — quem
 * não tiver uma conta cadastrada pelo Admin no Supabase não entra.
 */
export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const reduce = !!useReducedMotion();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email.trim() || !password) {
      setErrorMessage('Informe e-mail e senha.');
      return;
    }

    setIsLoading(true);
    try {
      await signIn(email.trim(), password);
      onLoginSuccess();
    } catch (err: any) {
      setErrorMessage('E-mail ou senha inválidos.');
    } finally {
      setIsLoading(false);
    }
  };

  const rise = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 24, filter: 'blur(8px)' },
    animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
    transition: { duration: 0.9, delay, ease: EASE },
  });

  const inputClass =
    'h-12 w-full rounded-[14px] border border-white/10 bg-white/[0.05] px-4 text-base text-white ' +
    'placeholder:text-white/30 transition-[border-color,box-shadow,background-color] duration-200 ' +
    'hover:border-white/20 focus:border-[#00D700] focus:bg-white/[0.07] focus:outline-none ' +
    'focus:shadow-[0_0_0_3px_rgba(0,215,0,0.18)]';

  const labelClass = 'mb-2 block text-[11px] font-medium uppercase tracking-[0.16em] text-white/60';

  return (
    <div
      className="hm-login relative min-h-screen overflow-x-clip bg-[#070C07] text-white lg:grid lg:grid-cols-[1.25fr_1fr]"
      style={{ minHeight: '100dvh', fontFamily: SANS }}
    >
      <style>{`
        .hm-login ::selection{background:rgba(0,215,0,.3);color:#fff}
        .hm-login input:-webkit-autofill,
        .hm-login input:-webkit-autofill:focus{
          -webkit-text-fill-color:#fff;
          caret-color:#fff;
          box-shadow:0 0 0 1000px #101810 inset;
          transition:background-color 9999s ease-out;
        }
        @media (min-width: 1024px) and (max-height: 950px) and (max-width: 2050px){
          .hm-login .hm-login-brand-panel{padding-bottom:2rem}
          .hm-login .hm-login-route-map{top:-1.5rem;width:min(46rem,48vw);height:min(46rem,48vw)}
          .hm-login .hm-login-headline{font-size:clamp(3rem,5vw,5.4rem);line-height:.95}
          .hm-login .hm-login-copy{margin-top:1.25rem;font-size:1rem;line-height:1.5rem}
          .hm-login .hm-login-tags{margin-top:1.25rem}
          .hm-login .hm-login-card{max-width:29rem;padding:2rem}
          .hm-login .hm-login-input{height:3.25rem}
          .hm-login .hm-login-submit{height:3.5rem}
        }
      `}</style>

      {/* ============ Painel de marca ============ */}
      <section className="hm-login-brand-panel relative flex min-h-[26rem] flex-col justify-between overflow-hidden px-5 pb-10 pt-6 sm:px-10 sm:pt-8 lg:min-h-0 lg:px-[3.75rem] lg:pb-[3.125rem] lg:pt-[3.1875rem]">
        <RouteMap reduce={reduce} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#070C07] via-[#070C07]/70 to-transparent"
        />

        <motion.header {...rise(0)} className="relative z-10 flex items-center gap-3 sm:gap-4 lg:gap-[14px]">
          <DeliveryLogo size="md" className="sm:h-[50px] sm:w-[50px] sm:rounded-[16px] lg:h-[46px] lg:w-[46px]" />
          <div className="leading-tight">
            <p className="text-[15px] font-semibold tracking-[-0.01em] sm:text-xl lg:text-lg">HERMES SCL</p>
            <p className="text-[11px] uppercase tracking-[0.16em] text-white/50 sm:text-[13px] lg:text-xs">Logística e Performance Operacional</p>
          </div>
        </motion.header>

        <div className="relative z-10 mt-40 sm:mt-48 lg:mt-0">
          <h1
            className="hm-login-headline text-[clamp(2.5rem,5.4vw,5.625rem)] leading-[0.94] tracking-[-0.025em]"
            style={{ fontFamily: DISPLAY, fontWeight: 400 }}
          >
            <span className="block overflow-hidden pb-[0.08em]">
              <motion.span
                className="block"
                initial={reduce ? false : { y: '110%' }}
                animate={{ y: 0 }}
                transition={{ duration: 1, delay: 0.15, ease: EASE }}
              >
                Cada máquina,
              </motion.span>
            </span>
            <span className="block overflow-hidden pb-[0.08em] text-white/45">
              <motion.span
                className="block"
                initial={reduce ? false : { y: '110%' }}
                animate={{ y: 0 }}
                transition={{ duration: 1, delay: 0.3, ease: EASE }}
              >
                no lugar certo.
              </motion.span>
            </span>
          </h1>

          <motion.p {...rise(0.6)} className="hm-login-copy mt-6 max-w-[36rem] text-[15px] leading-relaxed text-white/60 sm:text-base lg:mt-6 lg:text-lg lg:leading-8">
            Rastreio de POS, frota e metas dos Angels em um só painel, do estoque ao atendimento em campo.
          </motion.p>

          <motion.ul
            {...rise(0.8)}
            className="hm-login-tags mt-8 hidden flex-wrap items-center gap-x-4 gap-y-2 text-[11px] uppercase tracking-[0.18em] text-white/45 sm:mt-8 lg:mt-12 sm:flex"
          >
            {['Máquinas', 'Frota', 'Performance'].map((item, i) => (
              <li key={item} className="flex items-center gap-4">
                {i > 0 && <span aria-hidden="true" className="h-1 w-1 rounded-full bg-white/25" />}
                {item}
              </li>
            ))}
          </motion.ul>
        </div>
      </section>

      {/* ============ Painel do formulário ============ */}
      <main className="relative flex items-center justify-center px-5 pb-10 pt-2 sm:px-10 lg:px-12 lg:pt-[4.5rem] lg:pb-[3.625rem]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 hidden w-px bg-white/[0.07] lg:block"
        />

        <motion.section
          {...rise(0.45)}
          aria-labelledby="hm-login-title"
          className="hm-login-card w-full max-w-[26.5rem] rounded-[2rem] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl sm:max-w-[30rem] sm:rounded-[2.25rem] sm:px-9 sm:pt-9 sm:pb-8 xl:max-w-[30rem]"
        >
          <p className="mb-5 flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-white/50 lg:text-xs">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#00D700]" />
            Acesso restrito
          </p>
          <h2
            id="hm-login-title"
            className="text-[2.5rem] leading-none tracking-[-0.03em] lg:text-[2.5rem]"
            style={{ fontFamily: DISPLAY, fontWeight: 400 }}
          >
            Entrar
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/55 lg:text-base">
            Use o e-mail e a senha cadastrados pelo administrador.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-4 lg:mt-8">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-center gap-2.5 rounded-[14px] border border-red-400/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-200"
              >
                <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                {errorMessage}
              </div>
            )}

            <div>
              <label htmlFor="hm-email" className={`${labelClass} lg:mb-1.5 lg:text-[13px]`}>
                E-mail
              </label>
              <input
                id="hm-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu.email@empresa.com.br"
                autoComplete="username"
                inputMode="email"
                className={`hm-login-input ${inputClass} lg:h-[54px]`}
              />
            </div>

            <div>
              <label htmlFor="hm-password" className={`${labelClass} lg:mb-1.5 lg:text-[13px]`}>
                Senha
              </label>
              <div className="relative">
                <input
                  id="hm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Sua senha"
                  autoComplete="current-password"
                  className={`hm-login-input ${inputClass} pr-12 lg:h-[54px]`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-white/45 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D700]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="hm-login-submit group flex h-14 w-full items-center justify-between rounded-full bg-[#00D700] py-2 pl-7 pr-2 text-[15px] font-medium text-[#00240F] transition-[transform,box-shadow,opacity] duration-200 hover:shadow-[0_0_32px_rgba(0,215,0,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#070C07] active:scale-[0.98] disabled:opacity-70 lg:h-[58px] lg:text-base"
            >
              <span>{isLoading ? 'Entrando…' : 'Entrar no sistema'}</span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00240F] text-[#00D700] lg:h-11 lg:w-11">
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true" />
                )}
              </span>
            </button>
          </form>

          <p className="mx-auto mt-6 max-w-[28rem] text-center text-xs leading-relaxed text-white/55 lg:text-sm">
            Ainda não tem acesso? Peça o cadastro ao administrador da sua franquia.
          </p>
        </motion.section>
      </main>

      <p className="relative z-10 px-5 pb-6 text-center text-[11px] text-white/50 lg:absolute lg:bottom-5 lg:left-auto lg:right-14 lg:p-0 lg:text-right lg:text-xs">
        Logística – Sertão, Cerrado e Litoral <span className="mx-2">·</span> 2026
      </p>

      {/* Grão: unifica as superfícies e evita banding */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 opacity-[0.06] mix-blend-overlay"
        style={{ backgroundImage: GRAIN }}
      />
    </div>
  );
};
