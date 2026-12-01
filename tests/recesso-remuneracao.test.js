import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultRecessoConfig, drawRecessoDay, drawRecessoSubstitutions, getRecessoSubstitutionGain, getRecessoSubstitutionWeight, getServerRecessoSubstitutionPoints, getServerRecessoStats, normalizeRecessoConfig } from "../src/lib/recesso.js";

const names = ["EMANUEL CORREA", "JEFFERSON DONIZETI", "MARCO AURELIO", "BRUNO BRUMAN", "PAULA DAVERIO", "JOHNSON TEIXEIRA"];
const config = () => createDefaultRecessoConfig(2026, names.map((nome) => ({ nome })));

test("ganho individual desconta FC, CJ (65%) e GAE", () => {
  const cfg = config();
  const [cj3, cj1, fc4] = cfg.cargosSubstituicao;
  assert.equal(getRecessoSubstitutionGain(cfg, cj3, "MARCO AURELIO"), 7319.91);
  assert.equal(getRecessoSubstitutionGain(cfg, cj1, "MARCO AURELIO"), 4203.07);
  assert.equal(getRecessoSubstitutionGain(cfg, fc4, "MARCO AURELIO"), -1014.1);
  assert.equal(getRecessoSubstitutionWeight(cfg, fc4, "MARCO AURELIO"), 0);
  assert.equal(getRecessoSubstitutionGain(cfg, fc4, "EMANUEL CORREA"), 1185.76);
  assert.equal(getRecessoSubstitutionGain(cfg, cj3, "BRUNO BRUMAN"), 3116.84);
});

test("sorteio de substituição compara horas reais e equivalentes projetadas", () => {
  const cfg = config();
  const date = "2026-12-20";
  cfg.escalaPorDia[date] = [{ servidor: "EMANUEL CORREA", horas: 1 }, { servidor: "JEFFERSON DONIZETI", horas: 9 }];
  cfg.cargosSubstituicao = [{ ...cfg.cargosSubstituicao[2], elegiveis: ["EMANUEL CORREA", "JEFFERSON DONIZETI"] }];
  const result = drawRecessoSubstitutions(cfg, () => 0);
  assert.equal(result.config.substituicoesPorDia[date][0].servidor, "EMANUEL CORREA");
  assert.equal(result.config.substituicoesPorDia[date][0].pesoEquilibrio, 1185.76 / 2498.33);
  const normalized = normalizeRecessoConfig(result.config);
  assert.equal(getServerRecessoSubstitutionPoints(normalized)["EMANUEL CORREA"], 1185.76 / 2498.33);
  assert.equal(getServerRecessoStats(normalized)["EMANUEL CORREA"].horasTotal, 1);
});

test("elegibilidade manual não é alterada e novas referências são exigidas", () => {
  const cfg = config();
  cfg.aptos.push("NOVO SERVIDOR");
  cfg.cargosSubstituicao[2].elegiveis = ["NOVO SERVIDOR"];
  assert.match(drawRecessoSubstitutions(cfg).error, /NOVO SERVIDOR/);
  cfg.basesSubstituicao["NOVO SERVIDOR"] = "SEM";
  assert.equal(drawRecessoSubstitutions(cfg).error, undefined);
  assert.deepEqual(normalizeRecessoConfig(cfg).cargosSubstituicao[2].elegiveis, ["NOVO SERVIDOR"]);
});

test("dias fixos e sorteados acumulam horas, sem pontuação de plantão", () => {
  const cfg = config();
  cfg.escalaPorDia = {
    "2026-12-20": [{ servidor: "EMANUEL CORREA", tipo: "fixa", horas: 1 }, { servidor: "JEFFERSON DONIZETI", tipo: "sorteio", horas: 9 }],
    "2027-01-01": [{ servidor: "EMANUEL CORREA", tipo: "sorteio", horas: 5 }],
  };
  const stats = getServerRecessoStats(cfg);
  assert.equal(stats["EMANUEL CORREA"].diasTotal, 2);
  assert.equal(stats["EMANUEL CORREA"].horasTotal, 6);
  assert.equal(stats["JEFFERSON DONIZETI"].diasTotal, 1);
  assert.equal(stats["JEFFERSON DONIZETI"].horasTotal, 9);
});

test("sorteio de plantão prioriza menos horas de equilíbrio, incluindo equivalências", () => {
  const cfg = config();
  const a = "EMANUEL CORREA";
  const b = "JEFFERSON DONIZETI";
  cfg.aptos = [a, b];
  cfg.servidoresPorDia = 1;
  cfg.escalaPorDia["2026-12-20"] = [{ servidor: a, horas: 8 }, { servidor: b, horas: 9 }];
  cfg.substituicoesPorDia["2026-12-20"] = [{ cargoId: "diretoria-secretaria", servidor: a, tipo: "manual" }];
  const result = drawRecessoDay(cfg, "2026-12-21", () => 0);
  assert.equal(result.added[0].servidor, b);
  assert.equal(getServerRecessoStats(result.config)[a].horasTotal, 8);
  assert.equal(getServerRecessoStats(result.config)[b].horasTotal, 18);
});
