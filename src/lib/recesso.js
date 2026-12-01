const WEEKDAYS_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const DEFAULT_RECESSO_LIMITS = {
  servidoresPorDia: 2,
  horasLimiteDia: 5,
  horasLimiteMes: 30,
};

// Tabela vigente desde 01/07/2026: CJ na opção de 65%; FC integral.
export const RECESSO_REMUNERACOES = { FC1: 1312.57, FC2: 1526.19, FC3: 1776.07, FC4: 2498.33, CJ1: 7715.50, CJ2: 9528.82, CJ3: 10832.34, GAE: 3512.43 };
export const DEFAULT_RECESSO_BASES = {
  "ANDRE LUIS": "FC2", "BRUNO BRUMAN": "CJ1", "CLAUDIA MARIA": "FC2",
  "EMANUEL CORREA": "FC1", "JEFFERSON DONIZETI": "FC3", "JEFFERSON FARIA": "FC3",
  "JOHNSON TEIXEIRA": "FC4", "MARCO AURELIO": "GAE", "MARIA LUCIA": "FC2", "PAULA DAVERIO": "CJ3",
};
export const DEFAULT_RECESSO_SUBSTITUTION_ROLES = [
  { id: "diretoria-secretaria", nome: "Diretoria de Secretaria", titular: "PAULA DAVERIO", exigeDireito: true, nivel: "CJ3" },
  { id: "assessoria-juridica", nome: "Chefia da Assessoria Jurídica", titular: "BRUNO BRUMAN", exigeDireito: true, nivel: "CJ1" },
  { id: "setor-administrativo", nome: "Chefia do Setor Administrativo", titular: "JOHNSON TEIXEIRA", exigeDireito: false, nivel: "FC4" },
];
export const getRecessoBase = (config, nome) => {
  const nivel = config.basesSubstituicao?.[nome] ?? DEFAULT_RECESSO_BASES[nome];
  return nivel === "SEM" ? 0 : RECESSO_REMUNERACOES[nivel] ?? null;
};
export const getRecessoSubstitutionGain = (config, role, nome) => {
  const base = getRecessoBase(config, nome);
  const valor = RECESSO_REMUNERACOES[role?.nivel];
  return base === null || valor === undefined ? null : Math.round((valor - base) * 100) / 100;
};
// 1 ponto equivale à FC4 integral por um dia; não atribui pontos por vantagem inexistente.
export const getRecessoSubstitutionWeight = (config, role, nome) => {
  const diferenca = getRecessoSubstitutionGain(config, role, nome);
  return diferenca === null ? null : Math.max(0, diferenca) / RECESSO_REMUNERACOES.FC4;
};
export const getMissingRecessoBases = (config) => [...new Set((config.cargosSubstituicao || [])
  .flatMap((role) => role.elegiveis || []).filter((nome) => config.aptos.includes(nome) && getRecessoBase(config, nome) === null))];

export const formatRecessoId = (startYear) => `${startYear}/${startYear + 1}`;

export const parseRecessoStartYear = (recessoId) => {
  const match = String(recessoId || "").match(/^(\d{4})\/(\d{4})$/);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  return endYear === startYear + 1 ? startYear : null;
};

export const getRecessoDates = (startYear) => {
  const year = Number(startYear);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    return [];
  }

  const dates = [];
  // 20/12 a 31/12 do ano inicial
  for (let day = 20; day <= 31; day += 1) {
    const iso = `${year}-12-${String(day).padStart(2, "0")}`;
    const d = new Date(`${iso}T12:00:00`);
    dates.push({
      data: iso,
      label: `${String(day).padStart(2, "0")}/12/${year}`,
      shortLabel: `${String(day).padStart(2, "0")}/12`,
      weekday: WEEKDAYS_PT[d.getDay()],
      monthKey: `${year}-12`,
    });
  }

  // 01/01 a 06/01 do ano seguinte
  const nextYear = year + 1;
  for (let day = 1; day <= 6; day += 1) {
    const iso = `${nextYear}-01-${String(day).padStart(2, "0")}`;
    const d = new Date(`${iso}T12:00:00`);
    dates.push({
      data: iso,
      label: `${String(day).padStart(2, "0")}/01/${nextYear}`,
      shortLabel: `${String(day).padStart(2, "0")}/01`,
      weekday: WEEKDAYS_PT[d.getDay()],
      monthKey: `${nextYear}-01`,
    });
  }

  return dates;
};

// Cada dia escalado atribui quatro pontos, independentemente das horas.
export const getRecessoDayPoints = () => 4;
// Alias mantido para compatibilidade com consumidores anteriores.
export const getRecessoHourPoints = getRecessoDayPoints;

export const clampInt = (value, min, max, fallback) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

export const clampWeight = (value, min, max, fallback) => {
  const parsed = Number(String(value ?? "").replace(",", "."));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.round(Math.min(max, Math.max(min, parsed)) * 100) / 100;
};

export const createDefaultRecessoConfig = (startYear, servidores = []) => {
  const id = formatRecessoId(startYear);
  const aptos = (Array.isArray(servidores) ? servidores : [])
    .filter((s) => s && s.active !== false && s.nome)
    .map((s) => s.nome);
  const cargosSubstituicao = DEFAULT_RECESSO_SUBSTITUTION_ROLES.map((role) => ({
    ...role,
    elegiveis: role.id === "setor-administrativo" ? aptos.filter((name) => name !== role.titular) : [],
  }));

  return {
    id,
    startYear: Number(startYear),
    servidoresPorDia: DEFAULT_RECESSO_LIMITS.servidoresPorDia,
    horasLimiteDia: 9,
    horasLimiteMes: DEFAULT_RECESSO_LIMITS.horasLimiteMes,
    aptos,
    // { [servidorNome]: string[] (lista de datas ISO em que NÃO pode trabalhar) }
    indisponiveisPorServidor: {},
    // { [dataISO]: Array<{ servidor: string, tipo: "fixa" | "sorteio" }> }
    escalaPorDia: {},
    cargosSubstituicao,
    basesSubstituicao: { ...DEFAULT_RECESSO_BASES },
    substituicoesPorDia: {},
  };
};

export const normalizeRecessoConfig = (raw, fallbackStartYear = 2026) => {
  const parsedYear = parseRecessoStartYear(raw?.id) ?? (Number.isInteger(Number(raw?.startYear)) ? Number(raw.startYear) : fallbackStartYear);
  const id = formatRecessoId(parsedYear);
  const aptos = Array.isArray(raw?.aptos) ? [...new Set(raw.aptos.filter(Boolean))] : [];

  const indisponiveisPorServidor = {};
  if (raw?.indisponiveisPorServidor && typeof raw.indisponiveisPorServidor === "object") {
    for (const [nome, dates] of Object.entries(raw.indisponiveisPorServidor)) {
      if (nome && Array.isArray(dates)) {
        indisponiveisPorServidor[nome] = [...new Set(dates.filter(Boolean))].sort();
      }
    }
  }

  const escalaPorDia = {};
  if (raw?.escalaPorDia && typeof raw.escalaPorDia === "object") {
    for (const [dateIso, entries] of Object.entries(raw.escalaPorDia)) {
      if (dateIso && Array.isArray(entries)) {
        const seen = new Set();
        escalaPorDia[dateIso] = entries
          .filter((item) => item && item.servidor && !seen.has(item.servidor) && seen.add(item.servidor))
          .map((item) => ({
            servidor: String(item.servidor),
            tipo: item.tipo === "fixa" ? "fixa" : "sorteio",
            horas: clampInt(item.horas, 1, 24, 0) || undefined,
          }));
      }
    }
  }

  const rawRoles = Array.isArray(raw?.cargosSubstituicao) ? raw.cargosSubstituicao : null;
  const cargosSubstituicao = DEFAULT_RECESSO_SUBSTITUTION_ROLES.map((defaultRole) => {
    const saved = rawRoles?.find((role) => role?.id === defaultRole.id);
    return {
      ...defaultRole,
      nome: defaultRole.nome,
      titular: String(saved?.titular ?? defaultRole.titular),
      exigeDireito: defaultRole.exigeDireito,
      elegiveis: Array.isArray(saved?.elegiveis)
        ? [...new Set(saved.elegiveis.filter(Boolean).map(String))].filter((name) => name !== String(saved?.titular ?? defaultRole.titular))
        : (defaultRole.id === "setor-administrativo" ? aptos.filter((name) => name !== defaultRole.titular) : []),
    };
  });

  const basesSubstituicao = { ...DEFAULT_RECESSO_BASES };
  for (const [nome, nivel] of Object.entries(raw?.basesSubstituicao || {})) {
    if (nivel === "SEM" || Object.hasOwn(RECESSO_REMUNERACOES, nivel)) basesSubstituicao[nome] = nivel;
  }
  const substituicoesPorDia = {};
  if (raw?.substituicoesPorDia && typeof raw.substituicoesPorDia === "object") {
    for (const [dateIso, entries] of Object.entries(raw.substituicoesPorDia)) {
      if (dateIso && Array.isArray(entries)) {
        substituicoesPorDia[dateIso] = entries
          .filter((entry) => entry && entry.cargoId && entry.servidor)
          .map((entry) => ({
            cargoId: String(entry.cargoId),
            cargo: String(entry.cargo || ""),
            titular: String(entry.titular || ""),
            servidor: String(entry.servidor),
            tipo: entry.tipo === "manual" ? "manual" : "proposta",
            pesoEquilibrio: getRecessoSubstitutionWeight({ basesSubstituicao }, cargosSubstituicao.find((role) => role.id === entry.cargoId), entry.servidor) ?? 0,
          }));
      }
    }
  }

  return {
    id,
    startYear: parsedYear,
    servidoresPorDia: clampInt(raw?.servidoresPorDia, 1, 10, DEFAULT_RECESSO_LIMITS.servidoresPorDia),
    horasLimiteDia: clampInt(raw?.horasLimiteDia, 1, 24, 9),
    horasLimiteMes: clampInt(raw?.horasLimiteMes, 1, 300, DEFAULT_RECESSO_LIMITS.horasLimiteMes),
    aptos,
    indisponiveisPorServidor,
    escalaPorDia,
    cargosSubstituicao,
    basesSubstituicao,
    substituicoesPorDia,
  };
};

export const normalizeRecessosMap = (rawMap) => {
  if (!rawMap || typeof rawMap !== "object") return {};
  const result = {};
  for (const [key, value] of Object.entries(rawMap)) {
    const normalized = normalizeRecessoConfig({ ...value, id: value?.id || key });
    result[normalized.id] = normalized;
  }
  return result;
};

export const getServerRecessoStats = (config) => {
  const stats = {};
  const decKey = `${config.startYear}-12`;
  const janKey = `${config.startYear + 1}-01`;
  const horasDia = config.horasLimiteDia || DEFAULT_RECESSO_LIMITS.horasLimiteDia;

  const ensureServer = (nome) => {
    if (!stats[nome]) {
      stats[nome] = {
        nome,
        diasTotal: 0,
        diasFixos: 0,
        diasSorteio: 0,
        horasDezembro: 0,
        horasJaneiro: 0,
        horasTotal: 0,
        pontosEscala: 0,
      };
    }
    return stats[nome];
  };

  for (const nome of config.aptos || []) {
    ensureServer(nome);
  }

  for (const [dateIso, entries] of Object.entries(config.escalaPorDia || {})) {
    const monthKey = dateIso.slice(0, 7);
    for (const entry of entries || []) {
      const s = ensureServer(entry.servidor);
      s.diasTotal += 1;
      if (entry.tipo === "fixa") s.diasFixos += 1;
      else s.diasSorteio += 1;

      const entryHours = clampInt(entry.horas, 1, horasDia, horasDia);
      if (monthKey === decKey) s.horasDezembro += entryHours;
      else if (monthKey === janKey) s.horasJaneiro += entryHours;
      s.horasTotal += entryHours;
      s.pontosEscala += getRecessoDayPoints(dateIso);
    }
  }

  return stats;
};

export const getServerRecessoSubstitutionPoints = (config) => {
  const points = {};
  for (const entries of Object.values(config.substituicoesPorDia || {})) {
    for (const entry of entries || []) {
      if (!entry?.servidor) continue;
      points[entry.servidor] = (points[entry.servidor] || 0) + (getRecessoSubstitutionWeight(config, (config.cargosSubstituicao || []).find((role) => role.id === entry.cargoId), entry.servidor) ?? 0);
    }
  }
  return points;
};

export const isServerAvailableOnDate = (config, servidorNome, dateIso) => {
  if (!(config.aptos || []).includes(servidorNome)) return false;
  const blockedDates = config.indisponiveisPorServidor?.[servidorNome] || [];
  return !blockedDates.includes(dateIso);
};

export const canAssignServerOnDate = (config, servidorNome, dateIso, statsMap = null) => {
  if (!isServerAvailableOnDate(config, servidorNome, dateIso)) {
    return { ok: false, reason: "Indisponível ou não apto" };
  }

  const currentDay = config.escalaPorDia?.[dateIso] || [];
  if (currentDay.some((item) => item.servidor === servidorNome)) {
    return { ok: false, reason: "Já escalado neste dia" };
  }

  const stats = statsMap || getServerRecessoStats(config);
  const serverStats = stats[servidorNome] || { horasDezembro: 0, horasJaneiro: 0 };
  const monthKey = dateIso.slice(0, 7);
  const isDec = monthKey.endsWith("-12");
  const currentMonthHours = isDec ? serverStats.horasDezembro : serverStats.horasJaneiro;

  if (currentMonthHours + 1 > config.horasLimiteMes) {
    return { ok: false, reason: "Limite mensal de horas atingido" };
  }

  return { ok: true, reason: null };
};

export const drawRecessoDay = (config, dateIso, randomFn = Math.random) => {
  const currentDay = [...(config.escalaPorDia?.[dateIso] || [])];
  const slotsRemaining = Math.max(0, config.servidoresPorDia - currentDay.length);
  if (slotsRemaining === 0) {
    return {
      config,
      added: [],
      message: "Dia já atingiu o limite de servidores.",
    };
  }

  const stats = getServerRecessoStats(config);
  const substitutionPoints = getServerRecessoSubstitutionPoints(config);
  const candidates = (config.aptos || [])
    .filter((nome) => canAssignServerOnDate(config, nome, dateIso, stats).ok)
    .map((nome) => ({
      nome,
      pontosGerais: (stats[nome]?.pontosEscala ?? 0) + (substitutionPoints[nome] || 0),
      tieBreaker: randomFn(),
    }))
    .sort((a, b) => a.pontosGerais - b.pontosGerais || a.tieBreaker - b.tieBreaker);

  const selected = candidates.slice(0, slotsRemaining).map((c) => ({
    servidor: c.nome,
    tipo: "sorteio",
    horas: config.horasLimiteDia,
  }));

  const nextConfig = {
    ...config,
    escalaPorDia: {
      ...(config.escalaPorDia || {}),
      [dateIso]: [...currentDay, ...selected],
    },
  };

  return {
    config: nextConfig,
    added: selected,
    message:
      selected.length === 0
        ? "Nenhum servidor elegível disponível dentro do limite de horas."
        : `${selected.length} servidor(es) sorteado(s) para ${dateIso.split("-").reverse().join("/")}.`,
  };
};

export const drawRecessoAll = (config, randomFn = Math.random) => {
  const dates = getRecessoDates(config.startYear);
  let current = config;
  let totalAdded = 0;

  for (const { data } of dates) {
    const result = drawRecessoDay(current, data, randomFn);
    current = result.config;
    totalAdded += result.added.length;
  }

  return {
    config: current,
    totalAdded,
    message:
      totalAdded > 0
        ? `Sorteio concluído: ${totalAdded} vaga(s) preenchida(s) no recesso ${current.id}.`
        : `Nenhuma nova vaga pôde ser preenchida no recesso ${current.id}.`,
  };
};

export const clearRecessoDraws = (config) => {
  const nextEscala = {};
  for (const [dateIso, entries] of Object.entries(config.escalaPorDia || {})) {
    const fixedOnly = (entries || []).filter((item) => item.tipo === "fixa");
    if (fixedOnly.length > 0) {
      nextEscala[dateIso] = fixedOnly;
    }
  }
  return {
    ...config,
    escalaPorDia: nextEscala,
  };
};

export const drawRecessoSubstitutions = (config, randomFn = Math.random) => {
  const missing = getMissingRecessoBases(config);
  if (missing.length) return { config, total: 0, unfilled: 0, error: "Informe a referência remuneratória de: " + missing.join(", ") };
  const roles = config.cargosSubstituicao || [];
  const substitutions = Object.fromEntries(
    Object.entries(config.substituicoesPorDia || {}).map(([date, entries]) => [date, (entries || []).filter((entry) => entry.tipo === "manual")]),
  );
  const balance = new Map();
  let total = 0;
  let unfilled = 0;
  const days = getRecessoDates(config.startYear);

  for (const entries of Object.values(config.substituicoesPorDia || {})) {
    for (const entry of entries || []) {
      if (entry.tipo !== "manual") continue;
      balance.set(entry.servidor, (balance.get(entry.servidor) || 0) + (getRecessoSubstitutionWeight(config, roles.find((role) => role.id === entry.cargoId), entry.servidor) ?? 0));
    }
  }

  const shiftPoints = getServerRecessoStats(config);
  for (const { data } of days) {
    const dayEntries = [...(substitutions[data] || [])];
    const assignedToday = new Set(dayEntries.map((entry) => entry.servidor));
    const staffOnDuty = new Set((config.escalaPorDia?.[data] || []).map((entry) => entry.servidor));
    const orderedRoles = [...roles].sort((a, b) =>
      RECESSO_REMUNERACOES[b.nivel] - RECESSO_REMUNERACOES[a.nivel]
      || a.id.localeCompare(b.id),
    );

    for (const role of orderedRoles) {
      if (dayEntries.some((entry) => entry.cargoId === role.id)) continue;
      const roleValue = RECESSO_REMUNERACOES[role.nivel];
      const titularOccupiedByHigherRole = dayEntries.some((entry) => {
        if (entry.servidor !== role.titular) return false;
        const assignedRole = roles.find((candidateRole) => candidateRole.id === entry.cargoId);
        return assignedRole && RECESSO_REMUNERACOES[assignedRole.nivel] > roleValue;
      });
      if (staffOnDuty.has(role.titular) && !titularOccupiedByHigherRole) continue;

      const candidates = (config.escalaPorDia?.[data] || [])
        .map((entry) => entry.servidor)
        .filter((name) => name !== role.titular && (role.elegiveis || []).includes(name) && !assignedToday.has(name))
        .map((name) => ({
          name,
          balance: (balance.get(name) || 0),
          weight: getRecessoSubstitutionWeight(config, role, name),
          tieBreaker: randomFn(),
        }))
        .sort((a, b) => (shiftPoints[a.name]?.pontosEscala || 0) + a.balance + a.weight
          - ((shiftPoints[b.name]?.pontosEscala || 0) + b.balance + b.weight) || a.tieBreaker - b.tieBreaker);
      const selected = candidates[0];
      if (!selected) {
        unfilled += 1;
        continue;
      }

      const assignment = {
        cargoId: role.id,
        cargo: role.nome,
        titular: role.titular,
        servidor: selected.name,
        tipo: "proposta",
        pesoEquilibrio: selected.weight,
      };
      dayEntries.push(assignment);
      assignedToday.add(selected.name);
      balance.set(selected.name, selected.balance + selected.weight);
      total += 1;
    }
    if (dayEntries.length > 0) substitutions[data] = dayEntries;
  }

  return {
    config: { ...config, substituicoesPorDia: substitutions },
    total,
    unfilled,
  };
};

export const clearRecessoSubstitutionProposals = (config) => {
  const substituicoesPorDia = {};
  for (const [date, entries] of Object.entries(config.substituicoesPorDia || {})) {
    const manual = (entries || []).filter((entry) => entry.tipo === "manual");
    if (manual.length) substituicoesPorDia[date] = manual;
  }
  return { ...config, substituicoesPorDia };
};
