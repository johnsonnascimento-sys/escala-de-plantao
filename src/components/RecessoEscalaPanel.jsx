import { Shuffle, Trash2, Users, Filter, CalendarDays, Table2, Grid2X2, PencilLine, Check, Download } from "lucide-react";
import { useRef, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getServerRecessoStats, getServerRecessoSubstitutionCounts, canAssignServerOnDate, drawRecessoDay, clearRecessoDraws, drawRecessoSubstitutions, clearRecessoSubstitutionProposals, getRecessoDates, getRecessoShiftCandidates, editRecessoShift, getRecessoSubstitutionCandidates, editRecessoSubstitution, isRecessoRoleCoveredByHolder } from "../lib/recesso";

const WEEKDAYS_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const getWeekday = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  return WEEKDAYS_PT[d.getDay()];
};

const RecessoEntry = ({ entry, dateIso, editing, candidates, onChangeServer, onRemove, onHoursChange, maxHours, highlighted }) => (
  <div className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 ${highlighted ? "bg-cyan-50 border-cyan-300 ring-1 ring-cyan-200" : "bg-slate-50 border-slate-100"}`}>
    <div className="flex items-center gap-2">
      {editing ? (
        <select value={entry.servidor} onChange={(event) => onChangeServer(dateIso, entry.servidor, event.target.value, entry.horas ?? maxHours)}
          aria-label={`Servidor de plantão em ${dateIso}`} className="min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700">
          {[...new Set([entry.servidor, ...candidates])].map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      ) : <span className="text-sm font-bold text-slate-700">{entry.servidor}</span>}
      {editing ? (
        <label className="flex items-center gap-1 text-xs text-slate-500">
          <input
            type="number"
            min="1"
            max={maxHours}
            value={entry.horas ?? maxHours}
            onChange={(event) => onHoursChange(dateIso, entry.servidor, event.target.value)}
            className="w-14 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-center text-xs font-bold text-slate-700"
            aria-label={`Horas de ${entry.servidor} em ${dateIso}`}
          />
          h
        </label>
      ) : (
        <span className="text-xs text-slate-500">{entry.horas ?? maxHours}h</span>
      )}
    </div>
    {editing && (
      <button
        onClick={() => onRemove(dateIso, entry.servidor)}
        className="text-rose-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors"
        aria-label={`Remover ${entry.servidor} de ${dateIso}`}
      >
        <Trash2 size={13} />
      </button>
    )}
  </div>
);

const RecessoEscalaPanel = ({ config, onChange, canEdit, servidoresGlobais = [] }) => {
  const plantaoTableRef = useRef(null);
  const matrixTableRef = useRef(null);
  const substitutionTableRef = useRef(null);
  const [selectedServer, setSelectedServer] = useState("Todos");
  const [viewMode, setViewMode] = useState("calendario");
  const [substitutionMessage, setSubstitutionMessage] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [editMessage, setEditMessage] = useState("");
  const editing = canEdit && editMode;
  const dates = getRecessoDates(config.startYear);
  const stats = getServerRecessoStats(config);
  const substitutionRoles = config.cargosSubstituicao || [];
  const substitutionsByServer = getServerRecessoSubstitutionCounts(config);
  const activeServerFilter = !editing && config.aptos.includes(selectedServer) ? selectedServer : "Todos";

  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const workbook = XLSX.utils.book_new();
    const sections = viewMode === "matriz"
      ? [[matrixTableRef.current, "Matriz"]]
      : [[plantaoTableRef.current, "Plantões"], [substitutionTableRef.current, "Substituições"]];
    sections.forEach(([table, name]) => {
      const rows = Array.from(table.rows, (row) => Array.from(row.cells, (cell) =>
        cell.querySelector("ul")
          ? Array.from(cell.querySelectorAll("li"), (item) => item.textContent.trim()).join("\n")
          : cell.textContent.trim(),
      ));
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet["!cols"] = rows[0].map((heading, index) => ({
        wch: Math.min(60, Math.max(14, heading.length + 2, ...rows.slice(1).map((row) => (row[index] || "").length + 2))),
      }));
      XLSX.utils.book_append_sheet(workbook, sheet, name);
    });
    XLSX.writeFile(workbook, `recesso-${config.startYear}-${Number(config.startYear) + 1}-${viewMode}.xlsx`);
  };

  const exportPdf = () => {
    const isMatrix = viewMode === "matriz";
    const period = `${config.startYear}/${Number(config.startYear) + 1}`;
    const title = isMatrix ? "Matriz do recesso" : "Tabela do recesso";
    const sections = isMatrix
      ? [[matrixTableRef.current, "Plantões e cobertura de cargos por dia"]]
      : [[plantaoTableRef.current, "Plantões por servidor"], [substitutionTableRef.current, "Substituições"]];
    const doc = new jsPDF("l", "mm", "a4");

    sections.forEach(([table, heading], index) => {
      if (index > 0) doc.addPage();
      doc.setFontSize(15);
      doc.text(`${title} ${period}`, 14, 15);
      doc.setFontSize(11);
      doc.text(heading, 14, 22);
      doc.text(`Servidor: ${activeServerFilter}`, 14, 28);
      const body = Array.from(table.tBodies[0].rows, (row) =>
        Array.from(row.cells, (cell) => ({
          content: cell.querySelector("ul")
            ? Array.from(cell.querySelectorAll("li"), (item) => item.textContent.trim()).join("\n")
            : cell.textContent.trim(),
          colSpan: cell.colSpan,
          styles: cell.querySelector("strong") && !cell.querySelector("ul") ? { fontStyle: "bold" } : {},
        })),
      );
      autoTable(doc, {
        head: [Array.from(table.tHead.rows[0].cells, (cell) => cell.textContent.trim())],
        body,
        startY: 33,
        theme: "grid",
        styles: { fontSize: 9, overflow: "linebreak" },
        rowPageBreak: "avoid",
      });
    });

    doc.save(`recesso-${period.replace("/", "-")}-${viewMode}.pdf`);
  };

  const changeShift = (dateIso, previousName, nextName, hours) => {
    if (!editing) return;
    const result = editRecessoShift(config, dateIso, previousName, nextName, hours);
    if (result.error) { setEditMessage(result.error); return; }
    if (result.removedSubstitutions && !window.confirm("A alteração removerá também a substituição vinculada ao servidor neste dia. Continuar?")) return;
    onChange(result.config);
    setEditMessage(result.removedSubstitutions ? "Plantão atualizado. Se necessário, escolha um novo substituto para o cargo." : "");
  };

  const removeEntry = (dateIso, nome) => changeShift(dateIso, nome, "", config.horasLimiteDia);
  const updateEntryHours = (dateIso, nome, rawHours) => {
    if (rawHours === "") return;
    changeShift(dateIso, nome, nome, Number(rawHours));
  };
  const addShift = (dateIso, nome) => {
    if (!nome) return;
    const used = dateIso.slice(5, 7) === "12" ? stats[nome]?.horasDezembro : stats[nome]?.horasJaneiro;
    changeShift(dateIso, "", nome, Math.min(config.horasLimiteDia, config.horasLimiteMes - (used || 0)));
  };
  const changeSubstitution = (dateIso, cargoId, nome) => {
    if (!editing) return;
    const result = editRecessoSubstitution(config, dateIso, cargoId, nome);
    if (result.error) { setEditMessage(result.error); return; }
    onChange(result.config);
    setEditMessage("");
  };

  const renderSubstitutionSelect = (dateIso, role, replacement) => {
    const current = replacement?.servidor || "";
    const candidates = getRecessoSubstitutionCandidates(config, dateIso, role.id);
    const options = [...new Set([...(current ? [current] : []), ...candidates])];
    return (
      <select value={current} onChange={(event) => changeSubstitution(dateIso, role.id, event.target.value)}
        aria-label={`${role.nome} em ${dateIso}`}
        className="w-full min-w-[120px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700">
        <option value="">— Sem substituto —</option>
        {options.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
    );
  };

  const handleDayDraw = (dateIso) => {
    const result = drawRecessoDay(config, dateIso);
    onChange(result.config);
  };

  const handleDrawAll = () => {
    let current = config;
    for (const { data } of dates) {
      current = drawRecessoDay(current, data).config;
    }
    onChange(current);
  };

  const handleClearDraws = () => {
    onChange(clearRecessoDraws(config));
  };

  const handleDrawSubstitutions = () => {
    const result = drawRecessoSubstitutions(config);
    onChange(result.config);
    setSubstitutionMessage(
      `${result.total} proposta(s) sorteada(s).${result.unfilled ? ` ${result.unfilled} cargo(s)/dia sem candidato elegível presente.` : ""}`,
    );
  };

  const handleClearSubstitutionProposals = () => {
    onChange(clearRecessoSubstitutionProposals(config));
    setSubstitutionMessage("Propostas de substituição removidas.");
  };

  const scheduleDays = dates.map((day) => ({
    ...day,
    shifts: config.escalaPorDia?.[day.data] || [],
    substitutions: config.substituicoesPorDia?.[day.data] || [],
  }));
  const visibleDays = scheduleDays.filter(({ shifts }) =>
    activeServerFilter === "Todos" || shifts.some((entry) => entry.servidor === activeServerFilter),
  );
  const matrixDays = scheduleDays.filter(({ shifts, substitutions }) =>
    activeServerFilter === "Todos"
    || shifts.some((entry) => entry.servidor === activeServerFilter)
    || substitutionRoles.some((role) =>
      substitutions.find((entry) => entry.cargoId === role.id)?.servidor === activeServerFilter,
    ),
  );
  const renderMatrixName = (name) =>
    name === activeServerFilter && activeServerFilter !== "Todos" ? <strong>{name}</strong> : name;
  const dec = visibleDays.filter((d) => d.data.includes("-12-"));
  const jan = visibleDays.filter((d) => d.data.includes("-01-"));
  const serverByName = new Map(servidoresGlobais.map((server) => [server.nome, server]));

  const tableRows = new Map();
  for (const { data } of dates) {
    for (const entry of config.escalaPorDia?.[data] || []) {
      if (activeServerFilter !== "Todos" && entry.servidor !== activeServerFilter) continue;
      const row = tableRows.get(entry.servidor) || { nome: entry.servidor, datesByMonth: new Map(), horas: 0 };
      const monthKey = data.slice(0, 7);
      row.datesByMonth.set(monthKey, [...(row.datesByMonth.get(monthKey) || []), Number(data.slice(8, 10))]);
      row.horas += entry.horas ?? config.horasLimiteDia;
      tableRows.set(entry.servidor, row);
    }
  }

  const formatTablePeriod = (row) => [...row.datesByMonth.entries()].map(([monthKey, days]) => {
    const [year, month] = monthKey.split("-");
    const monthName = month === "12" ? "dez" : "jan";
    return `${[...new Set(days)].sort((a, b) => a - b).map((day) => String(day).padStart(2, "0")).join(", ")} ${monthName}/${year.slice(-2)}`;
  }).join("; ");

  const renderMonth = (monthDates, monthLabel) => (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200">
        <h4 className="text-xs font-black uppercase tracking-widest text-slate-500">{monthLabel}</h4>
      </div>
      <div className="divide-y divide-slate-100">
        {monthDates.map(({ data, shortLabel, weekday, shifts: entries, substitutions }) => {
          const filled = entries.length;
          const capacity = config.servidoresPorDia;
          const isFull = filled >= capacity;
          const eligibles = (config.aptos || []).filter(
            (nome) => canAssignServerOnDate(config, nome, data).ok,
          );

          return (
            <div key={data} className="p-4 flex flex-col md:flex-row md:items-start gap-3">
              {/* Dia */}
              <div className="flex-shrink-0 w-20">
                <p className="text-sm font-black text-slate-800">{shortLabel}</p>
                <p className="text-xs text-slate-400">{weekday ?? getWeekday(data)}</p>
                <p className={`text-[10px] font-bold mt-1 ${isFull ? "text-emerald-600" : "text-amber-600"}`}>
                  {filled}/{capacity}
                </p>
              </div>

              {/* Entradas */}
              <div className="flex-1 space-y-1.5">
                {entries.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Nenhum servidor escalado.</p>
                ) : (
                  entries.map((entry) => (
                    <RecessoEntry
                      key={entry.servidor}
                      entry={entry}
                      dateIso={data}
                      editing={editing}
                      candidates={editing ? getRecessoShiftCandidates(config, data, entry.servidor, entry.horas ?? config.horasLimiteDia) : []}
                      onChangeServer={changeShift}
                      onRemove={removeEntry}
                      onHoursChange={updateEntryHours}
                      maxHours={config.horasLimiteDia}
                      highlighted={entry.servidor === activeServerFilter && activeServerFilter !== "Todos"}
                    />
                  ))
                )}
                {(editing || substitutions.length > 0) && (
                  <div className="space-y-2 border-l-2 border-cyan-300 pl-3 pt-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-cyan-700">Substituições</p>
                    {editing ? substitutionRoles.map((role) => (
                      <label key={role.id} className="grid gap-1 text-xs text-slate-600 sm:grid-cols-[1fr_1fr] sm:items-center">
                        <span className="font-bold">{role.nome}</span>
                        {renderSubstitutionSelect(data, role, substitutions.find((entry) => entry.cargoId === role.id))}
                      </label>
                    )) : substitutions.map((item) => (
                      <p key={item.cargoId} className="text-xs text-slate-600">
                        <span className="font-bold">{item.cargo}:</span> {item.servidor}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Ações */}
              {canEdit && !isFull && (
                <div className="flex-shrink-0 flex gap-2 flex-wrap">
                  {editing && (
                    <select value="" onChange={(event) => addShift(data, event.target.value)}
                      aria-label={`Adicionar servidor em ${data}`}
                      className="text-xs border border-slate-200 rounded-xl px-2 py-1.5 text-slate-600 bg-white max-w-[180px]">
                      <option value="" disabled>+ Adicionar servidor</option>
                      {getRecessoShiftCandidates(config, data, "", 1).map((nome) => <option key={nome} value={nome}>{nome}</option>)}
                    </select>
                  )}

                  {/* Sortear dia */}
                  {eligibles.length > 0 && (
                    <button
                      onClick={() => handleDayDraw(data)}
                      className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-100 text-amber-700 border border-amber-200 hover:bg-amber-200 transition-colors"
                    >
                      <Shuffle size={12} /> Sortear
                    </button>
                  )}
                </div>
              )}
            </div>
          );
          })}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Filter size={16} className="flex-shrink-0 text-slate-400" />
            <button
              onClick={() => setSelectedServer("Todos")}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${activeServerFilter === "Todos" ? "bg-cyan-600 text-white shadow-md" : "bg-slate-50 text-slate-500 hover:bg-slate-100"}`}
            >
              TODOS
            </button>
            {config.aptos.map((nome) => (
            <button
              key={nome}
              onClick={() => setSelectedServer(nome)}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${activeServerFilter === nome ? "bg-cyan-600 text-white shadow-md" : "bg-slate-50 text-slate-500 hover:bg-slate-100"}`}
            >
              {nome}
            </button>
          ))}
          </div>
          <div className="flex self-end flex-shrink-0 items-center gap-1 rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setViewMode("calendario")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${viewMode === "calendario" ? "bg-white text-cyan-700 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
            >
              <CalendarDays size={14} /> Calendário
            </button>
            <button
              onClick={() => setViewMode("tabela")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${viewMode === "tabela" ? "bg-white text-cyan-700 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
            >
              <Table2 size={14} /> Tabela
            </button>
            <button
              onClick={() => setViewMode("matriz")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${viewMode === "matriz" ? "bg-white text-cyan-700 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
            >
              <Grid2X2 size={14} /> Matriz
            </button>
          </div>
          {viewMode !== "calendario" && !editing && (
            <div className="flex flex-wrap gap-2 self-end">
            <button type="button" onClick={exportPdf}
              className="inline-flex self-end items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              <Download size={14} /> Exportar PDF
            </button>
            <button type="button" onClick={exportExcel}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50">
              <Download size={14} /> Exportar Excel
            </button>
            </div>
          )}
        </div>
      </div>

      {/* Ações globais */}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <button type="button" onClick={() => {
            if (!editMode) { setSelectedServer("Todos"); if (viewMode === "tabela") setViewMode("calendario"); }
            setEditMode(!editMode);
            setEditMessage("");
          }} className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-white">
            {editing ? <Check size={16} /> : <PencilLine size={16} />}
            {editing ? "Concluir edição" : "Editar escala"}
          </button>
          {editing && <p className="text-xs text-slate-500">Altere os servidores, as horas e as substituições no calendário ou na matriz. As alterações são salvas ao selecionar.</p>}
          {editing && editMessage && <p role="alert" className="text-xs font-semibold text-amber-700">{editMessage}</p>}
        </div>
      )}
      {canEdit && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex flex-wrap gap-3 items-center">
          <button
            onClick={handleDrawAll}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold transition-colors shadow-sm shadow-amber-200"
          >
            <Shuffle size={16} /> Sortear todos os dias
          </button>
          <button
            onClick={handleClearDraws}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-sm font-bold transition-colors"
          >
            <Trash2 size={16} /> Limpar sorteios
          </button>
          <p className="text-xs text-slate-400 ml-auto">
            O sorteio de plantão equilibra as horas trabalhadas. O sorteio de substituição equilibra a quantidade de substituições, separadamente.
          </p>
        </div>
      )}

      {canEdit && (
        <div className="rounded-3xl border border-cyan-200 bg-cyan-50/70 p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleDrawSubstitutions}
              className="inline-flex items-center gap-2 rounded-2xl bg-cyan-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-cyan-800"
            >
              <Shuffle size={16} /> Sortear substituições
            </button>
            <button
              onClick={handleClearSubstitutionProposals}
              className="inline-flex items-center gap-2 rounded-2xl border border-cyan-300 bg-white px-4 py-2.5 text-sm font-bold text-cyan-800 hover:bg-cyan-100"
            >
              <Trash2 size={15} /> Limpar propostas
            </button>
            <p className="text-xs text-cyan-900">Se o titular não estiver na escala do dia ou estiver substituindo um cargo superior, a cobertura será sorteada entre os servidores presentes e elegíveis.</p>
          </div>
          {substitutionMessage && <p className="mt-3 text-xs font-semibold text-cyan-900">{substitutionMessage}</p>}
        </div>
      )}

      {/* Resumo de horas por servidor */}
      {viewMode === "calendario" && Object.keys(stats).length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <Users size={16} className="text-cyan-600" />
            <h4 className="text-sm font-black text-slate-700 uppercase tracking-wider">Resumo por servidor</h4>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            {Object.values(stats).filter((s) => activeServerFilter === "Todos" || s.nome === activeServerFilter).map((s) => (
              <div key={s.nome} className="rounded-2xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs">
                <p className="font-black text-slate-700 truncate">{s.nome}</p>
                <p className="text-slate-500 mt-0.5">
                  {s.diasTotal} dia(s) · {s.horasTotal}h reais de plantão
                </p>
                <p className="text-slate-400">
                  Dez: {s.horasDezembro}h · Jan: {s.horasJaneiro}h
                </p>
                <p className="text-cyan-700 font-semibold mt-1">
                  Substituições: {substitutionsByServer[s.nome] || 0}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {viewMode === "calendario" && renderMonth(dec, `Dezembro ${config.startYear}`)}
      {viewMode === "calendario" && renderMonth(jan, `Janeiro ${config.startYear + 1}`)}
      {viewMode === "tabela" && (
        <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table ref={plantaoTableRef} className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Servidor</th>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Cargo efetivo / cargo em comissão / função comissionada</th>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Período</th>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Nº de horas extras no período</th>
                </tr>
              </thead>
              <tbody>
                {[...tableRows.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")).map((row) => (
                  <tr key={row.nome} className="align-top text-slate-800">
                    <td className="border border-slate-300 px-3 py-3 font-semibold">{row.nome}</td>
                    <td className="border border-slate-300 px-3 py-3">{serverByName.get(row.nome)?.cargo || "Cargo não informado"}</td>
                    <td className="border border-slate-300 px-3 py-3">{formatTablePeriod(row)}</td>
                    <td className="border border-slate-300 px-3 py-3 font-semibold">{row.horas} horas</td>
                  </tr>
                ))}
                {tableRows.size === 0 && (
                  <tr>
                    <td colSpan={4} className="border border-slate-300 px-3 py-8 text-center text-slate-500">
                      Nenhum servidor escalado para o filtro selecionado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {viewMode === "matriz" && (
        <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h4 className="text-sm font-black uppercase tracking-wider text-slate-700">Plantões e cobertura de cargos por dia</h4>
          </div>
          <div className="overflow-x-auto">
            <table ref={matrixTableRef} className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="sticky left-0 z-10 border border-slate-300 bg-slate-100 px-3 py-3 font-bold">Data</th>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Plantão</th>
                  {substitutionRoles.map((role) => (
                    <th key={role.id} className="border border-slate-300 px-3 py-3 font-bold">
                      {role.nome}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrixDays.map(({ data, label, shifts, substitutions }) => {
                  const staffOnDuty = new Set(shifts.map((entry) => entry.servidor));
                  return (
                    <tr key={data} className="odd:bg-white even:bg-slate-50">
                      <th className="sticky left-0 border border-slate-300 bg-inherit px-3 py-2 font-semibold whitespace-nowrap">{label}</th>
                      <td className="border border-slate-300 px-3 py-2 text-xs text-slate-600">
                        {shifts.length ? (
                          <ul className="space-y-1">
                            {shifts.map((entry) => (
                              <li key={entry.servidor}>{renderMatrixName(entry.servidor)}</li>
                            ))}
                          </ul>
                        ) : "—"}
                      </td>
                      {substitutionRoles.map((role) => {
                        const replacement = substitutions.find((entry) => entry.cargoId === role.id);
                        const holderCovers = !replacement && isRecessoRoleCoveredByHolder(role, staffOnDuty, substitutions, substitutionRoles);
                        const name = replacement?.servidor || (holderCovers ? role.titular : "—");
                        return (
                          <td key={role.id} className="border border-slate-300 px-3 py-2 text-center">
                            {editing ? renderSubstitutionSelect(data, role, replacement) : (
                              <span className="text-xs text-slate-600">
                                {renderMatrixName(name)}{holderCovers && " (titular)"}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {activeServerFilter !== "Todos" && <p className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">Exibindo os dias em que {activeServerFilter} aparece na matriz.</p>}
        </div>
      )}
      {viewMode === "tabela" && (
        <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h4 className="text-sm font-black uppercase tracking-wider text-slate-700">Substituições</h4>
          </div>
          <div className="overflow-x-auto">
            <table ref={substitutionTableRef} className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Data</th>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Cargo</th>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Titular</th>
                  <th className="border border-slate-300 px-3 py-3 font-bold">Substituto</th>
                </tr>
              </thead>
              <tbody>
                {dates.flatMap(({ data, label }) => (config.substituicoesPorDia?.[data] || [])
                  .filter((entry) => activeServerFilter === "Todos" || entry.servidor === activeServerFilter)
                  .map((entry) => (
                    <tr key={`${data}-${entry.cargoId}`}>
                      <td className="border border-slate-300 px-3 py-2">{label}</td>
                      <td className="border border-slate-300 px-3 py-2">{entry.cargo}</td>
                      <td className="border border-slate-300 px-3 py-2">{entry.titular}</td>
                      <td className="border border-slate-300 px-3 py-2 font-semibold">{entry.servidor}</td>
                    </tr>
                  )))
                }
                {!dates.some(({ data }) => (config.substituicoesPorDia?.[data] || []).some((entry) => activeServerFilter === "Todos" || entry.servidor === activeServerFilter)) && (
                  <tr>
                    <td colSpan={4} className="border border-slate-300 px-3 py-8 text-center text-slate-500">Nenhuma substituição para o filtro selecionado.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {activeServerFilter !== "Todos" && (viewMode === "matriz" ? matrixDays.length === 0 : visibleDays.length === 0) && (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {activeServerFilter} ainda não está escalado neste recesso.
        </div>
      )}
    </div>
  );
};

export default RecessoEscalaPanel;
