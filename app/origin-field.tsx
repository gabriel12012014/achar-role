import { useEffect, useRef, useState } from "react";
import { MapPin, TrainFront, X } from "lucide-react";
import { normalize, type Suggestion } from "../lib/model";
import { requestSuggestions } from "../lib/client";
import { Pin } from "./art";

const popular = ["Pinheiros", "Corinthians-Itaquera", "Vila Madalena", "São Mateus", "Sé"];
const defaults: Suggestion[] = popular.map(name => ({ label: "Estação " + name, kind: "station" }));

type Props = {
  index: 0 | 1;
  value: string;
  google: boolean;
  suggestions: Suggestion[];
  change: (value: string) => void;
  invalid: boolean;
};

function usePlaces(query: string) {
  const [last, setLast] = useState<{ query: string; items: Suggestion[] }>();
  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const items = await requestSuggestions(query, controller.signal);
        if (!controller.signal.aborted && Array.isArray(items)) setLast({ query, items });
      } catch {
        // As estações e a digitação livre continuam disponíveis sem a rede.
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  return last?.query === query ? last.items : [];
}

export default function OriginField({ index, value, google, suggestions, change, invalid }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = "origem-" + index;
  const text = normalize(value);
  const query = text.replace(/^(?:estacao|metro|trem|cptm|monotrilho) /, "");
  const places = usePlaces(open && !google ? text : "");
  const stations = query ? suggestions
    .map(s => ({ ...s, pos: normalize(s.label).replace(/^estacao /, "").indexOf(query) }))
    .filter(s => s.pos >= 0 && normalize(s.label) !== text)
    .sort((a, b) => a.pos - b.pos).slice(0, 5) : defaults;
  // Quando os lugares chegarem, preserve a estação selecionada pelas setas.
  const cap = Math.max(5 - Math.min(places.length, 2), stations.findIndex(s => s.label === active) + 1);
  const options = [...stations.slice(0, cap), ...places].slice(0, 5);
  const cursor = options.findIndex(item => item.label === active);
  const visible = open && options.length > 0;

  function pick(label: string) {
    change(label);
    setActive("");
    setOpen(false);
  }

  return <div className={"origin" + (invalid ? " invalid" : "")}>
    <label className="origin-box">
      <Pin second={!!index} />
      <span className="input-body">
        <span>Pessoa {index + 1}</span>
        <input id={id} ref={input} role="combobox" aria-autocomplete="list"
          aria-expanded={visible} aria-controls={visible ? id + "-options" : undefined}
          aria-activedescendant={visible && cursor >= 0 ? id + "-" + cursor : undefined}
          aria-invalid={invalid} aria-describedby={invalid ? "erro" : undefined}
          autoComplete="off" spellCheck={false} maxLength={180}
          placeholder="Digite um endereço ou estação" value={value}
          onChange={event => { change(event.target.value); setActive(""); setOpen(true); }}
          onClick={() => setOpen(true)}
          onFocus={() => { setOpen(true); setActive(""); }} onBlur={() => setOpen(false)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") { setOpen(false); setActive(""); }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              setOpen(true);
              if (!options.length) return;
              event.preventDefault();
              const down = event.key === "ArrowDown";
              const next = cursor < 0 ? (down ? 0 : options.length - 1) :
                (cursor + (down ? 1 : -1) + options.length) % options.length;
              setActive(options[next].label);
            }
            if (event.key === "Enter" && visible && options[cursor]) {
              event.preventDefault();
              pick(options[cursor].label);
            }
          }} />
      </span>
    </label>
    {value && <button className="clear icon-btn" type="button" aria-label={"Limpar partida da pessoa " + (index + 1)}
      onClick={() => { change(""); input.current?.focus(); setOpen(true); }}><X size={17}/></button>}
    {visible && <ul className="suggestions" id={id + "-options"} role="listbox"
      aria-label="Sugestões de partida" onPointerDown={e => e.preventDefault()}>
      {options.map((item, i) => <li id={id + "-" + i} key={item.label} role="option" aria-selected={i === cursor}
        onClick={() => pick(item.label)} onMouseMove={() => setActive(item.label)}>
        {item.kind === "place" ? <MapPin size={17}/> : <TrainFront size={17}/>}
        <span style={{ overflowWrap: "anywhere" }}>{item.label}</span>
      </li>)}
    </ul>}
  </div>;
}
