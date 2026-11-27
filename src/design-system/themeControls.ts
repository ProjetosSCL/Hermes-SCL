export type Tema = 'vidro' | 'noite';

export const temaAtual = (): Tema =>
  document.documentElement.getAttribute('data-mode') === 'noite' ? 'noite' : 'vidro';

export const definirTema = (tema: Tema) => {
  const root = document.documentElement;
  root.setAttribute('data-theme', 'stone');
  root.setAttribute('data-mode', tema);
  try {
    localStorage.setItem('hermes-tema', tema);
    localStorage.setItem('hermes-tema-inicializado', 'true');
    localStorage.setItem('hermes-tema-versao', 'noite-1');
  } catch {
    // A troca continua valendo na página atual quando o armazenamento está bloqueado.
  }
};
