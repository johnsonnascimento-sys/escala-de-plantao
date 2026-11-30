const WEEKDAYS_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const DEFAULT_RECESSO_LIMITS = {
  servidoresPorDia: 2,
  horasLimiteDia: 5,
  horasLimiteMes: 30,
};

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

  return {
    id,
    startYear: parsedYear,
    servidoresPorDia: clampInt(raw?.servidoresPorDia, 1, 10, DEFAULT_RECESSO_LIMITS.servidoresPorDia),
    horasLimiteDia: clampInt(raw?.horasLimiteDia, 1, 24, 9),
    horasLimiteMes: clampInt(raw?.horasLimiteMes, 1, 300, DEFAULT_RECESSO_LIMITS.horasLimiteMes),
    aptos,
    indisponiveisPorServidor,
    escalaPorDia,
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
