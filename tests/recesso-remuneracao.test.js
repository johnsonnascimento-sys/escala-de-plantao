import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultRecessoConfig, drawRecessoSubstitutions, getRecessoSubstitutionGain, getRecessoSubstitutionWeight, getServerRecessoSubstitutionPoints, getServerRecessoStats, normalizeRecessoConfig } from "../src/lib/recesso.js";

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

test("sorteio compara a pontuação projetada sem duplicar pontos de plantão", () => {
  const cfg = config();
  const date = "2026-12-20";
  cfg.escalaPorDia[date] = [{ servidor: "EMANUEL CORREA", horas: 9 }, { servidor: "JEFFERSON DONIZETI", horas: 9 }];
  cfg.cargosSubstituicao = [{ ...cfg.cargosSubstituicao[2], elegiveis: ["EMANUEL CORREA", "JEFFERSON DONIZETI"] }];
  const result = drawRecessoSubstitutions(cfg, () => 0);
  assert.equal(result.config.substituicoesPorDia[date][0].servidor, "JEFFERSON DONIZETI");
  assert.equal(result.config.substituicoesPorDia[date][0].pesoEquilibrio, 722.26 / 2498.33);
  const normalized = normalizeRecessoConfig(result.config);
  assert.equal(getServerRecessoSubstitutionPoints(normalized)["JEFFERSON DONIZETI"], 722.26 / 2498.33);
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

test("cada dia fixo ou sorteado vale quatro pontos, qualquer que seja a carga horária", () => {
  const cfg = config();
  cfg.escalaPorDia = {
    "2026-12-20": [{ servidor: "EMANUEL CORREA", tipo: "fixa", horas: 1 }, { servidor: "JEFFERSON DONIZETI", tipo: "sorteio", horas: 9 }],
    "2027-01-01": [{ servidor: "EMANUEL CORREA", tipo: "sorteio", horas: 5 }],
  };
  const stats = getServerRecessoStats(cfg);
  assert.equal(stats["EMANUEL CORREA"].pontosEscala, 8);
  assert.equal(stats["EMANUEL CORREA"].horasTotal, 6);
  assert.equal(stats["JEFFERSON DONIZETI"].pontosEscala, 4);
  assert.equal(stats["JEFFERSON DONIZETI"].horasTotal, 9);
});
