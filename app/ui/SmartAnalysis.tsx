"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { brl, dayLabel, numberPt, sortEntries, today } from "../../lib/gestao/model";
import type { Entry } from "../../lib/gestao/model";
import { weekPeriod, withinPeriod } from "../../lib/gestao/period";
import type { Period } from "../../lib/gestao/period";
import { Flow, Revenue, EntryTable } from "./Reports";
import { ArrowDownLeft, ArrowUpRight, Wallet, CalendarDays, ChevronRight, Lightbulb, AlertCircle, TrendingUp } from "lucide-react";

const dayMs = 86400000;
function shift(date: string, days: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + days * dayMs).toISOString().slice(0, 10);
}
function summarize(entries: Entry[]) {
  const done = entries.filter(e => e.status === "Concluído");
  const sum = (type: Entry["type"]) => done.filter(e => e.type === type).reduce((n, e) => n + e.cents, 0);
  const income = sum("Entrada"), expense = sum("Saída");
  return { done, income, expense, net: income - expense };
}
function groups(entries: Entry[], type: Entry["type"]) {
  const result = new Map<string, number>();
  for (const e of entries) if (e.type === type) result.set(e.category, (result.get(e.category) ?? 0) + e.cents);
  return [...result].sort((a,b) => b[1] - a[1]);
}
function pct(n: number) { return numberPt(Math.round(n * 10) / 10) + "%"; }
function previousPeriod(period: Period): Period | null {
  if (!period.start || !period.end || period.start > period.end) return null;
  const days = Math.round((Date.parse(period.end) - Date.parse(period.start)) / dayMs) + 1;
  return { start: shift(period.start, -days), end: shift(period.start, -1) };
}
const tips: Record<string, string> = {
  Insumos: "Confira o custo por porção, rendimento do açaí e desperdício. Compare fornecedores e registre o consumo real.",
  Embalagens: "Compare o custo unitário de copos, tampas e sacolas; avalie compras em lote sem comprometer o caixa.",
  Entrega: "Revise subsídios de frete, distância e custo por entrega. Simule preços sem eliminar pedidos rentáveis.",
  Taxas: "Concilie as taxas com os extratos das plataformas. Compare o valor bruto vendido com o repasse líquido.",
  Marketing: "Compare o investimento com vendas atribuíveis às campanhas; evite concluir que um anúncio dá prejuízo sem atribuição.",
  "Custos fixos": "Revise despesas recorrentes e negocie contratos; distribua o custo fixo na simulação por pedido.",
  "Outras saídas": "Classifique os lançamentos em categorias específicas para identificar a origem do gasto."
};

export function SmartAnalysis({ entries, period, setPeriod, openPeriod, periodLabel, prior, onCategory, openEntry }: {
  entries: Entry[];
  period: Period;
  setPeriod: (period: Period) => void;
  openPeriod: () => void;
  periodLabel: string;
  prior: number;
  onCategory: (category: string, type: Entry["type"]) => void;
  openEntry: (entry: Entry) => void;
}) {
  const [view, setView] = useState<"overview" | "expenses" | "revenue" | "days">("overview");
  const [category, setCategory] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  const [savingRate, setSavingRate] = useState(10);
  const now = today();
  const week = weekPeriod(now);
  const previousWeek = weekPeriod(now, -1);
  const first = now.slice(0, 7) + "-01";
  const lastMonthEnd = shift(first, -1);
  const presets: { label: string; range: Period }[] = [
    { label: "Hoje", range: { start: now, end: now } },
    { label: "Ontem", range: { start: shift(now, -1), end: shift(now, -1) } },
    { label: "Esta semana", range: { start: week.start, end: now } },
    { label: "Semana passada", range: previousWeek },
    { label: "Este mês", range: { start: first, end: now } },
    { label: "Mês passado", range: { start: lastMonthEnd.slice(0, 7) + "-01", end: lastMonthEnd } },
    { label: "Tudo", range: { start: "", end: "" } },
  ];
  const shown = entries.filter(e => withinPeriod(e.date, period));
  const current = summarize(shown);
  const previous = previousPeriod(period);
  const before = previous ? summarize(entries.filter(e => withinPeriod(e.date, previous))) : null;
  const hasBefore = Boolean(before?.done.length);
  const expenses = groups(current.done, "Saída");
  const revenues = groups(current.done, "Entrada");
  const oldExpenses = new Map(groups(before?.done ?? [], "Saída"));
  const top = expenses[0];
  const biggestRise = hasBefore ? expenses.map(([name, value]) => ({ name, diff: value - (oldExpenses.get(name) ?? 0) })).sort((a,b) => b.diff-a.diff)[0] : undefined;
  const sales = current.done.filter(e => e.type === "Entrada" && ["Venda de açaí", "Açaí 300 ml", "Açaí 500 ml"].includes(e.category)).reduce((n,e) => n+e.cents,0);
  const pending = shown.filter(e => e.status === "Pendente" && e.type === "Saída").reduce((n,e) => n+e.cents,0);
  const daily = new Map<string, { date: string; income: number; expense: number; net: number }>();
  for (const e of current.done) {
    const d = daily.get(e.date) ?? { date: e.date, income: 0, expense: 0, net: 0 };
    if (e.type === "Entrada") d.income += e.cents;
    else d.expense += e.cents;
    d.net = d.income - d.expense;
    daily.set(e.date,d);
  }
  const days = [...daily.values()].sort((a,b) => a.date.localeCompare(b.date));
  const deficits = days.filter(d => d.net < 0).sort((a,b) => a.net-b.net);
  const worst = deficits[0];
  const chosenDay = daily.has(selectedDay) ? selectedDay : worst?.date ?? days.at(-1)?.date ?? "";
  const detail = days.find(d => d.date === chosenDay);
  const chosenCategory = expenses.some(([name]) => name === category) ? category : top?.[0] ?? "";
  const categoryCost = expenses.find(([name]) => name === chosenCategory)?.[1] ?? 0;
  const estimatedSaving = Math.round(categoryCost * savingRate / 100);
  const chooseRange = (range: Period) => { setSelectedDay(""); setCategory(""); setPeriod(range); };
  const presetIndex = presets.findIndex(({range}) => range.start===period.start && range.end===period.end);
  const tabs = [
    ["overview", "Resumo"],
    ["expenses", "Despesas"],
    ["revenue", "Receitas"],
    ["days", "Dias e lançamentos"],
  ] as const;
  const metrics = [
    {label:"Entradas", value:current.income, icon:ArrowDownLeft, tone:"income", previous:before?.income},
    {label:"Saídas", value:current.expense, icon:ArrowUpRight, tone:"expense", previous:before?.expense},
    {label:"Saldo de caixa", value:current.net, icon:Wallet, tone:current.net<0?"negative":"income", previous:before?.net},
  ];
  const deltaText = (value:number, previous:number) => {
    const d = value-previous;
    return (d>0?"+":"")+brl(d);
  };
  return (
    <div className="smart-analysis">
      <style>{smartStyles}</style>
      <div className="smart-toolbar">
        <div className="smart-period"><CalendarDays size={17} aria-hidden="true"/><div><span>Período de análise</span><strong>{periodLabel}</strong></div></div>
        <div className="smart-filters">
          <select aria-label="Período de análise" value={presetIndex<0?"custom":String(presetIndex)} onChange={e=>{const p=presets[Number(e.target.value)];if(p)chooseRange(p.range);}}>
            {presetIndex<0&&<option value="custom" disabled>Intervalo personalizado</option>}
            {presets.map((p,i)=><option key={p.label} value={String(i)}>{p.label}</option>)}
          </select>
          <button type="button" className="secondary" onClick={openPeriod}><CalendarDays size={14}/> Escolher datas</button>
        </div>
      </div>
      <div className="smart-tabs" role="group" aria-label="Seções da análise">
        {tabs.map(([id,label])=><button type="button" key={id} aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}
      </div>
      {view==="overview" && <>
        <div className="smart-metrics">
          {metrics.map(({label,value,icon:Icon,tone,previous:old})=><article className="box smart-metric" key={label}>
            <div className="smart-metric-heading"><span>{label}</span><i className={tone}><Icon size={17}/></i></div>
            <strong className={tone==="negative"?"smart-negative":""}>{brl(value)}</strong>
            <small>{hasBefore&&old!==undefined?deltaText(value,old)+" vs. anterior":"Lançamentos concluídos"}</small>
          </article>)}
        </div>
        {!current.done.length ? <section className="box smart-panel"><div className="empty"><TrendingUp size={26}/><b>Sem movimentações no período</b><span>Selecione outro intervalo ou registre as entradas e saídas.</span></div></section> : <>
          <div className="smart-overview-grid">
            <div className="smart-chart"><Flow entries={shown} prior={prior}/></div>
            <section className="box smart-panel smart-insights">
              <div className="smart-panel-head"><span className="smart-insight-icon"><Lightbulb size={19}/></span><div><h3>O que merece atenção</h3><p>Principais pontos deste período</p></div></div>
              <div className="smart-insight-list">
                <div className="smart-insight"><span className={"smart-dot "+(current.net<0?"negative":"positive")}/><div><b>{current.net<0?"Caixa negativo":current.net===0?"Caixa equilibrado":"Caixa positivo"}</b><p>{current.net<0?"As saídas superaram as entradas em "+brl(-current.net)+".":"Saldo realizado de "+brl(current.net)+"."}</p></div></div>
                {top&&top[1]>0&&<button className="smart-insight smart-insight-button" onClick={()=>{setCategory(top[0]);setView("expenses");}}><span className="smart-dot purple"/><div><b>Maior gasto: {top[0]}</b><p>{brl(top[1])} · {current.expense>0?pct(top[1]/current.expense*100):"—"} das saídas</p></div><ChevronRight size={15}/></button>}
                {worst&&<button className="smart-insight smart-insight-button" onClick={()=>{setSelectedDay(worst.date);setView("days");}}><span className="smart-dot negative"/><div><b>Maior déficit: {dayLabel(worst.date)}</b><p>{brl(worst.net)} de saldo diário</p></div><ChevronRight size={15}/></button>}
                {!worst&&pending>0&&<div className="smart-insight"><span className="smart-dot amber"/><div><b>Pagamentos pendentes</b><p>{brl(pending)} a pagar</p></div></div>}
              </div>
              <p className="smart-note">Saldo de caixa não é lucro contábil. Compras e repasses podem ocorrer em dias diferentes.</p>
            </section>
          </div>
          <section className="box smart-panel smart-next">
            <div className="smart-panel-head"><div><h3>Próxima ação</h3><p>Uma sugestão prática com base nos registros</p></div></div>
            <p>{top&&top[1]>0 ? (tips[top[0]]??"Confira os lançamentos, valores e fornecedores da maior categoria de despesa.") : "Confira os recebimentos, os custos registrados e os repasses das plataformas."}</p>
            {top&&top[1]>0&&<button className="secondary" onClick={()=>{setCategory(top[0]);setView("expenses");}}>Investigar despesas <ChevronRight size={14}/></button>}
          </section>
        </>}
        <details className="box smart-disclosure"><summary>Comparar com o período anterior</summary><div className="smart-disclosure-body">
          {before&&hasBefore&&previous?<><p className="smart-note">{dayLabel(previous.start)} a {dayLabel(previous.end)} · mesma duração, imediatamente anterior.</p><div className="table-scroll"><table><thead><tr><th>Indicador</th><th>Anterior</th><th>Atual</th><th>Diferença</th></tr></thead><tbody>{metrics.map(({label,value,previous:old})=><tr key={label}><td>{label}</td><td>{brl(old??0)}</td><td>{brl(value)}</td><td>{deltaText(value,old??0)}</td></tr>)}</tbody></table></div></>:<p className="smart-note">Sem histórico concluído no intervalo anterior para comparação.</p>}
        </div></details>
        <details className="box smart-disclosure"><summary>Outros indicadores</summary><div className="smart-disclosure-body">
          <div className="smart-facts"><div><span>Vendas classificadas</span><strong>{brl(sales)}</strong></div><div><span>Saídas por R$ 100 recebidos</span><strong>{current.income>0?brl(Math.round(current.expense/current.income*10000)):"—"}</strong></div><div><span>Saldo / entradas</span><strong>{current.income>0?pct(current.net/current.income*100):"—"}</strong></div><div><span>Dias com déficit</span><strong>{deficits.length}</strong></div><div><span>Saídas pendentes</span><strong>{brl(pending)}</strong></div></div>
          {pending>0&&<p className="smart-note">Se todas as saídas pendentes forem pagas sem novas entradas, o saldo do período seria {brl(current.net-pending)} (não é previsão de saldo bancário).</p>}
          {current.income>sales&&<p className="smart-note">{brl(current.income-sales)} em entradas fora das categorias de venda padrão. Confira se são vendas, aportes ou outros recebimentos.</p>}
        </div></details>
      </>}
      {view==="expenses"&&<>
        <section className="box smart-panel">
          <div className="smart-panel-head"><div><h3>Onde estamos gastando?</h3><p>Despesas concluídas por categoria, da maior à menor</p></div><strong className="smart-section-total">{brl(current.expense)}</strong></div>
          {expenses.length?<div className="smart-rank">{expenses.map(([name,value])=><button type="button" key={name} aria-pressed={chosenCategory===name} onClick={()=>setCategory(name)}>
            <span className="smart-rank-line"><b>{name}</b><strong>{brl(value)}</strong><small>{current.expense>0?pct(value/current.expense*100):"—"}</small><ChevronRight size={14}/></span>
            <span className="smart-track"><span style={{width:(current.expense>0?Math.min(100,value/current.expense*100):0)+"%"}}/></span>
          </button>)}</div>:<div className="empty">Nenhuma despesa concluída neste período.</div>}
        </section>
        {biggestRise&&biggestRise.diff>0&&<section className="box smart-panel smart-compact"><AlertCircle size={20}/><div><h3>Maior aumento: {biggestRise.name}</h3><p>{brl(biggestRise.diff)} a mais que no intervalo anterior. Confira se a compra foi pontual ou recorrente.</p></div></section>}
        {chosenCategory&&<>
          <section className="box smart-panel">
            <div className="smart-panel-head"><div><h3>{chosenCategory}</h3><p>Categoria selecionada</p></div><strong className="smart-section-total">{brl(categoryCost)}</strong></div>
            {hasBefore&&<p className="smart-note">{deltaText(categoryCost,oldExpenses.get(chosenCategory)??0)} em relação ao intervalo anterior.</p>}
            <p className="smart-advice">{tips[chosenCategory]??"Revise os valores, quantidades e fornecedores desta categoria."}</p>
            <details className="smart-inner-disclosure" key={chosenCategory}><summary>Ver lançamentos desta categoria</summary><div className="smart-disclosure-body"><EntryTable entries={sortEntries(current.done.filter(e=>e.type==="Saída"&&e.category===chosenCategory)).reverse()} open={openEntry}/><button className="secondary" onClick={()=>onCategory(chosenCategory,"Saída")}>Abrir fluxo de caixa</button></div></details>
          </section>
          <details className="box smart-disclosure"><summary>Simular economia em {chosenCategory}</summary><div className="smart-disclosure-body">
            <label className="smart-slider">Redução hipotética: <b>{savingRate}%</b><input type="range" min={0} max={50} step={5} value={savingRate} onChange={e=>setSavingRate(Number(e.target.value))}/></label>
            <div className="smart-facts"><div><span>Economia estimada</span><strong>{brl(estimatedSaving)}</strong></div><div><span>Saldo simulado</span><strong>{brl(current.net+estimatedSaving)}</strong></div></div>
            <p className="smart-note">Mantém as demais despesas e receitas iguais. Não altera os registros.</p>
          </div></details>
        </>}
      </>}
      {view==="revenue"&&<>
        <div className="smart-metrics smart-two">
          <article className="box smart-metric"><span>Entradas recebidas</span><strong>{brl(current.income)}</strong><small>Inclui outros recebimentos</small></article>
          <article className="box smart-metric"><span>Vendas classificadas</span><strong>{brl(sales)}</strong><small>Categorias padrão de venda</small></article>
        </div>
        <section className="box smart-panel"><div className="smart-panel-head"><div><h3>Receitas por categoria</h3><p>Selecione uma categoria para abrir os lançamentos</p></div></div>
          {revenues.length?<div className="smart-rank smart-revenue">{revenues.map(([name,value])=><button type="button" key={name} onClick={()=>onCategory(name,"Entrada")}><span className="smart-rank-line"><b>{name}</b><strong>{brl(value)}</strong><small>{current.income>0?pct(value/current.income*100):"—"}</small><ChevronRight size={14}/></span><span className="smart-track"><span style={{width:(current.income>0?Math.min(100,value/current.income*100):0)+"%"}}/></span></button>)}</div>:<div className="empty">Nenhuma entrada concluída neste período.</div>}
          <p className="smart-note">Valores recebidos; não representam quantidade de copos vendidos ou lucro por produto.</p>
        </section>
        <details className="box smart-disclosure"><summary>Ver gráfico de distribuição</summary><div className="smart-disclosure-body"><Revenue entries={shown} periodLabel={periodLabel} onCategorySelect={c=>onCategory(c,"Entrada")}/></div></details>
      </>}
      {view==="days"&&<>
        <section className="box smart-panel"><div className="smart-panel-head"><div><h3>Saldo diário</h3><p>Entradas menos saídas de cada dia com lançamentos</p></div><strong className="smart-section-total">{deficits.length} dias negativos</strong></div>
          {days.length?<><div className="smart-chart-legend"><span><i/> Positivo</span><span><i/> Negativo</span></div>
          <div style={{width:"100%",height:260,minWidth:0}}><ResponsiveContainer width="100%" height="100%"><BarChart data={days} accessibilityLayer margin={{top:12,right:12,left:0,bottom:4}}>
            <CartesianGrid vertical={false} stroke="#808080" strokeOpacity={.25} strokeDasharray="3 5"/>
            <XAxis dataKey="date" tickFormatter={(v:string)=>dayLabel(v)} minTickGap={18} tick={{fontSize:11}}/>
            <YAxis tickFormatter={(v:number)=>numberPt(v/100)} width={65} tick={{fontSize:11}}/>
            <Tooltip labelFormatter={v=>dayLabel(String(v))} formatter={v=>brl(Number(v))} contentStyle={{background:"#161A1D",color:"#F5F5F5",borderRadius:8}} labelStyle={{color:"#F5F5F5"}}/>
            <Bar dataKey="net" name="Saldo diário" isAnimationActive={false} radius={3}>{days.map(d=><Cell key={d.date} fill={d.net<0?"#9B30D1":"#76A83A"}/>)}</Bar>
          </BarChart></ResponsiveContainer></div></>:<div className="empty">Nenhum dia com lançamentos concluídos.</div>}
        </section>
        {detail&&<section className="box smart-panel">
          <div className="smart-panel-head"><div><h3>Investigar dia</h3><p>Selecione a data para conferir os lançamentos</p></div><select aria-label="Dia a investigar" value={chosenDay} onChange={e=>setSelectedDay(e.target.value)}>{days.map(d=><option key={d.date} value={d.date}>{dayLabel(d.date)}</option>)}</select></div>
          <div className="smart-facts"><div><span>Entradas</span><strong>{brl(detail.income)}</strong></div><div><span>Saídas</span><strong>{brl(detail.expense)}</strong></div><div><span>Saldo</span><strong className={detail.net<0?"smart-negative":""}>{brl(detail.net)}</strong></div></div>
          <details className="smart-inner-disclosure" key={chosenDay}><summary>Ver lançamentos do dia</summary><div className="smart-disclosure-body"><EntryTable entries={sortEntries(current.done.filter(e=>e.date===chosenDay)).reverse()} open={openEntry}/></div></details>
        </section>}
      </>}
      <p className="smart-note smart-footer">Análise automática dos lançamentos concluídos, por regras matemáticas. Não confunde saldo de caixa com lucro real.</p>
    </div>
  );
}

const smartStyles = `
.smart-analysis{display:grid;gap:18px;min-width:0;}
.smart-analysis .smart-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:0 0 2px;}
.smart-period{display:flex;align-items:center;gap:10px;color:var(--muted);min-width:0;}
.smart-period div{display:grid;gap:3px;}
.smart-period span,.smart-metric small,.smart-note,.smart-facts span{font-size:12px;color:var(--muted);line-height:1.6;}
.smart-period strong{font-size:14px;color:var(--ink);overflow-wrap:anywhere;}
.smart-filters{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0;}
.smart-analysis select{background:var(--surface);border:1px solid var(--edge);border-radius:8px;padding:9px 12px;font-size:13px;color:var(--ink);max-width:100%;min-height:37px;}
.smart-tabs{display:flex;flex-wrap:wrap;gap:5px;border-bottom:1px solid var(--edge);}
.smart-tabs button{padding:10px 16px 12px;font-size:13px;font-weight:600;color:var(--muted);border-bottom:2px solid transparent;margin-bottom:-1px;border-radius:6px 6px 0 0;}
.smart-tabs button:hover{background:#edf1e7;}
.smart-tabs button[aria-pressed=true]{border-bottom-color:var(--purple);color:var(--purple);background:#f3edf6;}
.smart-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;}
.smart-metrics.smart-two{grid-template-columns:repeat(2,minmax(0,1fr));}
.smart-metric{display:grid;gap:10px;padding:20px;min-width:0;}
.smart-metric-heading{display:flex;justify-content:space-between;align-items:center;gap:8px;}
.smart-metric span{font-size:13px;font-weight:600;color:#575d56;}
.smart-metric i{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;font-style:normal;}
.smart-metric i.negative{background:#fae9e8;color:#a14444;}
.smart-metric strong{font-size:clamp(20px,2.15vw,30px);line-height:1.15;letter-spacing:-.8px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;}
.smart-negative{color:#a14444!important;}
.smart-overview-grid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(270px,1fr);gap:16px;align-items:stretch;}
.smart-chart{min-width:0;}
.smart-chart>.flow{height:100%;padding:22px;}
.smart-chart .widget-head{margin-bottom:16px;}
.smart-chart .mini-select{max-width:145px;}
.smart-panel{padding:22px;min-width:0;}
.smart-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:18px;flex-wrap:wrap;}
.smart-panel-head h3{font-size:17px;line-height:1.35;letter-spacing:-.35px;}
.smart-panel-head p,.smart-compact p{font-size:12px;color:var(--muted);line-height:1.5;margin-top:4px;}
.smart-insights .smart-panel-head{justify-content:flex-start;align-items:center;flex-wrap:nowrap;}
.smart-insight-icon{display:grid;place-items:center;background:#f1e9f7;color:var(--purple);border-radius:9px;width:38px;height:38px;flex:0 0 38px;}
.smart-insight-list{display:grid;}
.smart-insight{display:flex;gap:10px;align-items:flex-start;text-align:left;padding:14px 0;border-top:1px solid var(--edge);min-width:0;width:100%;}
.smart-insight div{flex:1;min-width:0;}
.smart-insight b{font-size:13px;line-height:1.45;overflow-wrap:anywhere;}
.smart-insight p{font-size:12px;line-height:1.5;color:var(--muted);margin-top:4px;}
.smart-insight-button:hover{background:#f8faf6;}
.smart-insight-button>svg{align-self:center;color:var(--muted);}
.smart-dot{width:8px;height:8px;flex:0 0 8px;border-radius:50%;margin-top:5px;}
.smart-dot.positive{background:#6b983d;}.smart-dot.negative{background:#aa5050;}.smart-dot.purple{background:var(--purple);}.smart-dot.amber{background:#bd8b36;}
.smart-note{overflow-wrap:anywhere;}
.smart-insights>.smart-note{border-top:1px solid var(--edge);padding-top:14px;}
.smart-next .smart-panel-head{margin-bottom:10px;}
.smart-next>p,.smart-advice{font-size:13px;line-height:1.65;}
.smart-next>button{margin-top:14px;}
.smart-section-total{font-size:17px;font-weight:650;font-variant-numeric:tabular-nums;}
.smart-rank{display:grid;gap:8px;}
.smart-rank button{display:grid;gap:10px;padding:13px 12px;width:100%;border:1px solid transparent;border-radius:9px;text-align:left;min-width:0;}
.smart-rank button:hover,.smart-rank button[aria-pressed=true]{background:#f6f2f9;border-color:#e1d7e9;}
.smart-rank-line{display:grid;grid-template-columns:minmax(0,1fr) auto 52px 14px;align-items:center;gap:10px;font-size:13px;}
.smart-rank-line b{overflow-wrap:anywhere;}
.smart-rank-line strong{text-align:right;font-variant-numeric:tabular-nums;font-size:13px;}
.smart-rank-line small{text-align:right;color:var(--muted);font-size:11px;}
.smart-track{height:7px;background:#eceee9;overflow:hidden;border-radius:10px;}
.smart-track>span{display:block;height:100%;background:#9255b1;border-radius:10px;}
.smart-revenue .smart-track>span{background:#82ad4b;}
.smart-compact{display:flex;gap:12px;align-items:flex-start;}
.smart-compact>svg{color:var(--purple);}
.smart-advice{margin:12px 0;}
.smart-disclosure,.smart-analysis+details.box{padding:0;overflow:hidden;}
.smart-disclosure>summary,.smart-analysis+details.box>summary,.smart-inner-disclosure>summary{cursor:pointer;list-style-position:inside;padding:18px 22px;font-size:14px;font-weight:600;color:var(--ink);}
.smart-disclosure>summary:hover,.smart-inner-disclosure>summary:hover,.smart-analysis+details.box>summary:hover{background:#f7f8f5;}
.smart-disclosure[open]>summary,.smart-analysis+details.box[open]>summary{border-bottom:1px solid var(--edge);}
.smart-disclosure-body{padding:18px 22px;display:grid;gap:16px;min-width:0;}
.smart-inner-disclosure{border-top:1px solid var(--edge);margin-top:16px;}
.smart-inner-disclosure>summary{padding:15px 0;}
.smart-inner-disclosure>.smart-disclosure-body{padding:0;}
.smart-analysis+details.box>div{padding:0 20px 20px;}
.smart-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;}
.smart-facts>div{display:grid;gap:6px;background:#f6f7f3;border-radius:8px;padding:14px;}
.smart-facts strong{font-size:18px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.smart-slider{display:grid;gap:10px;font-size:13px;}
.smart-slider input{width:100%;accent-color:var(--purple);}
.smart-chart-legend{display:flex;gap:16px;margin-bottom:12px;color:var(--muted);font-size:12px;}
.smart-chart-legend span{display:flex;gap:6px;align-items:center;}.smart-chart-legend i{width:9px;height:9px;background:#76A83A;border-radius:3px;}.smart-chart-legend span+span i{background:#9B30D1;}
.smart-footer{padding:0 2px;}
@media(max-width:1100px){.smart-overview-grid{grid-template-columns:minmax(0,1fr);}.smart-panel,.smart-metric{padding:18px;}}
@media(max-width:600px){.smart-analysis{gap:12px;}.smart-metrics,.smart-metrics.smart-two{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;}.smart-metrics:not(.smart-two) .smart-metric:last-child{grid-column:1/-1;}.smart-metric{padding:14px;}.smart-metric strong{font-size:22px;}.smart-panel,.smart-chart>.flow{padding:16px;}.smart-filters{width:100%;}.smart-filters select{flex:1;min-width:0;}.smart-tabs button{padding:10px 9px;font-size:12px;}.smart-disclosure>summary,.smart-analysis+details.box>summary{padding:16px;}.smart-disclosure-body{padding:16px;}.smart-rank-line{gap:6px;grid-template-columns:minmax(0,1fr) auto 42px 12px;}.smart-rank-line b,.smart-rank-line strong{font-size:12px;}}
`;
