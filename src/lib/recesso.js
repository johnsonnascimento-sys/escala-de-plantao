const WEEKDAYS_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const DEFAULT_RECESSO_LIMITS = {
  servidoresPorDia: 2,
  horasLimiteDia: 5,
  horasLimiteMes: 30,
};

export const DEFAULT_RECESSO_SUBSTITUTION_ROLES = [
  { id: "diretoria-secretaria", nome: "Diretoria de Secretaria", titular: "PAULA DAVERIO", exigeDireito: true, nivel: "CJ-3" },
  { id: "assessoria-juridica", nome: "Chefia da Assessoria Jurídica", titular: "BRUNO BRUMAN", exigeDireito: true, nivel: "CJ-1" },
  { id: "setor-administrativo", nome: "Chefia do Setor Administrativo", titular: "JOHNSON TEIXEIRA", exigeDireito: false, nivel: "FC-4" },
];

// Precedência organizacional: a substituição de um cargo superior pode
// exigir a cobertura do cargo cujo titular passou a exercê-lo.
const rolePriority = (id) => {
  const index = DEFAULT_RECESSO_SUBSTITUTION_ROLES.findIndex((role) => role.id === id);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
};

export const isRecessoRoleCoveredByHolder = (role, staffOnDuty, substitutions, roles) =>
  staffOnDuty.has(role.titular) && !substitutions.some((entry) => {
    if (entry.servidor !== role.titular) return false;
    const assignedRole = roles.find((candidateRole) => candidateRole.id === entry.cargoId);
    return assignedRole && rolePriority(assignedRole.id) < rolePriority(role.id);
  });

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

export const clampInt = (value, min, max, fallback) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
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
    }
  }

  return stats;
};

// Cada designação por dia conta exatamente uma substituição.
export const getServerRecessoSubstitutionCounts = (config) => {
  const counts = {};
  for (const entries of Object.values(config.substituicoesPorDia || {})) {
    for (const entry of entries || []) {
      if (!entry?.servidor) continue;
      counts[entry.servidor] = (counts[entry.servidor] || 0) + 1;
    }
  }
  return counts;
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

// Manual edits keep provenance internal so new draws do not overwrite a
// deliberate assignment. The public views show the final assignments only.
const validRecessoDay = (config, dateIso) => getRecessoDates(config.startYear).some(({ data }) => data === dateIso);

export const getRecessoShiftCandidates = (config, dateIso, previousName = "", hours = config.horasLimiteDia) => {
  const entries = config.escalaPorDia?.[dateIso] || [];
  const stats = getServerRecessoStats(config);
  const monthField = dateIso.slice(5, 7) === "12" ? "horasDezembro" : "horasJaneiro";
  const previous = entries.find((entry) => entry.servidor === previousName);
  const previousHours = previous ? clampInt(previous.horas, 1, config.horasLimiteDia, config.horasLimiteDia) : 0;
  return (config.aptos || []).filter((name) => {
    if (!isServerAvailableOnDate(config, name, dateIso)) return false;
    if (entries.some((entry) => entry.servidor === name && name !== previousName)) return false;
    const used = (stats[name]?.[monthField] || 0) - (name === previousName ? previousHours : 0);
    return used + hours <= config.horasLimiteMes;
  });
};

export const editRecessoShift = (config, dateIso, previousName, nextName, rawHours = config.horasLimiteDia) => {
  const fail = (error) => ({ config, error });
  if (!validRecessoDay(config, dateIso)) return fail("Data fora do recesso.");
  const entries = config.escalaPorDia?.[dateIso] || [];
  const previous = entries.find((entry) => entry.servidor === previousName);
  if (previousName && !previous) return fail("Plantão não encontrado.");
  if (!previousName && nextName && entries.length >= config.servidoresPorDia) return fail("Limite de servidores do dia atingido.");
  const hours = Number(rawHours);
  if (nextName && (!Number.isInteger(hours) || hours < 1 || hours > config.horasLimiteDia)) return fail("Quantidade de horas fora do limite diário.");
  if (nextName && !getRecessoShiftCandidates(config, dateIso, previousName, hours).includes(nextName)) return fail("Servidor indisponível, já escalado ou sem saldo de horas.");
  const nextEntries = previousName
    ? entries.flatMap((entry) => entry.servidor !== previousName ? [entry] : nextName ? [{ servidor: nextName, tipo: "fixa", horas: hours }] : [])
    : [...entries, ...(nextName ? [{ servidor: nextName, tipo: "fixa", horas: hours }] : [])];
  const nextSubs = config.substituicoesPorDia?.[dateIso] || [];
  const removed = previousName && previousName !== nextName ? nextSubs.filter((entry) => entry.servidor === previousName) : [];
  return {
    config: {
      ...config,
      escalaPorDia: { ...config.escalaPorDia, [dateIso]: nextEntries },
      substituicoesPorDia: { ...config.substituicoesPorDia, [dateIso]: nextSubs.filter((entry) => !removed.includes(entry)) },
    },
    removedSubstitutions: removed.length,
  };
};

export const getRecessoSubstitutionCandidates = (config, dateIso, cargoId) => {
  const role = (config.cargosSubstituicao || []).find((item) => item.id === cargoId);
  if (!role) return [];
  const assigned = new Set((config.substituicoesPorDia?.[dateIso] || []).filter((entry) => entry.cargoId !== cargoId).map((entry) => entry.servidor));
  return (config.escalaPorDia?.[dateIso] || []).map((entry) => entry.servidor)
    .filter((name) => name !== role.titular && (role.elegiveis || []).includes(name) && !assigned.has(name));
};

export const editRecessoSubstitution = (config, dateIso, cargoId, nextName) => {
  const fail = (error) => ({ config, error });
  if (!validRecessoDay(config, dateIso)) return fail("Data fora do recesso.");
  const role = (config.cargosSubstituicao || []).find((item) => item.id === cargoId);
  if (!role) return fail("Cargo não encontrado.");
  if (nextName && !getRecessoSubstitutionCandidates(config, dateIso, cargoId).includes(nextName)) {
    return fail("O substituto deve estar escalado, ser elegível e não acumular outra substituição no dia.");
  }
  const entries = (config.substituicoesPorDia?.[dateIso] || []).filter((entry) => entry.cargoId !== cargoId);
  if (nextName) entries.push({ cargoId, cargo: role.nome, titular: role.titular, servidor: nextName, tipo: "manual" });
  return {
    config: {
      ...config,
      substituicoesPorDia: { ...config.substituicoesPorDia, [dateIso]: entries },
      // Uma substituição manual também preserva o plantão correspondente.
      escalaPorDia: nextName ? { ...config.escalaPorDia, [dateIso]: (config.escalaPorDia?.[dateIso] || []).map((entry) => entry.servidor === nextName ? { ...entry, tipo: "fixa" } : entry) } : config.escalaPorDia,
    },
  };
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
  const candidates = (config.aptos || [])
    .filter((nome) => canAssignServerOnDate(config, nome, dateIso, stats).ok)
    .map((nome) => ({
      nome,
      horasTotal: stats[nome]?.horasTotal ?? 0,
      tieBreaker: randomFn(),
    }))
    .sort((a, b) => a.horasTotal - b.horasTotal || a.tieBreaker - b.tieBreaker);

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
      balance.set(entry.servidor, (balance.get(entry.servidor) || 0) + 1);
    }
  }

  for (const { data } of days) {
    const dayEntries = [...(substitutions[data] || [])];
    const assignedToday = new Set(dayEntries.map((entry) => entry.servidor));
    const staffOnDuty = new Set((config.escalaPorDia?.[data] || []).map((entry) => entry.servidor));
    const orderedRoles = [...roles].sort((a, b) =>
      rolePriority(a.id) - rolePriority(b.id)
      || a.id.localeCompare(b.id),
    );

    for (const role of orderedRoles) {
      if (dayEntries.some((entry) => entry.cargoId === role.id)) continue;
      if (isRecessoRoleCoveredByHolder(role, staffOnDuty, dayEntries, roles)) continue;

      const candidates = (config.escalaPorDia?.[data] || [])
        .map((entry) => entry.servidor)
        .filter((name) => name !== role.titular && (role.elegiveis || []).includes(name) && !assignedToday.has(name))
        .map((name) => ({
          name,
          balance: (balance.get(name) || 0),
          tieBreaker: randomFn(),
        }))
        .sort((a, b) => a.balance - b.balance || a.tieBreaker - b.tieBreaker);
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
      };
      dayEntries.push(assignment);
      assignedToday.add(selected.name);
      balance.set(selected.name, selected.balance + 1);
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
