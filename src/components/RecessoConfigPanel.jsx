import { Settings2, Users, Clock, CalendarOff, BriefcaseBusiness, Scale, RotateCcw } from "lucide-react";
import { DEFAULT_RECESSO_SUBSTITUTION_ROLES } from "../lib/recesso";

const RecessoConfigPanel = ({ config, servidoresGlobais, onChange, canEdit }) => {
  const handleInt = (field, value, min, max) => {
    const parsed = Math.min(max, Math.max(min, Number.parseInt(value, 10) || min));
    onChange({ ...config, [field]: parsed });
  };

  const toggleApto = (nome) => {
    const aptos = config.aptos.includes(nome)
      ? config.aptos.filter((n) => n !== nome)
      : [...config.aptos, nome];
    onChange({ ...config, aptos });
  };

  const toggleIndisponivel = (servidorNome, dateIso) => {
    const atual = config.indisponiveisPorServidor?.[servidorNome] || [];
    const nextDates = atual.includes(dateIso)
      ? atual.filter((d) => d !== dateIso)
      : [...atual, dateIso].sort();
    onChange({
      ...config,
      indisponiveisPorServidor: {
        ...(config.indisponiveisPorServidor || {}),
        [servidorNome]: nextDates,
      },
    });
  };

  const updateSubstitutionRole = (roleId, updater) => {
    const cargosSubstituicao = (config.cargosSubstituicao || []).map((role) =>
      role.id === roleId ? updater(role) : role,
    );
    onChange({ ...config, cargosSubstituicao });
  };

  const resetSubstitutionWeights = () => {
    const defaultsById = new Map(DEFAULT_RECESSO_SUBSTITUTION_ROLES.map((role) => [role.id, role.pesoEquilibrio]));
    onChange({
      ...config,
      cargosSubstituicao: (config.cargosSubstituicao || []).map((role) => ({
        ...role,
        pesoEquilibrio: defaultsById.get(role.id) ?? role.pesoEquilibrio,
      })),
    });
  };

  const recessoDates = (() => {
    const year = config.startYear;
    const nextYear = year + 1;
    const dates = [];
    for (let d = 20; d <= 31; d++) {
      const iso = `${year}-12-${String(d).padStart(2, "0")}`;
      dates.push({ iso, label: `${String(d).padStart(2, "0")}/12` });
    }
    for (let d = 1; d <= 6; d++) {
      const iso = `${nextYear}-01-${String(d).padStart(2, "0")}`;
      dates.push({ iso, label: `${String(d).padStart(2, "0")}/01` });
    }
    return dates;
  })();

  const servidoresList = (servidoresGlobais || []).filter((s) => s.active !== false);

  return (
    <div className="space-y-6">
      {/* Limites gerais */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <Settings2 size={18} className="text-cyan-600" />
          <h3 className="text-lg font-black text-slate-800">Configurações do Recesso</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Servidores por dia
            </label>
            <input
              type="number"
              min="1"
              max="10"
              disabled={!canEdit}
              value={config.servidoresPorDia}
              onChange={(e) => handleInt("servidoresPorDia", e.target.value, 1, 10)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Horas limite/dia
            </label>
            <input
              type="number"
              min="1"
              max="24"
              disabled={!canEdit}
              value={config.horasLimiteDia}
              onChange={(e) => handleInt("horasLimiteDia", e.target.value, 1, 24)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Horas limite/mês
            </label>
            <input
              type="number"
              min="1"
              max="300"
              disabled={!canEdit}
              value={config.horasLimiteMes}
              onChange={(e) => handleInt("horasLimiteMes", e.target.value, 1, 300)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-50"
            />
          </div>
        </div>
      </div>

      {/* Servidores aptos */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <Users size={18} className="text-cyan-600" />
          <h3 className="text-lg font-black text-slate-800">Servidores aptos a trabalhar no recesso</h3>
        </div>
        {servidoresList.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhum servidor cadastrado.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {servidoresList.map((s) => (
              <label
                key={s.nome}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 cursor-pointer transition-colors ${
                  config.aptos.includes(s.nome)
                    ? "border-cyan-400 bg-cyan-50"
                    : "border-slate-200 hover:bg-slate-50"
                } ${!canEdit ? "cursor-not-allowed opacity-60" : ""}`}
              >
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={config.aptos.includes(s.nome)}
                  onChange={() => toggleApto(s.nome)}
                  className="accent-cyan-600"
                />
                <span className="text-sm font-bold text-slate-800">{s.nome}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Indisponibilidades por servidor */}
      {config.aptos.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <CalendarOff size={18} className="text-rose-500" />
            <h3 className="text-lg font-black text-slate-800">Dias que cada servidor NÃO pode trabalhar</h3>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Marque os dias em que o servidor está indisponível. Dias marcados serão ignorados no sorteio.
          </p>
          <div className="space-y-5">
            {config.aptos.map((nome) => {
              const indisponiveis = config.indisponiveisPorServidor?.[nome] || [];
              return (
                <div key={nome}>
                  <p className="text-xs font-black uppercase tracking-wider text-slate-600 mb-2">{nome}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {recessoDates.map(({ iso, label }) => {
                      const isBlocked = indisponiveis.includes(iso);
                      return (
                        <button
                          key={iso}
                          disabled={!canEdit}
                          onClick={() => toggleIndisponivel(nome, iso)}
                          className={`text-xs font-bold px-2 py-1 rounded-lg border transition-colors ${
                            isBlocked
                              ? "bg-rose-100 border-rose-400 text-rose-700"
                              : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                          } disabled:cursor-not-allowed disabled:opacity-50`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Substituições de cargos */}
      <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BriefcaseBusiness size={18} className="text-cyan-600" />
            <div>
              <h3 className="text-lg font-black text-slate-800">Substituições de cargos</h3>
              <p className="mt-1 text-xs text-slate-500">O sistema gera uma proposta depois da escala diária. A designação formal é feita em seguida.</p>
            </div>
          </div>
          <button type="button" disabled={!canEdit} onClick={resetSubstitutionWeights} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
            <RotateCcw size={14} /> Restaurar pesos padrão
          </button>
        </div>

        {(config.cargosSubstituicao || []).map((role) => (
          <section key={role.id} className="space-y-4 rounded-2xl border border-slate-200 p-4">
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_180px]">
              <label className="text-xs font-bold text-slate-600">
                Cargo
                <input value={role.nome} readOnly className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700" />
              </label>
              <label className="text-xs font-bold text-slate-600">
                Titular
                <select
                  value={role.titular}
                  disabled={!canEdit}
                  onChange={(event) => updateSubstitutionRole(role.id, (current) => ({
                    ...current,
                    titular: event.target.value,
                    elegiveis: current.elegiveis.filter((name) => name !== event.target.value),
                  }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:bg-slate-50"
                >
                  <option value="" disabled>Selecione uma pessoa cadastrada</option>
                  {(servidoresGlobais || []).map((server) => (
                    <option key={server.nome} value={server.nome}>
                      {server.nome}{server.active === false && server.nome !== "BRUNO BRUMAN" ? " (inativo)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold text-slate-600">
                Peso de equilíbrio
                <input
                  type="text"
                  inputMode="decimal"
                  min="0,01"
                  max="100"
                  value={String(role.pesoEquilibrio).replace(".", ",")}
                  disabled={!canEdit}
                  onChange={(event) => {
                    const value = event.target.value.replace(/[^\d.,]/g, "").replace(/(,|\.)(?=.*[,.])/g, "");
                    updateSubstitutionRole(role.id, (current) => ({ ...current, pesoEquilibrio: value === "" || value === "," || value === "." ? current.pesoEquilibrio : value.replace(",", ".") }));
                  }}
                  onBlur={() => updateSubstitutionRole(role.id, (current) => {
                    const parsed = Number(String(current.pesoEquilibrio).replace(",", "."));
                    const normalized = Number.isFinite(parsed) ? Math.round(Math.min(100, Math.max(0.01, parsed)) * 100) / 100 : 1;
                    return { ...current, pesoEquilibrio: normalized };
                  })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:bg-slate-50"
                />
              </label>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-cyan-50 px-3 py-2 text-xs text-cyan-900">
              <Scale size={14} />
              {role.exigeDireito ? "Exige bacharelado em Direito; marque apenas servidores que atendam ao requisito." : "Elegibilidade configurável conforme os requisitos do cargo."}
            </div>

            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              A ausência será inferida pela escala sorteada: quando o titular não estiver entre os servidores escalados no dia, o sistema proporá um substituto presente e elegível.
            </p>

            <div>
              <p className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500">Servidores elegíveis</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {servidoresList.filter((server) => config.aptos.includes(server.nome) && server.nome !== role.titular).map((server) => {
                  const checked = (role.elegiveis || []).includes(server.nome);
                  return (
                    <label key={server.nome} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${checked ? "border-cyan-300 bg-cyan-50" : "border-slate-200"} ${!canEdit ? "opacity-60" : "cursor-pointer"}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canEdit}
                        onChange={() => updateSubstitutionRole(role.id, (current) => ({
                          ...current,
                          elegiveis: checked ? current.elegiveis.filter((name) => name !== server.nome) : [...current.elegiveis, server.nome],
                        }))}
                        className="accent-cyan-600"
                      />
                      <span className="font-semibold text-slate-700">{server.nome}</span>
                    </label>
                  );
                })}
              </div>
              {role.elegiveis.length === 0 && <p className="mt-2 text-xs font-semibold text-amber-700">Selecione quem pode substituir este cargo antes de sortear.</p>}
            </div>
          </section>
        ))}
        <p className="text-xs text-slate-500">O peso é proporcional ao valor da substituição. Padrões: Diretoria 4,71; Assessoria Jurídica 3,36; Setor Administrativo 1,00. O sorteio distribui as propostas pelo total ponderado de cada servidor.</p>
      </div>
    </div>
  );
};

export default RecessoConfigPanel;
