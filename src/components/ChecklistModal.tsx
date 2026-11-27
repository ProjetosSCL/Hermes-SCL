import React, { useState, useEffect } from 'react';
import { Machine, ChecklistRecord, UserAgent } from '../types';
import { FileCheck, Camera, Check, AlertTriangle, ShieldCheck, Loader2 } from 'lucide-react';
import { SignaturePad } from './SignaturePad';
import { ModalShell, campoCls, rotuloCls, btnPrimario, btnSecundario } from './ModalShell';

interface ChecklistModalProps {
  isOpen: boolean;
  onClose: () => void;
  machines: Machine[];
  currentUser: UserAgent;
  /** Devolve true quando o laudo foi gravado no sistema. */
  onSaveChecklist: (checklist: ChecklistRecord) => Promise<boolean> | boolean;
}

type Condicao = ChecklistRecord['machineCondition'];
type TipoDano = NonNullable<ChecklistRecord['damageDetails']>['type'];
type Gravidade = NonNullable<ChecklistRecord['damageDetails']>['severity'];

const CONDICOES: { id: Condicao; label: string }[] = [
  { id: 'NOVO', label: 'Nova' },
  { id: 'BOM_ESTADO', label: 'Bom estado' },
  { id: 'DANIFICADO', label: 'Danificada' },
  { id: 'IRREGULAR', label: 'Irregular' },
];

/** CPF (11 dígitos) ou CNPJ (14), com máscara enquanto digita. */
const mascaraDoc = (texto: string) => {
  const d = texto.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 11) {
    return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
  }
  return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
};

/** Reduz a foto (lado maior de 960 px, JPEG) para não pesar no banco nem na rede móvel. */
const reduzirFoto = (arquivo: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, 960 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        return reject(new Error('canvas'));
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('imagem'));
    };
    img.src = url;
  });

const Escolha: React.FC<{ label: string; marcado: boolean | null; onChange: (v: boolean) => void }> = ({ label, marcado, onChange }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-3">
    <p className="mb-2 text-sm font-semibold text-slate-900">{label}</p>
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2">
      {[{ v: true, t: 'Sim, OK' }, { v: false, t: 'Não' }].map((o) => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={marcado === o.v}
          onClick={() => onChange(o.v)}
          className={`min-h-[44px] rounded-full border text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
            marcado === o.v ? (o.v ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-red-600 bg-red-600 text-white') : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
          }`}
        >
          {o.t}
        </button>
      ))}
    </div>
  </div>
);

export const ChecklistModal: React.FC<ChecklistModalProps> = ({ isOpen, onClose, machines, currentUser, onSaveChecklist }) => {
  const [merchantName, setMerchantName] = useState('');
  const [documento, setDocumento] = useState('');
  const [serial, setSerial] = useState('');
  const [condicao, setCondicao] = useState<Condicao>('BOM_ESTADO');
  const [tipoDano, setTipoDano] = useState<TipoDano>('TELA_QUEBRADA');
  const [gravidade, setGravidade] = useState<Gravidade>('MEDIA');
  const [descricao, setDescricao] = useState('');
  const [foto, setFoto] = useState('');
  const [fotoErro, setFotoErro] = useState('');
  const [transacaoOk, setTransacaoOk] = useState<boolean | null>(null);
  const [bobinaOk, setBobinaOk] = useState<boolean | null>(null);
  const [sinal, setSinal] = useState<number | null>(null);
  const [assinatura, setAssinatura] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [sucesso, setSucesso] = useState(false);

  // Cada abertura começa em branco: nada de cliente, CNPJ ou testes pré-preenchidos
  useEffect(() => {
    if (!isOpen) return;
    setMerchantName('');
    setDocumento('');
    setSerial('');
    setCondicao('BOM_ESTADO');
    setTipoDano('TELA_QUEBRADA');
    setGravidade('MEDIA');
    setDescricao('');
    setFoto('');
    setFotoErro('');
    setTransacaoOk(null);
    setBobinaOk(null);
    setSinal(null);
    setAssinatura('');
    setErro('');
    setEnviando(false);
    setSucesso(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const comDano = condicao === 'DANIFICADO' || condicao === 'IRREGULAR';
  const minhas = machines.filter((m) => m.currentCustodyId === currentUser.id);
  const outras = machines.filter((m) => m.currentCustodyId !== currentUser.id);
  const opcao = (m: Machine) => (
    <option key={m.id} value={m.serialNumber}>
      {m.model} · NS {m.serialNumber}
    </option>
  );

  const aoEscolherFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setFotoErro('');
    try {
      setFoto(await reduzirFoto(arquivo));
    } catch {
      setFotoErro('Não foi possível ler essa foto. Tente tirar outra.');
    }
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    const digitos = documento.replace(/\D/g, '');
    if (merchantName.trim().length < 2) return setErro('Informe o nome do estabelecimento.');
    if (digitos.length !== 11 && digitos.length !== 14) return setErro('Informe o CNPJ (14 dígitos) ou CPF (11 dígitos) completo.');
    if (!serial) return setErro('Escolha a máquina vistoriada.');
    if (comDano && descricao.trim().length < 5) return setErro('Descreva o problema encontrado.');
    if (!comDano) {
      if (transacaoOk === null || bobinaOk === null) return setErro('Responda os testes de instalação.');
      if (sinal === null) return setErro('Informe o nível de sinal de rede.');
    }

    const maquina = machines.find((m) => m.serialNumber === serial);
    const testesPassaram = !comDano && transacaoOk === true && bobinaOk === true;

    const registro: ChecklistRecord = {
      id: `CHK-${Date.now().toString(36).toUpperCase()}`,
      merchantName: merchantName.trim(),
      cnpj: documento,
      machineSerial: serial,
      machineModel: maquina?.model ?? '',
      agentId: currentUser.id,
      agentName: currentUser.name,
      timestamp: new Date().toISOString(),
      machineCondition: condicao,
      damageDetails: comDano ? { type: tipoDano, severity: gravidade, description: descricao.trim(), photoUrl: foto || undefined } : undefined,
      installationTests: !comDano ? { testTransactionPassed: transacaoOk === true, coilCheckPassed: bobinaOk === true, signalStrengthPercent: sinal ?? 0 } : undefined,
      signatureUrl: assinatura,
      // Só é aprovado quando está sem dano E os testes passaram
      status: testesPassaram ? 'APROVADO' : 'COM_RESSALVAS',
    };

    setEnviando(true);
    try {
      const ok = await onSaveChecklist(registro);
      if (!ok) throw new Error('falhou');
      setSucesso(true);
      setTimeout(onClose, 1800);
    } catch {
      setErro('Não foi possível salvar o laudo. Confira a conexão e tente de novo.');
    } finally {
      setEnviando(false);
    }
  };

  const bloco = 'space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4';
  const tituloBloco = 'text-sm font-extrabold text-emerald-700';

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title="Checklist operacional" subtitle="Instalação e vistoria de campo" icon={<FileCheck className="h-5 w-5" />} size="lg">
      {sucesso ? (
        <div role="status" className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Check className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="text-base font-bold text-slate-900">Laudo registrado!</p>
          <p className="text-xs text-slate-500">O checklist ficou associado à máquina e disponível no sistema.</p>
        </div>
      ) : (
        <form onSubmit={salvar} noValidate className="space-y-5">
          <section className={bloco} aria-labelledby="hm-ck-1">
            <h4 id="hm-ck-1" className={tituloBloco}>1. Estabelecimento e máquina</h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="hm-ck-nome" className={rotuloCls}>Nome do estabelecimento</label>
                <input id="hm-ck-nome" type="text" value={merchantName} onChange={(e) => setMerchantName(e.target.value)} autoComplete="off" className={campoCls} />
              </div>
              <div>
                <label htmlFor="hm-ck-doc" className={rotuloCls}>CNPJ ou CPF</label>
                <input id="hm-ck-doc" type="text" inputMode="numeric" value={documento} onChange={(e) => setDocumento(mascaraDoc(e.target.value))} placeholder="Só os números" autoComplete="off" className={`${campoCls} font-mono`} />
              </div>
            </div>
            <div>
              <label htmlFor="hm-ck-maq" className={rotuloCls}>Máquina (POS)</label>
              <select id="hm-ck-maq" value={serial} onChange={(e) => setSerial(e.target.value)} className={campoCls}>
                <option value="">Selecione a máquina…</option>
                {minhas.length > 0 && <optgroup label="Com você">{minhas.map(opcao)}</optgroup>}
                {outras.length > 0 && <optgroup label="Outras máquinas">{outras.map(opcao)}</optgroup>}
              </select>
            </div>
          </section>

          <section className={bloco} aria-labelledby="hm-ck-2">
            <h4 id="hm-ck-2" className={tituloBloco}>2. Condição física da máquina</h4>
            <div role="radiogroup" aria-labelledby="hm-ck-2" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CONDICOES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={condicao === c.id}
                  onClick={() => setCondicao(c.id)}
                  className={`min-h-[48px] rounded-full border px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    condicao === c.id ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </section>

          {comDano ? (
            <section className="space-y-4 rounded-2xl border border-red-200 bg-red-50 p-4" aria-labelledby="hm-ck-dano">
              <h4 id="hm-ck-dano" className="flex items-center gap-2 text-sm font-extrabold text-red-700">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Detalhes do dano ou irregularidade
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="hm-ck-tipo" className={rotuloCls}>Tipo de dano</label>
                  <select id="hm-ck-tipo" value={tipoDano} onChange={(e) => setTipoDano(e.target.value as TipoDano)} className={campoCls}>
                    <option value="TELA_QUEBRADA">Tela quebrada ou trincada</option>
                    <option value="BOBINA_PRESA">Bobina de impressão presa</option>
                    <option value="DEFEITO_CABO">Cabo ou conector com defeito</option>
                    <option value="TAMPER_VIOLADO">Lacre de segurança (tamper) violado</option>
                    <option value="OUTROS">Outros defeitos físicos</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="hm-ck-grav" className={rotuloCls}>Gravidade</label>
                  <select id="hm-ck-grav" value={gravidade} onChange={(e) => setGravidade(e.target.value as Gravidade)} className={campoCls}>
                    <option value="ALTA">Alta (não funciona)</option>
                    <option value="MEDIA">Média (funciona em parte)</option>
                    <option value="BAIXA">Baixa (estético)</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="hm-ck-desc" className={rotuloCls}>O que foi encontrado</label>
                <textarea id="hm-ck-desc" rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Descreva a falha ou avaria…" className={`${campoCls} resize-y`} />
              </div>

              <div>
                <p className={rotuloCls}>Foto da evidência</p>
                {foto ? (
                  <div className="space-y-2">
                    <img src={foto} alt="Foto da avaria registrada" className="h-44 w-full rounded-xl border border-red-200 object-cover" />
                    <div className="flex gap-2">
                      <label htmlFor="hm-ck-foto" className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50">
                        <Camera className="h-4 w-4" aria-hidden="true" /> Trocar foto
                      </label>
                      <button type="button" onClick={() => setFoto('')} className="min-h-[44px] flex-1 rounded-full border border-red-300 bg-white text-sm font-bold text-red-600 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500">
                        Remover
                      </button>
                    </div>
                  </div>
                ) : (
                  <label htmlFor="hm-ck-foto" className="flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-red-300 bg-white text-sm font-bold text-red-600 transition-colors hover:bg-red-50/50 focus-within:ring-2 focus-within:ring-red-500">
                    <Camera className="h-4 w-4" aria-hidden="true" /> Tirar ou escolher foto
                  </label>
                )}
                <input id="hm-ck-foto" type="file" accept="image/*" capture="environment" onChange={aoEscolherFoto} className="sr-only" />
                {fotoErro && <p role="alert" className="mt-1.5 text-xs text-red-700">{fotoErro}</p>}
                <p className="mt-1.5 text-xs text-slate-500">Opcional, mas ajuda muito na análise da manutenção.</p>
              </div>
            </section>
          ) : (
            <section className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-4" aria-labelledby="hm-ck-testes">
              <h4 id="hm-ck-testes" className="flex items-center gap-2 text-sm font-extrabold text-emerald-700">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Testes de instalação e conectividade
              </h4>
              <Escolha label="Transação de teste de R$ 1,00 aprovada?" marcado={transacaoOk} onChange={setTransacaoOk} />
              <Escolha label="Impressão do comprovante (bobina) OK?" marcado={bobinaOk} onChange={setBobinaOk} />
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2 flex items-center justify-between text-sm font-semibold text-slate-900">
                  <label htmlFor="hm-ck-sinal">Nível do sinal de rede (4G)</label>
                  <span className={`font-mono font-bold tabular-nums ${sinal === null ? 'text-slate-400' : 'text-emerald-700'}`}>{sinal === null ? 'Não informado' : `${sinal}%`}</span>
                </div>
                <input id="hm-ck-sinal" type="range" min={0} max={100} step={5} value={sinal ?? 50} onChange={(e) => setSinal(Number(e.target.value))} onPointerDown={() => sinal === null && setSinal(50)} className="h-8 w-full accent-emerald-600" />
                <p className="mt-1 text-xs text-slate-500">Arraste para informar o sinal medido no local.</p>
              </div>
            </section>
          )}

          <SignaturePad onSave={(url) => setAssinatura(url)} label="3. Assinatura do responsável no local" />

          {erro && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" /> {erro}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" onClick={onClose} className={btnSecundario}>Cancelar</button>
            <button type="submit" disabled={enviando} className={btnPrimario}>
              {enviando && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {enviando ? 'Salvando…' : 'Finalizar laudo'}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
};
