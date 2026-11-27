import React, { useEffect, useRef, useState } from "react";
import { AngelPerformanceSummary, FranchiseKPI, AIPerformanceInsight } from "../../../types/performance";
import { Sparkles, Send, Bot, User, Copy, Check, Lightbulb, Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

interface PerformanceAIAssistantProps {
  angelSummaries: AngelPerformanceSummary[];
  franchisesKPIs: FranchiseKPI[];
  insights: AIPerformanceInsight[];
}

interface ChatMessage {
  id: string;
  sender: "USER" | "AI";
  text: string;
  timestamp: string;
}

const hora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Mostra **negrito** e *negrito* (estilo WhatsApp) como negrito de verdade, sem HTML bruto. */
const renderTexto = (texto: string): React.ReactNode[] =>
  texto.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((parte, i) => {
    const m = /^\*{1,2}([^*]+)\*{1,2}$/.exec(parte);
    return m ? <strong key={i} className="font-extrabold">{m[1]}</strong> : <React.Fragment key={i}>{parte}</React.Fragment>;
  });

export const PerformanceAIAssistant: React.FC<PerformanceAIAssistantProps> = ({
  angelSummaries,
  franchisesKPIs,
}) => {
  const reduce = !!useReducedMotion();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "init-1",
      sender: "AI",
      text: "Olá! Sou o assistente de IA do **HERMES Performance**. Posso explicar as regras de remuneração, analisar a produção dos Angels, montar resumos para o WhatsApp e comparar os KPIs das franquias.\n\nComo posso ajudar?",
      timestamp: hora(),
    },
  ]);
  const [inputPrompt, setInputPrompt] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fimRef = useRef<HTMLDivElement>(null);

  // Mantém a conversa rolada até a última mensagem
  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: "end", behavior: reduce ? "auto" : "smooth" });
  }, [messages, isLoading, reduce]);

  const responder = (text: string) =>
    setMessages((prev) => [...prev, { id: `ai-${Date.now()}`, sender: "AI", text, timestamp: hora() }]);

  const handleSendMessage = async (promptToSend?: string) => {
    const text = promptToSend || inputPrompt;
    if (!text.trim() || isLoading) return;

    setMessages((prev) => [...prev, { id: `usr-${Date.now()}`, sender: "USER", text, timestamp: hora() }]);
    setInputPrompt("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/performance/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: text,
          systemInstruction: `Você é o especialista e gestor de IA do HERMES PERFORMANCE. 
Analise os dados reais fornecidos da operação e responda de forma profissional, direta e motivadora.
Quando solicitado para gerar mensagens de WhatsApp, formate com emojis e asteriscos.`,
          contextData: {
            totalFranquias: franchisesKPIs.length,
            totalAngels: angelSummaries.length,
            franquiasData: franchisesKPIs,
            angelsData: angelSummaries,
          },
        }),
      });

      let data: any = null;
      try {
        data = await res.json();
      } catch {
        data = null; // resposta que não é JSON: o endpoint não existe neste ambiente
      }

      if (data && typeof data.text === "string" && data.text) {
        responder(data.text);
      } else if (!data) {
        responder("O assistente de IA não está disponível neste ambiente.");
      } else {
        responder("Não foi possível obter uma resposta agora. Tente de novo em instantes.");
      }
    } catch {
      responder("Não consegui falar com o assistente. Verifique sua conexão e tente de novo.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      /* sem permissão de área de transferência: o texto continua selecionável */
    }
  };

  const quickPills = [
    "Gere o resumo do Final da Rota para o WhatsApp",
    "Quais Angels estão com a melhor média diária real?",
    "Explique a regra de rebate de 10% e a remuneração variável",
    ...(franchisesKPIs[0] ? [`Compare a performance da Franquia ${franchisesKPIs[0].franchiseName} com as outras`] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-2xl">
        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-700">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> HERMES Performance · Assistente de IA
        </p>
        <h2 className="text-2xl tracking-tight text-slate-900 sm:text-3xl">Inteligência operacional</h2>
        <p className="mt-1.5 text-sm text-slate-500">
          Pergunte sobre KPIs, regras de repasse e produção dos Angels, ou peça um comunicado pronto. As respostas usam os dados carregados no sistema.
        </p>
      </div>

      <div>
        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">
          <Lightbulb className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" /> Sugestões
        </p>
        <div className="flex flex-wrap gap-2">
          {quickPills.map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => handleSendMessage(pill)}
              disabled={isLoading}
              className="min-h-[40px] rounded-full border border-slate-200 bg-white px-4 py-2 text-left text-[13px] font-semibold text-slate-700 shadow-sm transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pill}
            </button>
          ))}
        </div>
      </div>

      <div className="flex h-[min(34rem,72dvh)] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div role="log" aria-live="polite" aria-label="Conversa com o assistente" className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {messages.map((m) => (
            <motion.div
              key={m.id}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className={`flex items-start gap-3 ${m.sender === "USER" ? "flex-row-reverse" : ""}`}
            >
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${
                  m.sender === "USER" ? "bg-slate-800 text-white" : "bg-emerald-600 text-white"
                }`}
              >
                {m.sender === "USER" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </span>

              <div
                className={`max-w-[86%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] ${
                  m.sender === "USER" ? "rounded-tr-md bg-emerald-800 text-white" : "rounded-tl-md border border-slate-200 bg-slate-50 text-slate-800"
                }`}
              >
                <div className="whitespace-pre-wrap break-words">{renderTexto(m.text)}</div>
                <div className={`mt-2 flex items-center justify-between gap-4 border-t pt-1.5 text-[11px] ${m.sender === "USER" ? "border-white/20 text-white/70" : "border-slate-200 text-slate-400"}`}>
                  <span className="tabular-nums">{m.timestamp}</span>
                  {m.sender === "AI" && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(m.id, m.text)}
                      className="flex min-h-[28px] items-center gap-1 font-bold text-emerald-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copiar resposta
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}

          {isLoading && (
            <div role="status" className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white">
                <Bot className="h-4 w-4" />
              </span>
              <p className="flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-sm font-medium text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600 motion-reduce:animate-none" aria-hidden="true" />
                Analisando os dados e preparando a resposta…
              </p>
            </div>
          )}
          <div ref={fimRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2 rounded-b-2xl border-t border-slate-200 bg-slate-50 p-3 sm:p-4"
        >
          <label htmlFor="hm-ia-input" className="sr-only">
            Sua pergunta
          </label>
          <input
            id="hm-ia-input"
            type="text"
            placeholder="Digite sua dúvida ou peça um comparativo…"
            value={inputPrompt}
            onChange={(e) => setInputPrompt(e.target.value)}
            disabled={isLoading}
            className="h-12 min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-5 text-base focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 disabled:opacity-60 sm:text-sm"
          />
          <button
            type="submit"
            disabled={isLoading || !inputPrompt.trim()}
            aria-label="Enviar"
            className="flex h-12 flex-shrink-0 items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 text-sm font-extrabold text-white shadow-sm transition-all hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 sm:px-6"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </form>
      </div>
    </div>
  );
};
