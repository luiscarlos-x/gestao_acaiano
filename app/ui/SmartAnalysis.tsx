"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { brl, dayLabel, numberPt, sortEntries, today } from "../../lib/gestao/model";
import type { Entry } from "../../lib/gestao/model";
import { weekPeriod, withinPeriod } from "../../lib/gestao/period";
import type { Period } from "../../lib/gestao/period";
import { Flow, Revenue, Spending, EntryTable, Totals } from "./Reports";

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
  return (
    <div style={{ display:"grid", gap:16, minWidth:0 }}>
      <section className="box">
        <div className="widget-head"><div><h3>Análise inteligente</h3><p>Diagnóstico automático dos lançamentos reais, atualizado a cada filtro.</p></div></div>
        <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
          {presets.map(({label,range}) => <button key={label} type="button" className={period.start===range.start && period.end===range.end ? "primary" : "secondary"} aria-pressed={period.start===range.start && period.end===range.end} onClick={()=>chooseRange(range)}>{label}</button>)}
          <button type="button" className="secondary" onClick={openPeriod}>Escolher datas</button>
        </div>
        <p className="helper" style={{marginTop:12}}>{periodLabel} · Todos os gráficos seguem este período. Semana atual e mês atual vão até hoje.</p>
      </section>
      <Totals entries={shown}/>
      <section className="box">
        <div className="widget-head"><div><h3>Diagnóstico do negócio</h3><p>O que merece atenção e quais ações testar.</p></div></div>
        {!current.done.length ? <p className="helper">Não há lançamentos concluídos neste período. Registre ou confira as vendas e despesas antes de tirar conclusões.</p> : <>
          <div className="form-grid">
            <div><small>Entradas classificadas como vendas</small><h3>{brl(sales)}</h3></div>
            <div><small>Saídas por R$ 100 recebidos</small><h3>{current.income > 0 ? brl(Math.round(current.expense/current.income*10000)) : "Sem entradas"}</h3></div>
            <div><small>Saldo / entradas (não é margem contábil)</small><h3>{current.income > 0 ? pct(current.net/current.income*100) : "—"}</h3></div>
            <div><small>Dias com déficit registrado</small><h3>{deficits.length}</h3></div>
          </div>
          <hr style={{margin:"16px 0",opacity:.2}}/>
          <div style={{display:"grid",gap:12}}>
            <div><strong>{current.net < 0 ? "Atenção: caixa negativo no período" : current.net === 0 ? "Caixa equilibrado no período" : "Caixa positivo no período"}</strong><p className="helper">{current.net < 0 ? "As saídas superaram as entradas em " + brl(-current.net) + ". Confira o calendário de repasses e compras antes de concluir que houve prejuízo." : "Saldo realizado de " + brl(current.net) + ". Confira também os custos ainda não pagos e o estoque."}</p></div>
            {top && top[1] > 0 && <div><strong>Maior despesa: {top[0]} · {brl(top[1])}</strong><p className="helper">{current.expense > 0 ? pct(top[1]/current.expense*100) + " das saídas. " : ""}{tips[top[0]] ?? "Confira os lançamentos e compare preços e quantidades."}</p></div>}
            {biggestRise && biggestRise.diff > 0 && <div><strong>Maior aumento de despesa: {biggestRise.name}</strong><p className="helper">{brl(biggestRise.diff)} a mais do que no intervalo anterior. Confira se foi compra pontual ou aumento recorrente.</p></div>}
            {worst && <div><strong>Dia de maior déficit: {dayLabel(worst.date)}</strong><p className="helper">Saíram {brl(worst.expense)} e entraram {brl(worst.income)}. Diferença: {brl(worst.net)}.</p><button className="secondary" onClick={()=>setSelectedDay(worst.date)}>Selecionar dia para investigar</button></div>}
            {pending > 0 && <div><strong>Compromissos pendentes: {brl(pending)}</strong><p className="helper">Se todas essas saídas forem pagas sem novas entradas, o saldo do período seria {brl(current.net-pending)}. Não é previsão de saldo bancário.</p></div>}
            {current.income > sales && <p className="helper">Existem {brl(current.income-sales)} em entradas não classificadas nas categorias de venda padrão. Confira se são vendas, aportes ou outros recebimentos.</p>}
          </div>
        </>}
        <p className="helper" style={{marginTop:12}}>Análise por regras, não por IA generativa. Os dados são de fluxo de caixa: compras de estoque, aportes, repasses e retiradas podem distorcer o saldo. Lucro por produto exige quantidade vendida e custo efetivamente consumido.</p>
      </section>
      <section className="box">
        <div className="widget-head"><div><h3>Comparativo com o período anterior</h3><p>{previous ? dayLabel(previous.start) + " a " + dayLabel(previous.end) + " · mesma duração, imediatamente anterior" : "Escolha um intervalo com datas definidas."}</p></div></div>
        {before && hasBefore ? <div className="table-scroll"><table><thead><tr><th>Indicador</th><th>Anterior</th><th>Atual</th><th>Diferença</th></tr></thead><tbody>{([
          ["Entradas",before.income,current.income],["Saídas",before.expense,current.expense],["Saldo",before.net,current.net]
        ] as [string,number,number][]).map(([label,a,b])=><tr key={label}><td>{label}</td><td>{brl(a)}</td><td>{brl(b)}</td><td>{b-a>0?"+":""}{brl(b-a)}</td></tr>)}</tbody></table></div> : <p className="helper">Sem histórico concluído no intervalo anterior, não é possível medir a evolução com segurança.</p>}
      </section>
      <Flow entries={shown} prior={prior}/>
      <section className="box">
        <div className="widget-head"><div><h3>Saldo diário · onde o caixa ficou negativo</h3><p>Verde: entradas superaram saídas. Roxo: saídas superaram entradas. Dias com lançamentos concluídos.</p></div></div>
        {days.length ? <>
          <div style={{width:"100%",height:240,minWidth:0}}>
            <ResponsiveContainer width="100%" height="100%"><BarChart data={days} accessibilityLayer margin={{top:12,right:12,left:0,bottom:4}}>
              <CartesianGrid vertical={false} stroke="#808080" strokeOpacity={.25} strokeDasharray="3 5"/>
              <XAxis dataKey="date" tickFormatter={(v:string)=>dayLabel(v)} minTickGap={16} tick={{fontSize:11}}/>
              <YAxis tickFormatter={(v:number)=>numberPt(v/100)} width={62} tick={{fontSize:11}}/>
              <Tooltip labelFormatter={v=>dayLabel(String(v))} formatter={v=>brl(Number(v))} contentStyle={{background:"#161A1D",color:"#F5F5F5",borderRadius:8}} labelStyle={{color:"#F5F5F5"}}/>
              <Bar dataKey="net" name="Saldo diário" isAnimationActive={false} radius={3}>{days.map(d=><Cell key={d.date} fill={d.net<0?"#9B30D1":"#76A83A"}/>)}</Bar>
            </BarChart></ResponsiveContainer>
          </div>
          <label style={{display:"grid",gap:6,maxWidth:340}}>Investigar dia<select value={chosenDay} onChange={e=>setSelectedDay(e.target.value)}>{days.map(d=><option key={d.date} value={d.date}>{dayLabel(d.date)} · {brl(d.net)}</option>)}</select></label>
          {detail && <p className="helper">Entradas: {brl(detail.income)} · Saídas: {brl(detail.expense)} · Saldo: {brl(detail.net)}</p>}
          <EntryTable entries={sortEntries(current.done.filter(e=>e.date===chosenDay)).reverse()} open={openEntry}/>
        </> : <p className="helper">Nenhum dia com lançamentos concluídos.</p>}
      </section>
      <div className="form-grid" style={{alignItems:"start"}}>
        <Revenue entries={shown} periodLabel={periodLabel} onCategorySelect={c=>onCategory(c,"Entrada")}/>
        <Spending entries={shown} periodLabel={periodLabel} onCategorySelect={c=>onCategory(c,"Saída")}/>
      </div>
      <section className="box">
        <div className="widget-head"><div><h3>Raio-X de despesas</h3><p>Selecione uma categoria para investigar seus lançamentos e possíveis economias.</p></div></div>
        {expenses.length ? <>
          <div className="table-scroll"><table><thead><tr><th>Categoria</th><th>Gasto</th><th>% das saídas</th><th>Diferença anterior</th></tr></thead><tbody>{expenses.map(([name,value])=><tr key={name}><td><button className="linkbtn" aria-pressed={name===chosenCategory} onClick={()=>setCategory(name)}>{name}</button></td><td>{brl(value)}</td><td>{current.expense>0?pct(value/current.expense*100):"—"}</td><td>{hasBefore?brl(value-(oldExpenses.get(name)??0)):"—"}</td></tr>)}</tbody></table></div>
          <p className="helper"><strong>{chosenCategory}:</strong> {tips[chosenCategory] ?? "Revise os valores, quantidades e fornecedores desta categoria."}</p>
          <EntryTable entries={sortEntries(current.done.filter(e=>e.type==="Saída"&&e.category===chosenCategory)).reverse()} open={openEntry}/>
          <div style={{marginTop:16}}>
            <h3>Simular redução de gastos</h3>
            <label style={{display:"grid",gap:8}}>Redução hipotética em {chosenCategory}: {savingRate}%<input type="range" min={0} max={50} step={5} value={savingRate} onChange={e=>setSavingRate(Number(e.target.value))}/></label>
            <div className="form-grid" style={{marginTop:12}}><div><small>Economia hipotética</small><h3>{brl(estimatedSaving)}</h3></div><div><small>Saldo do período simulado</small><h3>{brl(current.net+estimatedSaving)}</h3></div></div>
            <p className="helper">Hipótese mantendo as receitas e demais despesas iguais. Não é economia garantida e não altera nenhum lançamento.</p>
          </div>
        </> : <p className="helper">Nenhuma despesa concluída para analisar neste período.</p>}
      </section>
      <section className="box">
        <div className="widget-head"><div><h3>Desempenho das categorias de receita</h3><p>Valores recebidos, não quantidade de copos ou margem por produto.</p></div></div>
        {revenues.length ? <div className="table-scroll"><table><thead><tr><th>Categoria</th><th>Recebido</th><th>% das entradas</th></tr></thead><tbody>{revenues.map(([name,value])=><tr key={name}><td><button className="linkbtn" onClick={()=>onCategory(name,"Entrada")}>{name}</button></td><td>{brl(value)}</td><td>{current.income>0?pct(value/current.income*100):"—"}</td></tr>)}</tbody></table></div> : <p className="helper">Nenhuma entrada concluída.</p>}
      </section>
    </div>
  );
}
