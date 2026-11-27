import React, { useState } from 'react';
import { SystemDataExport } from '../types';
import { Code2, Copy, Check, Download } from 'lucide-react';
import { ModalShell } from './ModalShell';

interface JsonViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: SystemDataExport;
}

export const JsonViewerModal: React.FC<JsonViewerModalProps> = ({ isOpen, onClose, data }) => {
  const [copied, setCopied] = useState(false);
  const [selectedKey, setSelectedKey] = useState<keyof SystemDataExport | 'FULL'>('FULL');

  if (!isOpen) return null;

  const displayData = selectedKey === 'FULL' ? data : data[selectedKey];
  const jsonString = JSON.stringify(displayData, null, 2);

  const handleCopy = () => {
    void navigator.clipboard.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stone_franchise_logistics_data_${selectedKey.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title="Estrutura de Dados do Sistema (JSON)" subtitle="Usuários, Máquinas, Movimentações, Frota & Checklists" icon={<Code2 className="w-5 h-5" />} size="xl" headerActions={<>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-emerald-700 border border-slate-200 px-3 py-1.5 rounded-xl text-xs font-bold transition-all"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado!' : 'Copiar JSON'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .json</span>
            </button>
          </>}>

        {/* Filter keys bar */}
        <div className="px-5 py-2.5 bg-slate-100/70 border-b border-slate-200 flex items-center gap-2 overflow-x-auto text-xs">
          {(['FULL', 'users', 'machines', 'movements', 'slaTickets', 'checklists', 'fleetLogs', 'vehicles'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setSelectedKey(k as any)}
              className={`px-3 py-1 rounded-lg font-bold transition-all whitespace-nowrap ${
                selectedKey === k
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              {k === 'FULL' ? '📦 Estrutura Completa' : k}
            </button>
          ))}
        </div>

        {/* Code Content */}
        <div className="min-h-[45dvh] flex-1 rounded-xl p-5 overflow-auto bg-slate-900 sm:min-h-[55dvh]">
          <pre className="text-xs font-mono text-emerald-400 leading-relaxed whitespace-pre-wrap select-all">
            {jsonString}
          </pre>
        </div>
    </ModalShell>
  );
};
