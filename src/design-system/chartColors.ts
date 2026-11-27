// Cores dos gráficos. No tema Stone usa a paleta da marca; no clássico mantém as cores originais.
// (o index.html define data-theme antes do sistema carregar)
const stone =
  typeof document !== "undefined" &&
  document.documentElement.getAttribute("data-theme") === "stone";

const noite = stone && document.documentElement.getAttribute("data-mode") === "noite";

const vidro = stone && document.documentElement.getAttribute("data-mode") === "vidro";

export const chartColors = vidro
  ? {
      // Modo Vidro: paleta Stone aplicada sobre cartões translúcidos
      palette: ["#00D700", "#008267", "#217D91", "#235096", "#AF008C", "#A5FA00"],
      neutral: "#C8D2C8",
      meta: "#00461E",
    }
  : noite
  ? {
      // Modo Noite: cores mais vivas para destacar no fundo escuro
      palette: ["#00D700", "#4C9BFF", "#FFA03A", "#B58CFF", "#FF5C9A", "#2FD1B0"],
      neutral: "#2D3B31",
      meta: "#00D700",
    }
  : stone
  ? {
      palette: ["#00A800", "#235096", "#FF8232", "#9766FF", "#CD3773", "#008267"],
      neutral: "#C8D2C8",
      meta: "#007D00",
    }
  : {
      palette: ["#10b981", "#3b82f6", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6"],
      neutral: "#cbd5e1",
      meta: "#059669",
    };
