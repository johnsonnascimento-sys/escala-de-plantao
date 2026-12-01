import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultRecessoConfig, drawRecessoDay, drawRecessoSubstitutions, getServerRecessoSubstitutionCounts, getServerRecessoStats, normalizeRecessoConfig } from "../src/lib/recesso.js";

const names = ["ANDRE LUIS", "EMANUEL CORREA", "JEFFERSON DONIZETI", "MARCO AURELIO", "BRUNO BRUMAN", "PAULA DAVERIO", "JOHNSON TEIXEIRA"];
const config = () => createDefaultRecessoConfig(2026, names.map((nome) => ({ nome })));
const assign = (servidor, horas = 9) => ({ servidor, tipo: "fixa", horas });

test("cada cargo por dia conta uma substituição, independentemente do cargo", () => {
  const cfg = config();
  cfg.substituicoesPorDia = {
    "2026-12-20": [{ servidor: "MARCO AURELIO", cargoId: "diretoria-secretaria", tipo: "manual" }],
    "2026-12-21": [{ servidor: "MARCO AURELIO", cargoId: "assessoria-juridica", tipo: "proposta" }],
    "2026-12-22": [{ servidor: "ANDRE LUIS", cargoId: "setor-administrativo", tipo: "proposta" }],
  };
  assert.deepEqual(getServerRecessoSubstitutionCounts(cfg), { "MARCO AURELIO": 2, "ANDRE LUIS": 1 });
});

test("sorteio respeita elegibilidade por cargo, inclusive servidor apto apenas à FC-4", () => {
  const cfg = config();
  const date = "2026-12-20";
  const a = "ANDRE LUIS", b = "EMANUEL CORREA", c = "JEFFERSON DONIZETI";
  cfg.escalaPorDia[date] = [assign(a), assign(b), assign(c)];
  cfg.cargosSubstituicao[0].elegiveis = [b,c];
  cfg.cargosSubstituicao[1].elegiveis = [b,c];
  cfg.cargosSubstituicao[2].elegiveis = [a,b,c];
  const result = drawRecessoSubstitutions(cfg, () => 0);
  const entries = result.config.substituicoesPorDia[date];
  assert.equal(entries.length, 3);
  assert.equal(entries.find((entry) => entry.cargoId === "setor-administrativo").servidor, a);
  assert.equal(entries.filter((entry) => entry.servidor === a).length, 1);
  assert.equal(new Set(entries.map((entry) => entry.servidor)).size, 3);
});

test("prioriza menor quantidade de substituições, mesmo com mais horas de plantão", () => {
  const cfg = config();
  const a = "EMANUEL CORREA", b = "JEFFERSON DONIZETI";
  const date = "2026-12-21";
  cfg.escalaPorDia["2026-12-20"] = [assign(a,1)];
  cfg.escalaPorDia[date] = [assign(a,1), assign(b,9)];
  cfg.cargosSubstituicao = [{ ...cfg.cargosSubstituicao[2], elegiveis: [a,b] }];
  cfg.substituicoesPorDia["2026-12-20"] = [{ servidor: a, cargoId: "setor-administrativo", tipo: "manual" }];
  const result = drawRecessoSubstitutions(cfg, () => 0);
  assert.equal(result.config.substituicoesPorDia[date][0].servidor, b);
  assert.deepEqual(getServerRecessoSubstitutionCounts(result.config), { [a]: 1, [b]: 1 });
});

test("sorteio do plantão prioriza menos horas, sem interferência de substituições", () => {
  const cfg = config();
  const a = "EMANUEL CORREA", b = "JEFFERSON DONIZETI";
  cfg.aptos = [a,b];
  cfg.servidoresPorDia = 1;
  cfg.escalaPorDia["2026-12-20"] = [assign(a,8), assign(b,9)];
  cfg.substituicoesPorDia["2026-12-20"] = [{ servidor: a, cargoId: "diretoria-secretaria", tipo: "manual" }];
  cfg.substituicoesPorDia["2026-12-19"] = [{ servidor: a, cargoId: "assessoria-juridica", tipo: "proposta" }];
  const result = drawRecessoDay(cfg, "2026-12-21", () => 0);
  assert.equal(result.added[0].servidor, a);
  assert.equal(getServerRecessoStats(result.config)[a].horasTotal, 17);
  assert.equal(getServerRecessoStats(result.config)[b].horasTotal, 9);
});

test("normalização preserva titulares, elegibilidades e substituições antigas, descartando campos obsoletos", () => {
  const cfg = config();
  cfg.aptos.push("NOVO SERVIDOR");
  cfg.cargosSubstituicao[2].elegiveis = ["NOVO SERVIDOR"];
  cfg.cargosSubstituicao[2].pesoEquilibrio = 99;
  cfg.basesSubstituicao = { "NOVO SERVIDOR": "LEGADO" };
  cfg.substituicoesPorDia["2026-12-20"] = [{ servidor: "NOVO SERVIDOR", cargoId: "setor-administrativo", tipo: "manual", pesoEquilibrio: 99 }];
  const normalized = normalizeRecessoConfig(cfg);
  assert.equal(normalized.basesSubstituicao, undefined);
  assert.equal(normalized.cargosSubstituicao[2].pesoEquilibrio, undefined);
  assert.equal(normalized.substituicoesPorDia["2026-12-20"][0].pesoEquilibrio, undefined);
  assert.deepEqual(normalized.cargosSubstituicao[2].elegiveis, ["NOVO SERVIDOR"]);
  assert.equal(getServerRecessoSubstitutionCounts(normalized)["NOVO SERVIDOR"], 1);
});

test("novo sorteio mantém substituições manuais e descarta propostas anteriores", () => {
  const cfg = config();
  const a = "EMANUEL CORREA", b = "JEFFERSON DONIZETI";
  cfg.cargosSubstituicao = [{ ...cfg.cargosSubstituicao[2], elegiveis: [a,b] }];
  cfg.escalaPorDia["2026-12-20"] = [assign(a),assign(b)];
  cfg.escalaPorDia["2026-12-21"] = [assign(a),assign(b)];
  cfg.substituicoesPorDia["2026-12-20"] = [{ servidor: a, cargoId: "setor-administrativo", tipo: "manual" }];
  cfg.substituicoesPorDia["2026-12-21"] = [{ servidor: a, cargoId: "setor-administrativo", tipo: "proposta" }];
  const result = drawRecessoSubstitutions(cfg, () => 0);
  assert.equal(result.config.substituicoesPorDia["2026-12-20"][0].tipo, "manual");
  assert.equal(result.config.substituicoesPorDia["2026-12-21"][0].servidor, b);
  assert.deepEqual(getServerRecessoSubstitutionCounts(result.config), { [a]: 1, [b]: 1 });
});
