"use client";
import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Clock3,
  ArrowRight,
  ArrowLeftRight,
  ChartNoAxesCombined,
} from "lucide-react";
import { brl, numberPt, sortEntries, dayLabel } from "../../lib/gestao/model";
import type { Entry } from "../../lib/gestao/model";
import { Modal } from "./Forms";

export function Totals({ entries }: { entries: Entry[] }) {
  const paid = entries.filter((i) => i.status === "Concluído");
  const sum = (e: Entry[]) => e.reduce((s, v) => s + v.cents, 0);
  const credits = paid.filter((e) => e.type === "Entrada"),
    debits = paid.filter((e) => e.type === "Saída"),
    pending = entries.filter(
      (e) => e.type === "Saída" && e.status === "Pendente",
    );
  const missing = pending.filter((e) => e.cents === 0).length;
  const cards = [
    {
      title: "Entradas",
      value: sum(credits),
      note:
        credits.length +
        (credits.length === 1 ? " recebimento" : " recebimentos"),
      icon: ArrowDownLeft,
      theme: "green",
    },
    {
      title: "Saídas",
      value: sum(debits),
      note:
        debits.length + (debits.length === 1 ? " pagamento" : " pagamentos"),
      icon: ArrowUpRight,
      theme: "purple",
    },
    {
      title: "Saldo do período",
      value: sum(credits) - sum(debits),
      note: "Entradas menos saídas",
      icon: Wallet,
      theme: "dark",
    },
    {
      title: "A pagar",
      value: sum(pending),
      note:
        pending.length +
        (pending.length === 1 ? " pendente" : " pendentes") +
        (missing ? " · " + missing + " sem valor" : ""),
      icon: Clock3,
      theme: "amber",
    },
  ];
  return (
    <div className="kpis">
      {cards.map((c) => (
        <article className={"metric " + c.theme} key={c.title}>
          <div className="metric-head">
            <span>{c.title}</span>
            <i>
              <c.icon size={17} />
            </i>
          </div>
          <strong>{brl(c.value)}</strong>
          <small>{c.note}</small>
        </article>
      ))}
    </div>
  );
}
export function Flow({ entries, prior }: { entries: Entry[]; prior: number }) {
  const [mode, setMode] = useState<"comparacao" | "saldo" | "movimento">("comparacao"),
    [active, setActive] = useState<number | null>(null);
  const completed = sortEntries(
    entries.filter((e) => e.status === "Concluído"),
  );
  if (!completed.length)
    return (
      <section className="box flow">
        <h3>Evolução do caixa</h3>
        <div className="empty">
          <ChartNoAxesCombined />
          Os lançamentos concluídos aparecerão aqui.
        </div>
      </section>
    );
  if (mode === "comparacao") {
    return <DailyFlow entries={completed} onModeChange={(value) => { setMode(value); setActive(null); }} />;
  }
  const W = 600,
    H = 158,
    top = 12,
    bottom = 130,
    left = 53,
    right = 584;
  let running = prior;
  const points = [
    {
      value: mode === "saldo" ? prior : 0,
      label: "Saldo inicial",
      date: completed[0].date,
    },
    ...completed.map((e) => {
      const delta = e.type === "Entrada" ? e.cents : -e.cents;
      running += delta;
      return {
        value: mode === "saldo" ? running : delta,
        label: e.description,
        date: e.date,
      };
    }),
  ];
  const rawLow = Math.min(0, ...points.map((d) => d.value)),
    rawHigh = Math.max(0, ...points.map((d) => d.value));
  const rough = (rawHigh - rawLow || 10000) / 3,
    scale = 10 ** Math.floor(Math.log10(rough));
  const step =
    ([1, 2, 2.5, 5, 10].find((x) => x >= rough / scale) ?? 10) * scale;
  const low = Math.floor(rawLow / step) * step,
    high = rawHigh === rawLow ? low + step : Math.ceil(rawHigh / step) * step;
  const y = (n: number) => top + ((high - n) / (high - low)) * (bottom - top),
    x = (i: number) => left + (i / (points.length - 1)) * (right - left);
  const path = points
    .map((p, i) => (i ? "L" : "M") + x(i) + " " + y(p.value))
    .join(" ");
  const ticks = Array.from(
    { length: Math.round((high - low) / step) + 1 },
    (_, i) => high - i * step,
  );
  const chosen = active !== null ? points[active] : null;
  return (
    <section className="box flow">
      <div className="widget-head">
        <div>
          <h3>Evolução do caixa</h3>
          <p>
            {mode === "saldo"
              ? "Saldo após cada lançamento concluído"
              : "Valor de cada entrada e saída concluída"}
          </p>
        </div>
        <select
          className="mini-select"
          aria-label="Indicador do gráfico"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value as typeof mode);
            setActive(null);
          }}
        >
          <option value="comparacao">Receitas e despesas</option>
          <option value="saldo">Saldo</option>
          <option value="movimento">Movimento</option>
        </select>
      </div>
      <div className="plot" onMouseLeave={() => setActive(null)}>
        <svg
          viewBox={"0 0 " + W + " " + H}
          preserveAspectRatio="none"
          role="img"
          aria-label="Gráfico em reais por ordem de lançamento"
        >
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#a958cb" stopOpacity=".23" />
              <stop offset="100%" stopColor="#a958cb" stopOpacity=".045" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={left}
                x2={right}
                y1={y(t)}
                y2={y(t)}
                stroke="#e5e5e8"
                strokeDasharray="3 5"
              />
              <text x={left - 9} y={y(t) + 4} textAnchor="end">
                {numberPt(t / 100)}
              </text>
            </g>
          ))}
          <path
            d={
              path +
              " L" +
              right +
              " " +
              bottom +
              " L" +
              left +
              " " +
              bottom +
              " Z"
            }
            fill="url(#area)"
          />
          <path
            d={path}
            fill="none"
            stroke="#8b42b1"
            strokeWidth="2.8"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
          {points.map((p, i) => (
            <g key={i}>
              <circle
                cx={x(i)}
                cy={y(p.value)}
                r={active === i ? 5 : 3.3}
                fill="#fff"
                stroke="#9148b6"
                strokeWidth="2"
              />
              <rect
                x={Math.max(
                  left - 8,
                  x(i) - (right - left) / (points.length - 1) / 2,
                )}
                y="0"
                width={(right - left) / (points.length - 1)}
                height={bottom + 5}
                fill="transparent"
                tabIndex={0}
                aria-label={p.label + " " + brl(p.value)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onMouseEnter={() => setActive(i)}
                onClick={() => setActive(i)}
              />
            </g>
          ))}
          <text x={left} y="153">
            {dayLabel(points[0].date)}
          </text>
          <text x={right} y="153" textAnchor="end">
            {dayLabel(points[points.length - 1].date)}
          </text>
        </svg>
        {chosen && (
          <div className="chart-tip" role="status">
            <span>{chosen.label}</span>
            <b>{brl(chosen.value)}</b>
          </div>
        )}
      </div>
      <div className="chart-foot">
        <i className="line-key" />
        {mode === "saldo" ? "Saldo acumulado" : "Movimento realizado"}
        <span>Valores em R$</span>
      </div>
    </section>
  );
}
function DailyFlow({ entries, onModeChange }: {
  entries: Entry[];
  onModeChange: (value: "comparacao" | "saldo" | "movimento") => void;
}) {
  const gradientId = useId().replace(/:/g, "");
  const daily = new Map<string, { date: string; Receitas: number; Despesas: number }>();
  for (const entry of entries) {
    const day = daily.get(entry.date) ?? { date: entry.date, Receitas: 0, Despesas: 0 };
    day[entry.type === "Entrada" ? "Receitas" : "Despesas"] += entry.cents;
    daily.set(entry.date, day);
  }
  const data = [...daily.values()].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="box flow">
      <div className="widget-head">
        <div>
          <h3>Evolução do caixa</h3>
          <p>Receitas e despesas concluídas por dia</p>
        </div>
        <select className="mini-select" aria-label="Indicador do gráfico" value="comparacao"
          onChange={(event) => onModeChange(event.target.value as "comparacao" | "saldo" | "movimento")}>
          <option value="comparacao">Receitas e despesas</option>
          <option value="saldo">Saldo</option>
          <option value="movimento">Movimento</option>
        </select>
      </div>
      <div style={{ background: "#161A1D", color: "#F5F5F5", borderRadius: 12, padding: "16px 12px", minWidth: 0 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 12, marginBottom: 12 }}>
          <span><span style={{ color: "#A1DD54" }}>●</span> Receitas</span>
          <span><span style={{ color: "#C58BF0" }}>●</span> Despesas</span>
        </div>
        <div style={{ width: "100%", height: 230, minWidth: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }} accessibilityLayer>
              <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#A1DD54" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="#A1DD54" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#383E43" strokeDasharray="3 5" />
              <XAxis dataKey="date" tickFormatter={(date: string) => dayLabel(date)} tick={{ fill: "#C4C8CC", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis tickFormatter={(value: number) => numberPt(value / 100)} tick={{ fill: "#C4C8CC", fontSize: 11 }} axisLine={false} tickLine={false} width={62} />
              <Tooltip labelFormatter={(label) => dayLabel(String(label))} formatter={(value) => brl(Number(value))} contentStyle={{ background: "#24292D", border: "1px solid #454B50", borderRadius: 8, color: "#F5F5F5" }} labelStyle={{ color: "#F5F5F5" }} />
              <Area type="linear" dataKey="Receitas" stroke="#A1DD54" strokeWidth={2.5} fill={`url(#${gradientId})`} dot={data.length === 1} activeDot={{ r: 5 }} isAnimationActive={false} />
              <Area type="linear" dataKey="Despesas" stroke="#B86AE3" strokeWidth={2.5} fill="none" dot={data.length === 1} activeDot={{ r: 5 }} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div style={{ fontSize: 11, color: "#C4C8CC", textAlign: "right" }}>Valores em R$ · dias com lançamentos</div>
      </div>
    </section>
  );
}
const colors = [
  "#8451a3",
  "#a8d953",
  "#ccaaeb",
  "#6ba99b",
  "#edb96b",
  "#6b79ae",
  "#a1a4a9",
];
const categoryColors: Record<string, string> = {
  "Venda de açaí": colors[3],
  "Açaí 300 ml": colors[1],
  "Açaí 500 ml": colors[0],
  "Outras entradas": colors[6],
  Insumos: colors[0],
  Embalagens: colors[1],
  Entrega: colors[2],
  "Custos fixos": colors[3],
  Marketing: colors[4],
  Taxas: colors[5],
  "Outras saídas": colors[6],
};

function categoryColor(category: string) {
  if (categoryColors[category]) return categoryColors[category];
  // Keep the color of a historical or newly added category stable too.
  let hash = 0;
  for (const char of category) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length];
}

function percentage(value: number, total: number) {
  return numberPt(Math.round((value / total) * 1000) / 10) + "%";
}

type CategoryChartProps = {
  entries: Entry[];
  periodLabel: string;
  onCategorySelect: (category: string) => void;
};

export function Spending(props: CategoryChartProps) {
  return <CategoryChart {...props} type="Saída" />;
}

export function Revenue(props: CategoryChartProps) {
  return <CategoryChart {...props} type="Entrada" />;
}

function CategoryChart({
  entries,
  periodLabel,
  onCategorySelect,
  type,
}: CategoryChartProps & { type: Entry["type"] }) {
  const tooltipId = useId();
  const income = type === "Entrada";
  const title = income ? "Receitas" : "Despesas";
  const movement = income ? "entradas" : "saídas";
  const completedLabel = income ? "Entradas concluídas" : "Saídas concluídas";
  const [active, setActive] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const all = new Map<string, number>();
  const completedEntries = entries.filter(
    (e) => e.type === type && e.status === "Concluído",
  );
  completedEntries.forEach((e) =>
    all.set(e.category, (all.get(e.category) ?? 0) + e.cents),
  );
  const cats = [...all].sort((a, b) => b[1] - a[1]),
    total = cats.reduce((s, r) => s + r[1], 0);
  const circumference = 2 * Math.PI * 44;
  let offset = 0;
  const slices = cats.map(([category, value]) => {
    const length = (value / total) * circumference;
    const slice = { category, value, length, offset };
    offset += length;
    return slice;
  });
  const activeValue = active ? all.get(active) : undefined;
  const selectedValue = selected ? all.get(selected) : undefined;
  const selectedEntries = selected
    ? sortEntries(completedEntries.filter((e) => e.category === selected)).reverse()
    : [];
  const openCategory = (category: string) => {
    setActive(null);
    setSelected(category);
  };
  return (
    <section className="box spending">
      <div className="widget-head">
        <div>
          <h3>{title} por categoria</h3>
          <p>{completedLabel} no período selecionado</p>
        </div>
      </div>
      {total ? (
        <>
          <div className="donut">
            <svg
              viewBox="0 0 100 100"
              role="group"
              aria-label={`${title} por categoria. Total de ${movement} concluídas: ${brl(total)}.`}
            >
              {slices.map(({ category, value, length, offset: sliceOffset }) => (
                <circle
                  key={category}
                  className="donut-slice"
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke={categoryColor(category)}
                  strokeWidth="12"
                  strokeDasharray={`${length} ${circumference}`}
                  strokeDashoffset={-sliceOffset}
                  transform="rotate(-90 50 50)"
                  role="button"
                  tabIndex={0}
                  aria-label={`${category}: ${brl(value)}, ${percentage(value, total)} das ${movement} concluídas. Abrir lançamentos.`}
                  aria-describedby={
                    active === category ? tooltipId : undefined
                  }
                  onMouseEnter={() => setActive(category)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(category)}
                  onBlur={() => setActive(null)}
                  onClick={() => openCategory(category)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openCategory(category);
                    }
                  }}
                />
              ))}
            </svg>
            <div className="donut-center" aria-hidden="true">
              <small>Total de {movement}</small>
              <b>{brl(total)}</b>
            </div>
            {active && activeValue !== undefined && (
              <div
                className="spending-tip"
                id={tooltipId}
                role="tooltip"
              >
                <span>{active}</span>
                <strong>
                  {brl(activeValue)} · {percentage(activeValue, total)}
                </strong>
              </div>
            )}
          </div>
          <div className="legend" aria-label={`Categorias de ${title.toLowerCase()}`}>
            {cats.map(([cat, v]) => (
              <button
                type="button"
                key={cat}
                onMouseEnter={() => setActive(cat)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(cat)}
                onBlur={() => setActive(null)}
                onClick={() => openCategory(cat)}
                aria-label={`${cat}: ${brl(v)}, ${percentage(v, total)} das ${movement} concluídas. Abrir lançamentos.`}
                aria-describedby={active === cat ? tooltipId : undefined}
              >
                <i style={{ background: categoryColor(cat) }} />
                <span>{cat}</span>
                <strong>{percentage(v, total)}</strong>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="empty">
          {income ? "Nenhuma receita recebida no período." : "Nenhuma despesa paga no período."}
        </div>
      )}
      {selected && selectedValue !== undefined && (
        <Modal title={`${title} · ${selected}`} close={() => setSelected(null)}>
          <p className="spending-detail-period">{completedLabel} · {periodLabel}</p>
          <div className="spending-detail-summary">
            <span>Total da categoria</span>
            <strong>{brl(selectedValue)}</strong>
            <small>
              {percentage(selectedValue, total)} das {movement} concluídas no período
            </small>
          </div>
          <h3 className="spending-detail-heading">
            Lançamentos <span>({selectedEntries.length})</span>
          </h3>
          <ul className="spending-detail-list">
            {selectedEntries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.description}</strong>
                  <small>
                    {dayLabel(entry.date, {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })} · {entry.payment}
                  </small>
                </div>
                <b>{brl(entry.cents)}</b>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="secondary spending-detail-action"
            onClick={() => {
              setSelected(null);
              onCategorySelect(selected);
            }}
          >
            Ver no fluxo de caixa <ArrowRight size={15} />
          </button>
        </Modal>
      )}
    </section>
  );
}
export function EntryTable({
  entries,
  open,
  more,
}: {
  entries: Entry[];
  open: (r: Entry) => void;
  more?: () => void;
}) {
  return (
    <section className="box tablebox">
      {more && (
        <div className="widget-head">
          <div>
            <h3>Últimos lançamentos</h3>
            <p>Movimentações mais recentes do período</p>
          </div>
          <button className="linkbtn" onClick={more}>
            Ver todos <ArrowRight size={15} />
          </button>
        </div>
      )}
      {entries.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Descrição</th>
                <th>Data</th>
                <th>Categoria</th>
                <th>Status</th>
                <th className="amount">Valor</th>
                <th aria-label="Editar" />
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} onClick={() => open(e)}>
                  <td>
                    <button
                      className="rowtitle"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        open(e);
                      }}
                    >
                      <span
                        className={
                          "row-icon " +
                          (e.type === "Entrada" ? "income" : "expense")
                        }
                      >
                        {e.type === "Entrada" ? (
                          <ArrowDownLeft size={16} />
                        ) : (
                          <ArrowUpRight size={16} />
                        )}
                      </span>
                      {e.description}
                    </button>
                  </td>
                  <td>{dayLabel(e.date)}</td>
                  <td>{e.category}</td>
                  <td>
                    <span
                      className={
                        "status " +
                        (e.status === "Pendente" ? "pending" : "done")
                      }
                    >
                      <i />
                      {e.status}
                    </span>
                  </td>
                  <td
                    className={
                      "amount " + (e.type === "Entrada" ? "positive" : "")
                    }
                  >
                    {e.type === "Entrada" ? "+" : "−"} {brl(e.cents)}
                  </td>
                  <td className="arrowcell">
                    <ArrowUpRight size={14} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <ArrowLeftRight />
          Nenhum lançamento encontrado.
        </div>
      )}
    </section>
  );
}
