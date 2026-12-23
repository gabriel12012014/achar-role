import { normalize, type Origin } from "./model";
import { stations } from "./rail";

type Segment = [first: number, last: number, lat: number, lng: number];
export type Streets = Record<string, Segment[]>;

const aliases: Record<string, string> = {
  itaquera: "corinthians itaquera", liberdade: "japao liberdade", mooca: "juventus mooca",
  "barra funda": "palmeiras barra funda", "vila re": "patriarca vila re",
  tiete: "portuguesa tiete",
  "sao miguel": "sao miguel paulista", mackenzie: "higienopolis mackenzie",
  "jardim sao paulo": "jardim sao paulo ayrton senna", "lapa": "lapa linha 8",
  "santo andre": "prefeito celso daniel santo andre", "vila natal": "bruno covas mendes vila natal",
  "morumbi claro": "morumbi", "centro": "se", "congonhas": "aeroporto de congonhas",
};
const stationByName = new Map(stations.map(s => [normalize(s.name), s]));

export function stationFor(input: string): Origin | undefined {
  const name = normalize(input.replace(/,\s*s[ãa]o paulo.*$/i, "")).replace(/ sp$/, "")
    .replace(/^(?:(?:estacao|metro|cptm|trem|monotrilho|do|da|de) )+/, "");
  const target = Object.hasOwn(aliases, name) ? aliases[name] : name;
  const match = stationByName.get(target);
  if (match) return { ...match, name: "Estação " + match.name };
}

const abbreviations: Record<string, string> = {
  av: "avenida", r: "rua", al: "alameda", pca: "praca", pc: "praca", tv: "travessa",
  est: "estrada", lg: "largo", dr: "doutor", prof: "professor", s: "sao", sta: "santa",
  dep: "deputado", sto: "santo", brig: "brigadeiro", pres: "presidente", eng: "engenheiro",
  cel: "coronel", profa: "professora", ver: "vereador", pe: "padre", cons: "conselheiro",
};

const days = [
  "", "primeiro", "dois", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove",
  "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete",
  "dezoito", "dezenove", "vinte", "vinte e um", "vinte e dois", "vinte e tres",
  "vinte e quatro", "vinte e cinco", "vinte e seis", "vinte e sete", "vinte e oito",
  "vinte e nove", "trinta", "trinta e um",
];

function parseStreet(input: string) {
  const text = normalize(input.replace(/(\d)\.(?=\d{3}\b)/g, "$1"))
    .replace(/\b(\d{1,2})(?= de )/g, day => days[Number(day)] || day);
  const match = /^(.+?) (?:n |numero )?(\d{1,5})(?: |$)/.exec(text);
  if (!match || Number(match[2]) === 0) return;
  return { name: match[1], number: Number(match[2]) };
}

// O arquivo de ruas só é necessário quando há uma rua com número.
export function looksLikeStreet(input: string) {
  return !!parseStreet(input);
}

export function streetFor(input: string, streets: Streets): Origin | undefined {
  const parsed = parseStreet(input);
  if (!parsed) return;
  const { name, number } = parsed;
  const street = name.split(" ").map(part =>
    Object.hasOwn(abbreviations, part) ? abbreviations[part] : part).join(" ");
  const candidates = [street, "rua " + street, "avenida " + street];
  if (/^(avenida )?faria lima$/.test(street)) candidates.push("avenida brigadeiro faria lima");
  const matches = candidates.flatMap(key => Object.hasOwn(streets, key) ? streets[key] : [])
    .filter(([lo, hi]) => lo <= number && hi >= number);
  if (!matches.length) return;
  const [, , lat, lng] = matches[0];
  // Evita atribuir uma rua homônima de outra região à pessoa.
  if (matches.some(([, , y, x]) => Math.hypot(y - lat, x - lng) > 600)) return;
  return { name: input, lat: lat / 100000, lng: lng / 100000 };
}
