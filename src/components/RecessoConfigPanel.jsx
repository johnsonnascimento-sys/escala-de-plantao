import { Settings2, Users, Clock, CalendarOff } from "lucide-react";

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
    </div>
  );
};

export default RecessoConfigPanel;
