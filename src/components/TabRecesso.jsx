import { useState } from "react";
import { PlusCircle, Trash2, Settings2, Calendar, BarChart3, AlertTriangle, ChevronDown } from "lucide-react";
import RecessoConfigPanel from "./RecessoConfigPanel";
import RecessoEscalaPanel from "./RecessoEscalaPanel";
import { createDefaultRecessoConfig, normalizeRecessoConfig, formatRecessoId, getServerRecessoStats } from "../lib/recesso";

const CURRENT_YEAR = new Date().getFullYear();

const TabRecesso = ({ recessos, onSave, servidoresGlobais, canEdit }) => {
  const recessoIds = Object.keys(recessos || {}).sort().reverse();

  // Seleciona o recesso mais recente por padrão
  const [activeRecessoId, setActiveRecessoId] = useState(
    () => recessoIds[0] || formatRecessoId(CURRENT_YEAR),
  );
  const [activeSection, setActiveSection] = useState("escala");
  const [newYearInput, setNewYearInput] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [addError, setAddError] = useState("");

  const activeConfig = recessos?.[activeRecessoId]
    ? normalizeRecessoConfig(recessos[activeRecessoId])
    : null;

  const handleChangeConfig = (nextConfig) => {
    if (!canEdit) return;
    const normalized = normalizeRecessoConfig(nextConfig);
    onSave({ ...recessos, [normalized.id]: normalized });
    setActiveRecessoId(normalized.id);
  };

  const handleAddRecesso = () => {
    setAddError("");
    const year = Number.parseInt(newYearInput, 10);
    if (!Number.isFinite(year) || year < 2020 || year > 2100) {
      setAddError("Informe um ano válido (ex: 2026).");
      return;
    }
    const id = formatRecessoId(year);
    if (recessos?.[id]) {
      setAddError(`O recesso ${id} já existe.`);
      return;
    }
    const created = createDefaultRecessoConfig(year, servidoresGlobais);
    onSave({ ...(recessos || {}), [id]: created });
    setActiveRecessoId(id);
    setShowAddForm(false);
    setNewYearInput("");
  };

  const handleDeleteRecesso = (id) => {
    if (!canEdit) return;
    if (!window.confirm(`Deseja excluir o recesso ${id}? Essa ação é irreversível.`)) return;
    const next = { ...(recessos || {}) };
    delete next[id];
    const remaining = Object.keys(next).sort().reverse();
    onSave(next);
    setActiveRecessoId(remaining[0] || "");
  };

  const stats = activeConfig ? getServerRecessoStats(activeConfig) : {};
  const totalDias = Object.values(stats).reduce((s, v) => s + v.diasTotal, 0);
  const totalVagas = activeConfig
    ? 18 * (activeConfig.servidoresPorDia || 1) // 12 dias em dez + 6 dias em jan
    : 0;

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-gradient-to-br from-cyan-600 to-teal-700 rounded-3xl p-6 text-white shadow-lg shadow-cyan-100">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-200 mb-1">Módulo</p>
        <h2 className="text-3xl font-black">Escala de Recesso</h2>
        <p className="text-sm text-cyan-100 mt-1">
          Período: 20/12 a 06/01 · Gestão independente por ano de recesso
        </p>
      </div>

      {/* Seletor de recesso + ações */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 flex-wrap flex-1">
          <label className="text-xs font-black uppercase tracking-wider text-slate-500">Recesso:</label>
          {recessoIds.length === 0 ? (
            <span className="text-sm text-slate-400 italic">Nenhum recesso cadastrado.</span>
          ) : (
            <div className="relative">
              <select
                value={activeRecessoId}
                onChange={(e) => setActiveRecessoId(e.target.value)}
                className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-400 pr-7 appearance-none bg-white"
              >
                {recessoIds.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          )}
        </div>

        {canEdit && (
          <div className="flex gap-2">
            {activeConfig && (
              <button
                onClick={() => handleDeleteRecesso(activeRecessoId)}
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
              >
                <Trash2 size={13} /> Excluir
              </button>
            )}
            <button
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-cyan-600 text-white hover:bg-cyan-700 transition-colors"
            >
              <PlusCircle size={13} /> Novo recesso
            </button>
          </div>
        )}
      </div>

      {/* Formulário para novo recesso */}
      {showAddForm && canEdit && (
        <div className="bg-cyan-50 border border-cyan-200 rounded-3xl p-5 space-y-3">
          <p className="text-sm font-black text-cyan-800">Criar novo recesso</p>
          <p className="text-xs text-cyan-600">Informe o ano de início (ex: 2027 cria o recesso 2027/2028).</p>
          <div className="flex gap-2">
            <input
              type="number"
              min="2020"
              max="2100"
              placeholder="2027"
              value={newYearInput}
              onChange={(e) => setNewYearInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddRecesso()}
              className="border border-cyan-300 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-400 w-32"
            />
            <button
              onClick={handleAddRecesso}
              className="px-4 py-2 rounded-xl bg-cyan-600 text-white text-sm font-bold hover:bg-cyan-700 transition-colors"
            >
              Criar
            </button>
            <button
              onClick={() => { setShowAddForm(false); setAddError(""); }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-500 text-sm font-bold hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
          </div>
          {addError && (
            <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 rounded-xl px-3 py-2 border border-rose-200">
              <AlertTriangle size={13} /> {addError}
            </div>
          )}
        </div>
      )}

      {!activeConfig && recessoIds.length === 0 && (
        <div className="rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-400">
          <Calendar size={36} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm font-bold">Nenhum recesso cadastrado.</p>
          <p className="text-xs mt-1">Clique em "Novo recesso" para começar.</p>
        </div>
      )}

      {activeConfig && (
        <>
          {/* Resumo rápido */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Recesso", value: activeConfig.id, color: "text-cyan-700" },
              { label: "Serv./dia", value: activeConfig.servidoresPorDia, color: "text-slate-700" },
              { label: "Vagas preenchidas", value: `${totalDias}/${totalVagas}`, color: totalDias >= totalVagas ? "text-emerald-600" : "text-amber-600" },
              { label: "Servidores aptos", value: activeConfig.aptos.length, color: "text-slate-700" },
            ].map(({ label, value, color }) => (
              <div key={label} className="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-sm">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                <p className={`text-xl font-black mt-0.5 ${color}`}>{value}</p>
              </div>
            ))}
          </div>

          {/* Sub-navegação */}
          <div className="flex gap-1 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-fit">
            <button
              onClick={() => setActiveSection("escala")}
              aria-pressed={activeSection === "escala"}
              className={`flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold transition-all ${
                activeSection === "escala"
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Calendar size={14} /> Escala
            </button>
            <button
              onClick={() => setActiveSection("config")}
              aria-pressed={activeSection === "config"}
              className={`flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold transition-all ${
                activeSection === "config"
                  ? "bg-cyan-600 text-white shadow-sm"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Settings2 size={14} /> Configurações
            </button>
          </div>

          {/* Conteúdo da seção ativa */}
          {activeSection === "config" && (
            <RecessoConfigPanel
              config={activeConfig}
              servidoresGlobais={servidoresGlobais}
              onChange={handleChangeConfig}
              canEdit={canEdit}
            />
          )}
          {activeSection === "escala" && (
            <RecessoEscalaPanel
              config={activeConfig}
              onChange={handleChangeConfig}
              canEdit={canEdit}
              servidoresGlobais={servidoresGlobais}
            />
          )}
        </>
      )}
    </div>
  );
};

export default TabRecesso;
