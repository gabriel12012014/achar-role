"use client";

import { useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { basePath, requestSearch, staticPages } from "../lib/client";
import { ArrowLeftRight, Check, ChevronDown, CircleAlert, CircleHelp, Info, LoaderCircle, MapPin, Search as Magnifier, TrainFront, X } from "lucide-react";
import { categories, type Category, type Preference, type Search, type Suggestion } from "../lib/model";
import { CategoryIcon } from "./art";
import OriginField from "./origin-field";
import Results from "./results";

const modes = {
  only: "Metrô, trem e monotrilho",
  prefer: "Priorizar metrô, trem e monotrilho",
  any: "Todo o transporte público",
};
const limits = [0, 30, 45, 60, 90];

type Props = {
  google: boolean;
  suggestions: Suggestion[];
  catalogDate: string;
  catalogSize: number;
};

export default function Planner({ google, suggestions, catalogDate, catalogSize }: Props) {
  const [addresses, setAddresses] = useState(["", ""]);
  const [category, setCategory] = useState<Category>("shopping_mall");
  const [mode, setMode] = useState<Preference>(google ? "prefer" : "only");
  const [limit, setLimit] = useState(0);
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<Search>();
  const [error, setError] = useState<{ error: string; field?: number }>();
  const [panel, setPanel] = useState<"info" | "settings">("info");
  const dialog = useRef<HTMLDialogElement>(null);

  function show(which: typeof panel) {
    setPanel(which);
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }

  function edit() {
    setResponse(undefined);
    setError(undefined);
    window.scrollTo(0, 0);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    const missing = addresses.findIndex(a => !a.trim());
    if (missing !== -1) {
      setError({ error: "Informe o endereço ou a estação da pessoa " + (missing + 1) + ".", field: missing });
      document.getElementById("origem-" + missing)?.focus();
      return;
    }
    setLoading(true);
    setError(undefined);
    try {
      const data = await requestSearch({ addresses, category, preference: mode, limit });
      if ("error" in data) { setError(data); return; }
      setResponse(data);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => (document.getElementById("route-map") ?? document.getElementById("result-title"))?.focus({ preventScroll: true }));
    } catch {
      setError({ error: "Não foi possível carregar os dados da busca. Confira a conexão e tente de novo." });
    } finally {
      setLoading(false);
    }
  }

  return <>
    <header><div className="shell nav">
      <button type="button" className="brand" onClick={edit} aria-label="Achar Rolê, início">
        <Image src={basePath + "/icon.svg"} alt="" width={38} height={40} unoptimized/>
        <span>Achar<span>Rolê</span></span>
      </button>
      <div className="nav-end">
        <span className="city"><MapPin size={18} strokeWidth={2.3}/> São Paulo, SP</span>
        <button className="help" onClick={() => show("info")}><CircleHelp size={18}/> Como funciona</button>
      </div>
    </div></header>
    <main className="shell">
      {response ? <Results initial={response} addresses={addresses} category={category} edit={edit} limit={limit} setLimit={setLimit}/>
        : <>
        <section className="hero">
          <div className="copy">
            <h1>O rolê ideal no<br/><span>meio do <span className="underline">caminho<svg viewBox="0 0 234 14" fill="none" aria-hidden><path d="M2 10Q92-6 230 7Q235 8 231 11Q110 5 4 14Q-2 14 2 10Z" fill="#ffb83b"/></svg></span>.</span></h1>
            <p>Encontre lugares em São Paulo com tempos de viagem parecidos para vocês dois.</p>
          </div>
          <Image className="scene" src={basePath + "/sao-paulo.png"} alt="" width={1816} height={866} sizes="(max-width: 620px) 84vw, (max-width: 1200px) 50vw, 592px" priority/>
        </section>
        <form onSubmit={submit} className="planner surface" aria-busy={loading}>
          <fieldset disabled={loading}>
            <legend>De onde vocês saem?</legend>
            <div className="origins">
              {([0, 1] as const).map(i => <OriginField key={i} index={i} google={google}
                value={addresses[i]} suggestions={suggestions} invalid={error?.field === i}
                change={text => { setError(undefined); setAddresses(current => current.map((old, j) => i === j ? text : old)); }}/>)}
              <button type="button" className="swap icon-btn" aria-label="Inverter pontos de partida" title="Inverter pontos de partida"
                onClick={() => { setAddresses(([a,b]) => [b,a]); setError(undefined); }}>
                <ArrowLeftRight size={19} strokeWidth={2.1}/>
              </button>
            </div>
          </fieldset>
          <fieldset disabled={loading} className="category-section">
            <legend>Qual é o rolê?</legend>
            <div className="categories">
              {(Object.keys(categories) as Category[]).map(key => <label className="tile" key={key}>
                <input type="radio" name="category" value={key} checked={category === key} onChange={() => setCategory(key)}/>
                <span className="tick"><Check size={11} strokeWidth={3.5}/></span>
                <CategoryIcon category={key}/>{categories[key]}
              </label>)}
            </div>
          </fieldset>
          {error && <p className="error" role="alert" id="erro"><CircleAlert size={18}/>{error.error}</p>}
          <div className="actions">
            <button type="button" className="transport" onClick={() => show("settings")} disabled={loading}
              aria-label={"Configurar viagem. " + modes[mode]} aria-haspopup="dialog">
              <span className="train"><TrainFront size={23} strokeWidth={2}/></span>
              <span><b>{modes[mode]} <ChevronDown size={16}/></b>
                <small>{limit ? "Até " + limit + " min por pessoa" : "Inclui caminhadas e baldeações"}</small>
              </span>
            </button>
            <button type="submit" className="primary" disabled={loading}>
              {loading ? <><LoaderCircle className="spinner" size={21}/> Calculando trajetos…</> : <><Magnifier size={21} strokeWidth={2.4}/> Encontrar rolês</>}
            </button>
          </div>
        </form>
        </>}
      <footer>
        <button onClick={() => show("info")}><Info size={15}/>{google ? "Trajetos para sair agora • Google Maps" : "Tempos estimados pela rede de trilhos de SP"}</button>
        {!google && <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© colaboradores do OpenStreetMap</a>}
      </footer>
    </main>
    <dialog className="modal" ref={dialog} aria-labelledby="modal-title" onClick={e => {
      if (e.target === dialog.current) dialog.current?.close();
    }}>
      <div className="modal-body">
        <button className="close icon-btn" aria-label="Fechar" onClick={() => dialog.current?.close()}><X size={21}/></button>
        <h2 id="modal-title">{panel === "info" ? "Como funciona" : "Sua viagem"}</h2>
        {panel === "info" ? <>
          <h3>1. Escolham as partidas</h3>
          <p>Digitem rua e número na capital ou escolham uma estação{!google && " ou um lugar da lista"}. Para experimentar, usem Vila Madalena e São Mateus.</p>
          <h3>2. Escolham o rolê</h3>
          <p>Comparamos as viagens até cada lugar da categoria. Damos prioridade a trajetos curtos para os dois, com pouca diferença de tempo e menos caminhada.</p>
          <h3>3. Confiram os trajetos</h3>
          {!google && <p>O mapa mostra os dois caminhos até a primeira sugestão. Toquem em uma pessoa na legenda para ver só o trajeto dela. Usem as setas para mudar o destino ou “Ver opções” para abrir a lista. As linhas tracejadas ligam o início e o fim de cada caminhada em linha reta.</p>}
          <p>{google ? "Os endereços e trajetos são consultados no Google Maps para saída agora. Comparamos até cinco locais e indicamos se o percurso inclui ônibus." :
            "Estimamos a partida pelo trecho da rua. Incluímos caminhadas, baldeações e esperas médias. O modo local cobre até 2,5 km em linha reta de cada ponto à estação e não considera ônibus nem horários em tempo real."} Caminhadas curtas podem ser mais rápidas que o embarque. Confira o caminho no Maps antes de sair.</p>
          {staticPages && <p className="credits">A busca roda neste navegador. Se você abrir um trajeto no Google Maps, ele receberá as coordenadas de partida e destino.</p>}
          {!google && <p className="credits">Catálogo de {catalogSize.toLocaleString("pt-BR")} lugares, atualizado em {catalogDate}. Os nomes abrem o mapa do local. A cobertura depende do cadastro dos <a href="https://www.openstreetmap.org/copyright/pt-BR" target="_blank" rel="noreferrer">colaboradores do OpenStreetMap</a>. <a href={basePath + "/locais-osm.json.gz"} download>Baixar base ODbL (JSON compactado)</a>.</p>}
          {!google && <p className="credits">O navegador solicita ao OpenStreetMap as imagens da região visível no mapa, sem enviar os endereços digitados.</p>}
          <p className="credits">Estações, traçados e ruas adaptados do <a href="https://geosampa.prefeitura.sp.gov.br/" target="_blank" rel="noreferrer">GeoSampa • Prefeitura de São Paulo</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>).</p>
        </> : <>
          <h3>Transporte público</h3>
          {google ? <select aria-label="Transporte público" value={mode} onChange={e => setMode(e.target.value as Preference)}>
            <option value="prefer">Priorizar trilhos</option>
            <option value="only">Só trilhos</option>
            <option value="any">Todos, incluindo ônibus</option>
          </select> : <p>Metrô, trem e monotrilho. O cálculo local inclui os trechos a pé e as trocas de linha.</p>}
          {google && <p>{mode === "only" ? "Só metrô, trem, monotrilho e caminhadas." : mode === "prefer" ? "Pode incluir ônibus se não houver opção sobre trilhos." : "Usaremos o trajeto mais rápido disponível."}</p>}
          <h3>Tempo máximo por pessoa</h3>
          <div className="limits">{limits.map(n => <button key={n} aria-pressed={n === limit} onClick={() => setLimit(n)}>{n ? n + " min" : "Sem limite"}</button>)}</div>
        </>}
        <button className="primary" onClick={() => dialog.current?.close()}>{panel === "info" ? "Entendi" : "Concluir"}</button>
      </div>
    </dialog>
  </>;
}
