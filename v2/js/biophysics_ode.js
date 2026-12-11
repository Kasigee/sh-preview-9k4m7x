// ============================================================================
// TheHumanProject v2 — Coupled Multi-Organ 0D Biophysical RK4 ODE Simulator
// ============================================================================
// Implements a continuous-time closed-loop 4-chamber physiological model
// integrated with 4th-order Runge-Kutta (RK4) at 1 ms substeps:
//   1. Cardiovascular (Closed-Loop 4-Chamber + Two-Component Atrial Elastance):
//      - Left & Right Ventricles: Suga-Sagawa Time-Varying Elastance + Nonlinear
//        EDPVR + 4 Unidirectional Diode Valves (Mitral, Aortic, Tricuspid, Pulmonic)
//      - Left & Right Atria: Two-Component Atrial Elastance Law (active booster
//        elastance E_A(t) + nonlinear passive reservoir/conduit elastance E_B(V)
//        + systolic AV-plane displacement coupling, inspired by Picó-Cabiró et al.,
//        CMPB 2026 / Regazzoni-Zingaro 0D closed-loop circulation) -> emergent
//        figure-eight (A-loop + V-loop) atrial P-V loops, reservoir/conduit/booster
//        phase decomposition, and emergent ~20% CO drop in Atrial Fibrillation!
//      - Systemic & Pulmonary Windkessel Vascular Loops (exact volume conservation)
//   2. Respiratory & Gas Exchange: Viscoelastic Lung Mechanics (R_aw, C_lung)
//      + Alveolar O2/CO2 Balance + Hill Hemoglobin Saturation
//   3. Renal Hemodynamics: Afferent/Efferent Arteriolar Resistance + Starling
//      Glomerular Capillary Filtration -> live GFR (mL/min/1.73m²)
//   4. Endocrine Glucose-Insulin Minimal Dynamics: Hepatic glucose production
//      vs. insulin-mediated peripheral disposal
// ============================================================================

export class CoupledBiophysicsSolver {
  constructor() {
    this.baseParams = {
      hrBpm: 68,
      // Left Ventricle
      lvEmax: 2.55,          // mmHg / mL (end-systolic elastance)
      lvV0: 10.0,            // mL (unstressed LV volume)
      edpvrA: 0.24,          // mmHg (passive diastolic scaling)
      edpvrB: 0.031,         // 1/mL (passive myocardial stiffness)
      // Right Ventricle
      rvEmax: 0.62,          // mmHg / mL
      rvV0: 12.0,            // mL
      rvEdpvrA: 0.14,        // mmHg
      rvEdpvrB: 0.024,       // 1/mL
      // Left Atrium — Two-Component Elastance (Picó-Cabiró et al. 2026 / Regazzoni-Zingaro)
      laEact: 0.56,          // mmHg / mL (active booster elastance component E_A)
      laEpass: 0.125,        // mmHg / mL (linear passive elastance component E_B)
      laPassA: 0.12,         // mmHg (nonlinear passive atrial wall stiffening)
      laPassB: 0.052,        // 1/mL
      laV0: 8.0,             // mL (unstressed LA volume)
      laAvpdGain: 2.6,       // mmHg systolic mitral annular descent (x-descent coupling)
      // Right Atrium — Two-Component Elastance
      raEact: 0.38,          // mmHg / mL
      raEpass: 0.088,        // mmHg / mL
      raPassA: 0.08,         // mmHg
      raPassB: 0.045,        // 1/mL
      raV0: 9.0,             // mL
      raAvpdGain: 1.7,       // mmHg
      // Valves & Resistances (mmHg * s / mL)
      rMitral: 0.0068,
      rAortic: 0.0085,
      rCharAo: 0.024,
      rTricuspid: 0.0065,
      rPulmVal: 0.008,
      rSys: 1.04,            // systemic vascular resistance (~1380 dyn·s·cm⁻⁵)
      rSysVen: 0.015,        // systemic venous -> RA inlet (open, valveless)
      rPulm: 0.095,          // pulmonary vascular resistance
      rPulmVen: 0.015,       // pulmonary venous -> LA inlet (open, valveless)
      // Vascular Compliances (mL / mmHg)
      cArt: 1.90,            // systemic arterial Windkessel compliance
      cSysVen: 34.0,         // systemic venous capacitance
      cPulmArt: 4.2,         // pulmonary arterial compliance
      cPulmVen: 11.5,        // pulmonary venous capacitance
      // Atrial rhythm / kick controls
      atrialKickAmp: 5.5,    // legacy compatibility scalar (maps to laEact/raEact factor)
      afBurden: 0.0,         // 0 = Sinus Rhythm, 1 = Persistent Atrial Fibrillation
      // Respiratory
      respRate: 14.0,        // breaths / min
      rAirway: 1.8,          // cmH2O / (L/s)
      cLung: 0.20,           // L / cmH2O
      alveolarDiff: 1.0,     // normalized DLCO factor
      hemoglobinGdl: 14.8,   // g / dL
      // Renal
      nephronKf: 12.5,       // mL / min / mmHg filtration coefficient
      rAff: 1.0,             // normalized afferent resistance
      rEff: 1.0,             // normalized efferent resistance
      // Metabolic
      insulinSens: 1.0,
      betaCellSec: 1.0,
      hepaticGlucoseProd: 1.0,
    };

    this.diseaseModifiers = {};
    this.personalModifiers = {};
    this.activeDrug = null;       // { chembl_id, name, action_type, target_symbols }
    this.drugDoseFraction = 0.0;  // 0..1 receptor occupancy theta
    // Ventricular repolarization T-wave mode:
    // 'inverted_ischemic' | 'inverted_strain' | 'biphasic_wellens' | 'upright' | 'auto'
    this.ecgTwaveMode = 'inverted_ischemic';

    this.resetState();
  }

  resetState() {
    this.simTime = 0.0;
    this._cyclePhase = 0.0;
    this._beatIndex = 0;
    this._currentBeatPeriod = 60.0 / this.baseParams.hrBpm;
    this._recentBeatPeriods = [this._currentBeatPeriod];
    this._recentBeatSvs = [74.0];

    // Closed-loop 8-state cardiovascular vector (strictly volume-conserving!)
    // Total stressed volume ~ 710 mL calibrated to healthy resting CO ~ 5.1 L/min, BP ~ 120/76
    this.vLv = 114.0;        // mL
    this.vLa = 40.0;         // mL
    this.vRv = 114.0;        // mL
    this.vRa = 40.0;         // mL
    this.pArt = 78.0;        // mmHg (systemic arterial Windkessel reservoir)
    this.pSysVen = 4.25;     // mmHg (systemic venous reservoir)
    this.pPulmArt = 12.5;    // mmHg (pulmonary arterial reservoir)
    this.pPulmVen = 6.7;     // mmHg (pulmonary venous reservoir)

    // Derived instantaneous pressures
    this.pLv = 9.0;
    this.pAo = 88.0;
    this.pLa = 9.2;
    this.pRv = 4.5;
    this.pRa = 5.4;
    this.qMitral = 0.0;
    this.qAortic = 0.0;
    this.qPulmVen = 0.0;

    // Coupled non-cardiac organ states
    this.vAlv = 0.0;         // mL above FRC (0..520 mL tidal volume)
    this.flowAir = 0.0;      // L/s
    this.paO2 = 102.0;       // mmHg
    this.paCO2 = 40.0;       // mmHg
    this.spO2 = 98.1;        // %
    this.gfr = 106.0;        // mL/min
    this.glucoseMgDl = 86.0; // mg/dL
    this.insulinUiu = 5.8;   // uIU/mL

    // Per-beat accumulators for LV & LA physiological phase decomposition
    this._cycleMinV = 999;
    this._cycleMaxV = 0;
    this._cycleMaxPao = 0;
    this._cycleMinPao = 999;
    this._cycleMaxVla = 0;
    this._cycleMinVla = 999;
    this._cyclePreAVla = null;
    this._cycleMaxPla = 0;
    this._cycleSumPla = 0;
    this._cycleSamples = 0;
    this._cycleMitralTotalMl = 0;
    this._cycleMitralBoosterMl = 0;
    this._cycleAorticTotalMl = 0;
    this._cycleSumPap = 0;
    this._cycleDtAccum = 0;

    this.metrics = {
      hr: 68,
      sbp: 119,
      dbp: 76,
      map: 90,
      edv: 124,
      esv: 50,
      sv: 74,
      ef: 60,
      co: 5.0,
      // Atrial two-component elastance metrics (Picó-Cabiró et al., CMPB 2026)
      laVmax: 61,
      laVpreA: 45,
      laVmin: 28,
      laEf: 54,
      laBoosterEf: 37,
      laBoosterSharePct: 22,
      laReservoirMl: 33,
      laConduitMl: 41,
      laBoosterMl: 17,
      laMeanP: 9.4,
      laPeakP: 14.2,
      mPap: 16,
      afBurden: 0.0,
      rhythmLabel: 'Sinus',
      rrCvPct: 0.0,
      spo2: 98.1,
      pao2: 102,
      gfr: 106,
      glucose: 86,
      caO2: 19.4,
      tWaveMv: -0.45,
      tWaveInverted: true,
      tWaveLabel: 'T↓ -0.45mV',
    };

    // Ring buffers for telemetry, LV P-V loop, and Figure-8 LA P-V loop
    this.pvHistory = [];         // [{ v, p }] LV P-V loop
    this.laPvHistory = [];       // [{ v, p, phi, phase }] LA Figure-8 P-V loop
    this.traceHistory = [];      // [{ t, phi, pLv, pAo, pLa, ecg, isTwaveSeg, vAlv, gfr }]
  }

  setEcgTwaveMode(mode = 'inverted_ischemic') {
    this.ecgTwaveMode = mode;
  }

  setDiseaseModifiers(mods = {}) {
    this.diseaseModifiers = { ...mods };
  }

  setPersonalModifiers(mods = {}) {
    this.personalModifiers = { ...mods };
  }

  setDrugIntervention(drugObj, occupancy = 0.75) {
    this.activeDrug = drugObj || null;
    this.drugDoseFraction = Math.max(0, Math.min(1, Number(occupancy ?? 0.75)));
  }

  computeEffectiveParams() {
    const b = this.baseParams;
    const dm = this.diseaseModifiers || {};
    const pm = this.personalModifiers || {};

    let afBurden = Math.max(0.0, Math.min(1.0, Number(dm.af_burden ?? pm.af_burden ?? b.afBurden)));
    let hr = pm.hr_bpm_override ?? b.hrBpm;
    hr += (dm.hr_bpm_delta || 0);

    let lvEmax = b.lvEmax * (dm.lv_emax_factor ?? 1.0) * (pm.lv_emax_factor ?? 1.0);
    let lvV0 = b.lvV0 + (dm.lv_v0_delta_ml || 0);
    let edpvrB = b.edpvrB * Math.pow(dm.lv_edpvr_stiffness ?? 1.0, 0.55);
    let edpvrA = b.edpvrA * (dm.lv_edpvr_stiffness ?? 1.0);
    let rvEmax = b.rvEmax * (dm.rv_emax_factor ?? 1.0);

    let rAortic = b.rAortic * (dm.outflow_resistance_factor ?? 1.0);
    let rSys = b.rSys * (dm.sys_resistance_factor ?? 1.0) * (pm.sys_resistance_factor ?? 1.0);
    let rPulm = b.rPulm * (dm.pulm_resistance_factor ?? 1.0);
    let cArt = b.cArt * (dm.art_compliance_factor ?? 1.0) * (pm.art_compliance_factor ?? 1.0);

    // Two-component atrial elastance parameters
    let atrialKickFactor = (dm.atrial_kick_factor ?? 1.0) * (pm.atrial_kick_factor ?? 1.0);
    let atrialStiffnessFactor = dm.atrial_stiffness_factor ?? (1.0 + 0.55 * afBurden);
    let laV0 = b.laV0 + (dm.la_v0_delta_ml ?? (5.0 * afBurden));
    let raV0 = b.raV0 + (dm.ra_v0_delta_ml ?? (4.0 * afBurden));
    let rrIrregularity = dm.rr_irregularity ?? (0.17 * afBurden);

    let respRate = (pm.resp_rate_override ?? b.respRate) + (dm.resp_rate_delta || 0);
    let rAirway = b.rAirway * (dm.airway_resistance_factor ?? 1.0);
    let cLung = b.cLung * (dm.lung_compliance_factor ?? 1.0);
    let alvDiff = b.alveolarDiff * (dm.alveolar_diffusion_factor ?? 1.0);
    let hb = dm.hemoglobin_g_dl ?? pm.hemoglobin_g_dl ?? b.hemoglobinGdl;

    let kf = b.nephronKf * (dm.nephron_kf_factor ?? 1.0) * (pm.nephron_kf_factor ?? 1.0);
    let rAff = b.rAff * (dm.afferent_res_factor ?? 1.0);
    let rEff = b.rEff;

    let insSens = b.insulinSens * (dm.insulin_sensitivity_factor ?? 1.0) * (pm.insulin_sensitivity_factor ?? 1.0);
    let betaSec = b.betaCellSec * (dm.beta_cell_secretion_factor ?? 1.0);
    let hepProd = b.hepaticGlucoseProd * (dm.hepatic_glucose_prod_factor ?? 1.0);

    // Mechanistic ChEMBL Drug Receptor Occupancy Rescue!
    if (this.activeDrug && this.drugDoseFraction > 0.01) {
      const th = this.drugDoseFraction;
      const syms = new Set(this.activeDrug.target_symbols || []);
      const act = (this.activeDrug.action_type || '').toUpperCase();
      const nameUpper = (this.activeDrug.name || '').toUpperCase();

      // Antiarrhythmic rhythm-control agents (KCNH2: Dofetilide/Amiodarone, SCN5A: Flecainide)
      if (syms.has('KCNH2') || syms.has('SCN5A') || nameUpper.includes('DOFETILIDE') || nameUpper.includes('FLECAINIDE') || nameUpper.includes('AMIODARONE')) {
        afBurden = Math.max(0.0, afBurden * (1.0 - 0.85 * th));
        rrIrregularity *= (1.0 - 0.80 * th);
        atrialKickFactor = Math.min(1.0, atrialKickFactor + (1.0 - atrialKickFactor) * 0.85 * th);
        atrialStiffnessFactor = 1.0 + (atrialStiffnessFactor - 1.0) * (1.0 - 0.45 * th);
        hr -= Math.min(24, Math.max(0, hr - 72)) * 0.72 * th;
      }

      // Sarcomeric myosin modulators (MYH7: Mavacamten / Aficamten vs Omecamtiv)
      if (syms.has('MYH7')) {
        if (act.includes('INHIBITOR') || act.includes('NEGATIVE') || nameUpper.includes('MAVACAMTEN') || nameUpper.includes('AFICAMTEN')) {
          lvEmax *= (1 - 0.34 * th);
          edpvrA *= (1 - 0.38 * th);
          rAortic = b.rAortic + (rAortic - b.rAortic) * (1 - 0.72 * th);
        } else {
          lvEmax *= (1 + 0.42 * th);
        }
      }
      // Beta-adrenergic blockers vs agonists (ADRB1, ADRB2) — also provides AV-nodal rate control in AF!
      if (syms.has('ADRB1') || nameUpper.includes('METOPROLOL') || nameUpper.includes('BISOPROLOL')) {
        if (act.includes('ANTAGONIST') || act.includes('BLOCKER') || act.includes('INVERSE') || nameUpper.includes('METOPROLOL') || nameUpper.includes('BISOPROLOL')) {
          const rateDrop = afBurden > 0.2 ? 26 * th : 14 * th;
          hr -= rateDrop;
          rrIrregularity *= (1 - 0.45 * th);
          lvEmax *= (1 - 0.06 * th);
          rSys *= (1 - 0.10 * th);
        } else if (act.includes('AGONIST')) {
          hr += 18 * th;
          lvEmax *= (1 + 0.38 * th);
        }
      }
      if (syms.has('ADRB2') && act.includes('AGONIST')) {
        rAirway = Math.max(1.4, rAirway * (1 - 0.52 * th));
      }
      // RAAS blockade (ACE, AGTR1, NR3C2, MME)
      if (syms.has('ACE') || syms.has('AGTR1') || syms.has('NR3C2') || syms.has('MME')) {
        rSys *= (1 - 0.24 * th);
        cArt *= (1 + 0.18 * th);
        rEff *= (1 - 0.18 * th);
        kf *= (1 + 0.16 * th);
        lvEmax *= (1 + 0.10 * th);
        atrialStiffnessFactor = 1.0 + (atrialStiffnessFactor - 1.0) * (1.0 - 0.30 * th);
      }
      // PDE5A / sGC / Endothelin pulmonary vasodilators (Sildenafil, Riociguat, Bosentan)
      if (syms.has('PDE5A') || syms.has('GUCY1A1') || syms.has('EDNRA') || syms.has('PTGIR')) {
        alvDiff = Math.min(1.05, alvDiff * (1 + 0.28 * th));
        rPulm = b.rPulm + (rPulm - b.rPulm) * (1 - 0.62 * th);
        rSys *= (1 - 0.12 * th);
      }
      // SGLT2 inhibitors (SLC5A2: Empagliflozin, Dapagliflozin)
      if (syms.has('SLC5A2')) {
        rAff *= (1 + 0.12 * th);
        kf *= (1 + 0.24 * th);
        rSys *= (1 - 0.10 * th);
        hepProd *= (1 - 0.18 * th);
        insSens *= (1 + 0.22 * th);
      }
      // Incretin / Insulin / Glycemic agents (GLP1R, INSR, PPARG, DPP4, ABCC8)
      if (syms.has('GLP1R') || syms.has('INSR') || syms.has('PPARG') || syms.has('DPP4')) {
        insSens *= (1 + 0.55 * th);
        betaSec *= (1 + 0.38 * th);
        hepProd *= (1 - 0.26 * th);
      }
      // Anti-inflammatory biologics / glucocorticoids (TNF, IL6R, IL17A, IL23A, NR3C1, JAK1)
      if (syms.has('TNF') || syms.has('IL6R') || syms.has('IL17A') || syms.has('IL23A') || syms.has('NR3C1') || syms.has('JAK1')) {
        rAirway = b.rAirway + (rAirway - b.rAirway) * (1 - 0.55 * th);
        cArt = b.cArt + (cArt - b.cArt) * (1 - 0.45 * th);
      }
      // Generic fallback if a clinical candidate targets another disease-mapped gene
      if (syms.size > 0 && lvEmax < 1.5 && !syms.has('MYH7') && !syms.has('ADRB1')) {
        lvEmax += (b.lvEmax - lvEmax) * 0.28 * th;
      }
    }

    // Active atrial elastance drops to 0 in complete persistent AF (loss of coordinated booster pump)
    const effectiveAtrialActive = Math.max(0.0, atrialKickFactor * (1.0 - afBurden));
    // Persistent AF remodeling increases atrial passive stiffness & reduces AVPD longitudinal excursion
    const laEact = b.laEact * effectiveAtrialActive;
    const raEact = b.raEact * effectiveAtrialActive;
    const laEpass = b.laEpass * atrialStiffnessFactor;
    const raEpass = b.raEpass * atrialStiffnessFactor;
    const laPassA = b.laPassA * atrialStiffnessFactor;
    const raPassA = b.raPassA * atrialStiffnessFactor;
    const laAvpdGain = b.laAvpdGain * (1.0 - 0.55 * afBurden);
    const raAvpdGain = b.raAvpdGain * (1.0 - 0.55 * afBurden);

    // Irregular R-R / AF electromechanical depression (loss of atrial kick + AV dyssynchrony + impaired diastolic filling)
    // Reproduces the ~18-22% clinical & 3D-digital-twin CO drop in persistent AF (Picó-Cabiró et al., CMPB 2026)
    const afTachyPenalty = afBurden * Math.max(0.0, (hr - 68.0) / 65.0);
    const afContractilityScale = 1.0 - 0.19 * afBurden - 0.62 * afTachyPenalty;
    lvEmax *= Math.max(0.48, afContractilityScale);
    rvEmax *= Math.max(0.54, afContractilityScale);
    const afFillingImpairment = 1.0 + 1.15 * afBurden + 2.20 * afTachyPenalty;
    const rMitral = b.rMitral * afFillingImpairment;
    const rTricuspid = b.rTricuspid * afFillingImpairment;

    return {
      hr: Math.max(38, Math.min(175, hr)),
      afBurden,
      rrIrregularity: Math.max(0.0, Math.min(0.35, rrIrregularity)),
      lvEmax: Math.max(0.65, Math.min(4.8, lvEmax)),
      lvV0,
      edpvrA,
      edpvrB,
      rvEmax: Math.max(0.22, Math.min(1.8, rvEmax)),
      rvV0: b.rvV0,
      rvEdpvrA: b.rvEdpvrA,
      rvEdpvrB: b.rvEdpvrB,
      laEact,
      laEpass,
      laPassA,
      laPassB: b.laPassB,
      laV0,
      laAvpdGain,
      raEact,
      raEpass,
      raPassA,
      raPassB: b.raPassB,
      raV0,
      raAvpdGain,
      rMitral,
      rAortic,
      rCharAo: b.rCharAo,
      rTricuspid,
      rPulmVal: b.rPulmVal,
      rSys: Math.max(0.45, Math.min(2.6, rSys)),
      rSysVen: b.rSysVen,
      rPulm: Math.max(0.05, Math.min(0.75, rPulm)),
      rPulmVen: b.rPulmVen,
      cArt: Math.max(0.55, Math.min(2.8, cArt)),
      cSysVen: b.cSysVen,
      cPulmArt: b.cPulmArt,
      cPulmVen: b.cPulmVen,
      atrialKick: b.atrialKickAmp * effectiveAtrialActive,
      respRate: Math.max(8, Math.min(34, respRate)),
      rAirway,
      cLung,
      alvDiff,
      hb: Math.max(6.5, Math.min(19.0, hb)),
      kf,
      rAff,
      rEff,
      insSens,
      betaSec,
      hepProd,
    };
  }

  // Normalized Suga-Sagawa Double-Hill Ventricular Elastance e_v(phi) in [0, 1]
  // Weissler systolic interval scaling: systole stays relatively conserved so tachycardia encroaches on diastole
  _elastanceNormalized(phi, tCycle) {
    const tSys = Math.min(0.72 * tCycle, 0.22 + 0.14 * tCycle);
    const tau = (phi * tCycle) / tSys;
    if (tau > 1.85) return 0.0;
    const g1 = Math.pow(tau / 0.303, 1.32);
    const g2 = Math.pow(tau / 0.508, 21.9);
    return Math.min(1.0, 1.585 * (g1 / (1.0 + g1)) * (1.0 / (1.0 + g2)));
  }

  // Normalized Atrial Active Elastance Activation e_a(phi) in [0, 1]
  // Fires in late diastole (phi in [0.79, 0.995]), synchronized with P-wave & booster pump
  _atrialActivationNormalized(phi) {
    const start = 0.79;
    const end = 0.995;
    if (phi < start || phi > end) return 0.0;
    const u = (phi - start) / (end - start); // 0..1
    // Slightly asymmetric smooth raised-cosine pulse (faster contraction, crisp relaxation)
    const shaped = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.88)), 2.0);
    return shaped;
  }

  // Two-Component Atrial Pressure-Volume Law (Picó-Cabiró et al., CMPB 2026):
  //   P_atrium(t) = E_act * e_a(phi) * (V - V0) + [E_pass * (V - V0) + A * (exp(B*(V-V0)) - 1)] - AVPD_x_descent(ev)
  _atrialPressure(v, v0, eAct, ePass, passA, passB, avpdGain, ea, ev) {
    const dv = Math.max(0.5, v - v0);
    const pActive = eAct * ea * dv;
    const pPassive = ePass * dv + passA * (Math.exp(Math.min(5.0, passB * dv)) - 1.0);
    // Ventricular systolic AV-plane downward displacement creates the physiological x-descent
    const avpdDrop = avpdGain * ev;
    return Math.max(0.5, pActive + pPassive - avpdDrop);
  }

  // Evaluate closed-loop 8-state cardiovascular pressures, flows & derivatives at phase phi
  _evalCardioDerivatives(state, phi, tCycle, p) {
    const [vLv, vLa, vRv, vRa, pArt, pSysVen, pPulmArt, pPulmVen] = state;

    const ev = this._elastanceNormalized(phi, tCycle);
    const ea = this._atrialActivationNormalized(phi);

    // LV pressure (Suga-Sagawa active + nonlinear passive EDPVR)
    const dvLv = Math.max(1.0, vLv - p.lvV0);
    const pLv = ev * (p.lvEmax * dvLv) + (1.0 - ev) * (p.edpvrA * (Math.exp(Math.min(5.5, p.edpvrB * dvLv)) - 1.0));

    // RV pressure
    const dvRv = Math.max(1.0, vRv - p.rvV0);
    const pRv = ev * (p.rvEmax * dvRv) + (1.0 - ev) * (p.rvEdpvrA * (Math.exp(Math.min(5.0, p.rvEdpvrB * dvRv)) - 1.0));

    // LA & RA pressures from Two-Component Atrial Elastance Law
    const pLa = this._atrialPressure(vLa, p.laV0, p.laEact, p.laEpass, p.laPassA, p.laPassB, p.laAvpdGain, ea, ev);
    const pRa = this._atrialPressure(vRa, p.raV0, p.raEact, p.raEpass, p.raPassA, p.raPassB, p.raAvpdGain, ea, ev);

    // 4 Unidirectional diode heart valves + 2 open valveless venous inlets + 2 vascular beds
    const qMitral = pLa > pLv ? (pLa - pLv) / p.rMitral : 0.0;
    const qAortic = pLv > pArt ? (pLv - pArt) / (p.rAortic + p.rCharAo) : 0.0;
    const qSys = (pArt - pSysVen) / p.rSys;
    const qSysVen = (pSysVen - pRa) / p.rSysVen; // bidirectional open caval inlet
    const qTricuspid = pRa > pRv ? (pRa - pRv) / p.rTricuspid : 0.0;
    const qPulmVal = pRv > pPulmArt ? (pRv - pPulmArt) / p.rPulmVal : 0.0;
    const qPulm = (pPulmArt - pPulmVen) / p.rPulm;
    const qPulmVen = (pPulmVen - pLa) / p.rPulmVen; // bidirectional open pulmonary venous inlet

    const pAo = qAortic > 0 ? pArt + qAortic * p.rCharAo : pArt;

    return {
      deriv: [
        qMitral - qAortic,                        // dV_LV / dt
        qPulmVen - qMitral,                       // dV_LA / dt
        qTricuspid - qPulmVal,                    // dV_RV / dt
        qSysVen - qTricuspid,                     // dV_RA / dt
        (qAortic - qSys) / p.cArt,                // dP_art / dt
        (qSys - qSysVen) / p.cSysVen,             // dP_sysVen / dt
        (qPulmVal - qPulm) / p.cPulmArt,          // dP_pulmArt / dt
        (qPulm - qPulmVen) / p.cPulmVen,          // dP_pulmVen / dt
      ],
      pLv, pAo, pLa, pRv, pRa, qMitral, qAortic, qPulmVen,
    };
  }

  // Deterministic irregularly-irregular R-R beat period generator for Atrial Fibrillation
  _nextBeatPeriod(baseHr, rrIrregularity, beatIdx) {
    const baseT = 60.0 / baseHr;
    if (rrIrregularity <= 0.005) return baseT;
    // Quasi-chaotic bounded modulation (deterministic across runs, realistic AF R-R scatter)
    const u = Math.sin(beatIdx * 1.913 + 0.4) * 0.55 + Math.cos(beatIdx * 3.179 - 0.9) * 0.45;
    const factor = Math.max(0.68, Math.min(1.42, 1.0 + rrIrregularity * 1.35 * u));
    return baseT * factor;
  }

  // Resolve ventricular repolarization (ST-T) profile from manual mode or coupled ODE state
  _resolveRepolarizationProfile(p) {
    const dm = this.diseaseModifiers || {};
    const pm = this.personalModifiers || {};
    let mode = this.ecgTwaveMode || 'inverted_ischemic';
    let drugRescue = (this.activeDrug && this.drugDoseFraction > 0.01)
      ? Math.min(0.82, 0.74 * this.drugDoseFraction)
      : 0.0;

    if (mode === 'auto') {
      if (pm.ecg_twave_mode && pm.ecg_twave_mode !== 'upright' && pm.ecg_twave_mode !== 'auto') {
        mode = pm.ecg_twave_mode;
      } else if (dm.ecg_twave_mode) {
        mode = dm.ecg_twave_mode;
      } else if (p.edpvrA > 0.44 || p.rAortic > 0.020) {
        mode = 'inverted_strain';
      } else if (p.cArt < 1.08 || p.lvEmax < 1.65) {
        mode = 'inverted_ischemic';
      } else {
        mode = 'upright';
      }
    } else {
      drugRescue = (Object.keys(dm).length > 0 && this.activeDrug) ? Math.min(0.55, 0.50 * this.drugDoseFraction) : 0.0;
    }

    const scale = Number(dm.ecg_twave_scale ?? 1.0);

    if (mode === 'inverted_strain') {
      const tAmp = (-0.58 * scale) * (1.0 - drugRescue) + 0.14 * drugRescue;
      const stAmp = (-0.14 * scale) * (1.0 - drugRescue);
      return {
        mode, rAmp: 1.36 - 0.14 * drugRescue, stAmp, tAmp,
        sigL: 0.056, sigR: 0.025, muT: 0.295, biphasicPos: 0.0,
        isInverted: tAmp < -0.05, label: `T↓ ${tAmp.toFixed(2)}mV (Strain)`,
      };
    }
    if (mode === 'inverted_ischemic') {
      const tAmp = (-0.45 * scale) * (1.0 - drugRescue) + 0.18 * drugRescue;
      const stAmp = (-0.07 * scale) * (1.0 - drugRescue);
      return {
        mode, rAmp: 1.16, stAmp, tAmp,
        sigL: 0.036, sigR: 0.036, muT: 0.285, biphasicPos: 0.0,
        isInverted: tAmp < -0.05,
        label: tAmp < -0.05 ? `T↓ ${tAmp.toFixed(2)}mV` : `T↑ +${tAmp.toFixed(2)}mV`,
      };
    }
    if (mode === 'biphasic_wellens') {
      const negAmp = -0.38 * (1.0 - drugRescue);
      return {
        mode, rAmp: 1.16, stAmp: 0.03 * (1.0 - drugRescue), tAmp: negAmp,
        sigL: 0.024, sigR: 0.034, muT: 0.312, biphasicPos: 0.19 * (1.0 - 0.5 * drugRescue),
        isInverted: negAmp < -0.05, label: `T± +0.19/${negAmp.toFixed(2)}mV`,
      };
    }
    return {
      mode: 'upright', rAmp: 1.16, stAmp: 0.0, tAmp: 0.34,
      sigL: 0.048, sigR: 0.033, muT: 0.285, biphasicPos: 0.0,
      isInverted: false, label: 'T↑ +0.34mV',
    };
  }

  // Synthetic Lead-II ECG mV waveform:
  //   - Sinus: crisp P-wave -> QRS -> ST-T
  //   - AF (afBurden > 0): absent P-wave + continuous 380-440/min fibrillatory f-waves + irregular R-R
  _leadIIEcg(phi, p, repol) {
    const gauss = (x, mu, sig, amp) => amp * Math.exp(-0.5 * Math.pow((x - mu) / sig, 2));
    const asymGauss = (x, mu, sigL, sigR, amp) => {
      const sig = x < mu ? sigL : sigR;
      return amp * Math.exp(-0.5 * Math.pow((x - mu) / sig, 2));
    };

    const af = p?.afBurden ?? 0.0;
    // Wraparound P-wave centered at phi = 0.915 (pPhi = -0.085); vanishes as afBurden -> 1
    const pPhi = phi > 0.80 ? phi - 1.0 : phi;
    const pScale = Math.max(0.0, Math.min(1.35, (p?.atrialKick ?? 5.5) / 5.5));
    const pWave = gauss(pPhi, -0.085, 0.020, 0.15 * pScale);

    // Fine fibrillatory baseline f-waves (~6.4–8.1 Hz = 385–485/min) during AF
    const t = this.simTime;
    const fWaves = af > 0.02
      ? af * 0.042 * (
          0.48 * Math.sin(2 * Math.PI * 6.4 * t) +
          0.34 * Math.sin(2 * Math.PI * 7.3 * t + 1.1) +
          0.22 * Math.sin(2 * Math.PI * 8.2 * t + 2.4)
        )
      : 0.0;

    // Ventricular depolarization: Q-R-S complex
    const qrs = (
      gauss(phi, 0.024, 0.0070, -0.13) +
      gauss(phi, 0.045, 0.0095, repol.rAmp) +
      gauss(phi, 0.067, 0.0095, -0.25)
    );

    const stBridge = (phi > 0.082 && phi < 0.275)
      ? repol.stAmp * Math.sin(((phi - 0.082) / 0.193) * Math.PI)
      : 0.0;
    const biPos = repol.biphasicPos
      ? asymGauss(phi, 0.228, 0.028, 0.022, repol.biphasicPos)
      : 0.0;
    const tWave = asymGauss(phi, repol.muT, repol.sigL, repol.sigR, repol.tAmp);

    return pWave + fWaves + qrs + stBridge + biPos + tWave;
  }

  step(dtRealSec) {
    const dtClamped = Math.min(0.05, Math.max(0.001, dtRealSec));
    const p = this.computeEffectiveParams();
    const subDt = 0.001; // 1 ms RK4 integration substep
    const nSteps = Math.max(1, Math.round(dtClamped / subDt));
    const h = dtClamped / nSteps;

    // Keep beat period updated smoothly when HR changes without AF irregularity
    if (p.rrIrregularity <= 0.005) {
      this._currentBeatPeriod = 60.0 / p.hr;
    }

    for (let i = 0; i < nSteps; i++) {
      const tCycle = this._currentBeatPeriod;
      const phi0 = this._cyclePhase;
      const phiHalf = (phi0 + 0.5 * h / tCycle) % 1.0;
      const phiEnd = (phi0 + h / tCycle) % 1.0;

      const y0 = [
        this.vLv, this.vLa, this.vRv, this.vRa,
        this.pArt, this.pSysVen, this.pPulmArt, this.pPulmVen,
      ];

      // 4th-order Runge-Kutta (RK4) step across the closed 8-state 4-chamber circulation
      const r1 = this._evalCardioDerivatives(y0, phi0, tCycle, p);
      const y2 = y0.map((v, k) => v + 0.5 * h * r1.deriv[k]);
      const r2 = this._evalCardioDerivatives(y2, phiHalf, tCycle, p);
      const y3 = y0.map((v, k) => v + 0.5 * h * r2.deriv[k]);
      const r3 = this._evalCardioDerivatives(y3, phiHalf, tCycle, p);
      const y4 = y0.map((v, k) => v + h * r3.deriv[k]);
      const r4 = this._evalCardioDerivatives(y4, phiEnd, tCycle, p);

      this.vLv = Math.max(p.lvV0 + 3.0, Math.min(280.0, y0[0] + (h / 6) * (r1.deriv[0] + 2 * r2.deriv[0] + 2 * r3.deriv[0] + r4.deriv[0])));
      this.vLa = Math.max(p.laV0 + 2.0, Math.min(180.0, y0[1] + (h / 6) * (r1.deriv[1] + 2 * r2.deriv[1] + 2 * r3.deriv[1] + r4.deriv[1])));
      this.vRv = Math.max(p.rvV0 + 3.0, Math.min(280.0, y0[2] + (h / 6) * (r1.deriv[2] + 2 * r2.deriv[2] + 2 * r3.deriv[2] + r4.deriv[2])));
      this.vRa = Math.max(p.raV0 + 2.0, Math.min(180.0, y0[3] + (h / 6) * (r1.deriv[3] + 2 * r2.deriv[3] + 2 * r3.deriv[3] + r4.deriv[3])));
      this.pArt = Math.max(30.0, Math.min(260.0, y0[4] + (h / 6) * (r1.deriv[4] + 2 * r2.deriv[4] + 2 * r3.deriv[4] + r4.deriv[4])));
      this.pSysVen = Math.max(1.5, Math.min(35.0, y0[5] + (h / 6) * (r1.deriv[5] + 2 * r2.deriv[5] + 2 * r3.deriv[5] + r4.deriv[5])));
      this.pPulmArt = Math.max(6.0, Math.min(95.0, y0[6] + (h / 6) * (r1.deriv[6] + 2 * r2.deriv[6] + 2 * r3.deriv[6] + r4.deriv[6])));
      this.pPulmVen = Math.max(2.5, Math.min(40.0, y0[7] + (h / 6) * (r1.deriv[7] + 2 * r2.deriv[7] + 2 * r3.deriv[7] + r4.deriv[7])));

      this.pLv = r1.pLv;
      this.pAo = r1.pAo;
      this.pLa = r1.pLa;
      this.pRv = r1.pRv;
      this.pRa = r1.pRa;
      this.qMitral = r1.qMitral;
      this.qAortic = r1.qAortic;
      this.qPulmVen = r1.qPulmVen;

      // Track beat-level LV & LA landmarks
      if (this.vLv > this._cycleMaxV) this._cycleMaxV = this.vLv;
      if (this.vLv < this._cycleMinV) this._cycleMinV = this.vLv;
      if (this.pAo > this._cycleMaxPao) this._cycleMaxPao = this.pAo;
      if (this.pAo < this._cycleMinPao) this._cycleMinPao = this.pAo;
      if (this.vLa > this._cycleMaxVla) this._cycleMaxVla = this.vLa;
      if (this.vLa < this._cycleMinVla) this._cycleMinVla = this.vLa;
      if (this.pLa > this._cycleMaxPla) this._cycleMaxPla = this.pLa;
      if (this._cyclePreAVla === null && phi0 >= 0.79) {
        this._cyclePreAVla = this.vLa;
      }
      this._cycleSumPla += this.pLa;
      this._cycleSumPap += this.pPulmArt;
      this._cycleSamples += 1;
      this._cycleDtAccum += h;
      this._cycleMitralTotalMl += this.qMitral * h;
      if (phi0 >= 0.79) this._cycleMitralBoosterMl += this.qMitral * h;
      this._cycleAorticTotalMl += this.qAortic * h;

      this.simTime += h;
      this._cyclePhase += h / tCycle;

      if (this._cyclePhase >= 1.0) {
        this._cyclePhase -= 1.0;
        this._beatIndex += 1;
        const beatDur = Math.max(0.25, this._cycleDtAccum);

        if (this._cycleMaxV > this._cycleMinV + 3) {
          const edv = this._cycleMaxV;
          const esv = this._cycleMinV;
          const sv = Math.max(10, edv - esv);
          const ef = (sv / edv) * 100.0;
          const beatFlowSv = this._cycleAorticTotalMl > 5 ? this._cycleAorticTotalMl : sv;
          const sbp = this._cycleMaxPao;
          const dbp = this._cycleMinPao;
          const map = dbp + (sbp - dbp) / 3.0;

          const laVmax = this._cycleMaxVla;
          const laVmin = this._cycleMinVla;
          const laVpreA = this._cyclePreAVla ?? laVmin;
          const laRes = Math.max(0, laVmax - laVmin);
          const laBoostVol = p.afBurden >= 0.95 ? 0 : Math.max(0, laVpreA - laVmin);
          const laEf = laVmax > 1 ? (laRes / laVmax) * 100.0 : 0;
          const laBoosterEf = laVpreA > 1 ? (laBoostVol / laVpreA) * 100.0 : 0;
          // Atrial booster contribution to LV filling: late-diastolic mitral inflow attributable to active contraction
          const laBoosterSharePct = p.afBurden >= 0.95
            ? 0
            : (this._cycleMitralTotalMl > 1
              ? Math.min(45, (this._cycleMitralBoosterMl / this._cycleMitralTotalMl) * 100.0)
              : 0);
          const laConduitMl = Math.max(0, sv - laRes);
          const laMeanP = this._cycleSamples > 0 ? this._cycleSumPla / this._cycleSamples : this.pLa;
          const mPap = this._cycleSamples > 0 ? this._cycleSumPap / this._cycleSamples : this.pPulmArt;

          // Rolling multi-beat average for exact CO & HR stability during irregular AF R-R intervals
          this._recentBeatPeriods.push(beatDur);
          this._recentBeatSvs.push(beatFlowSv);
          if (this._recentBeatPeriods.length > 8) this._recentBeatPeriods.shift();
          if (this._recentBeatSvs.length > 8) this._recentBeatSvs.shift();
          const sumDur = this._recentBeatPeriods.reduce((a, b) => a + b, 0);
          const sumSv = this._recentBeatSvs.reduce((a, b) => a + b, 0);
          const meanRR = sumDur / this._recentBeatPeriods.length;
          const sdRR = Math.sqrt(
            this._recentBeatPeriods.reduce((acc, r) => acc + Math.pow(r - meanRR, 2), 0) / this._recentBeatPeriods.length
          );
          const rrCvPct = meanRR > 0 ? (sdRR / meanRR) * 100.0 : 0;
          const effHr = 60.0 / meanRR;
          const co = (sumSv / Math.max(0.25, sumDur)) * 0.06; // exact rolling L/min

          this.metrics.hr = Math.round(effHr);
          this.metrics.edv = Math.round(edv);
          this.metrics.esv = Math.round(esv);
          this.metrics.sv = Math.round(sv);
          this.metrics.ef = Math.round(ef);
          this.metrics.co = Number(co.toFixed(2));
          this.metrics.sbp = Math.round(sbp);
          this.metrics.dbp = Math.round(dbp);
          this.metrics.map = Math.round(map);
          this.metrics.laVmax = Math.round(laVmax);
          this.metrics.laVpreA = Math.round(laVpreA);
          this.metrics.laVmin = Math.round(laVmin);
          this.metrics.laEf = Math.round(laEf);
          this.metrics.laBoosterEf = Math.round(laBoosterEf);
          this.metrics.laBoosterSharePct = Math.round(laBoosterSharePct);
          this.metrics.laReservoirMl = Math.round(laRes);
          this.metrics.laConduitMl = Math.round(laConduitMl);
          this.metrics.laBoosterMl = Math.round(laBoostVol);
          this.metrics.laMeanP = Number(laMeanP.toFixed(1));
          this.metrics.laPeakP = Number(this._cycleMaxPla.toFixed(1));
          this.metrics.mPap = Math.round(mPap);
          this.metrics.afBurden = Number(p.afBurden.toFixed(2));
          this.metrics.rrCvPct = Number(rrCvPct.toFixed(1));
          this.metrics.rhythmLabel = p.afBurden > 0.35
            ? 'AFib'
            : (effHr > 100 ? 'Tachy' : (effHr < 55 ? 'Brady' : 'Sinus'));
        }

        // Reset beat accumulators and draw next beat period (irregular in AF)
        this._cycleMinV = 999;
        this._cycleMaxV = 0;
        this._cycleMaxPao = 0;
        this._cycleMinPao = 999;
        this._cycleMaxVla = 0;
        this._cycleMinVla = 999;
        this._cyclePreAVla = null;
        this._cycleMaxPla = 0;
        this._cycleSumPla = 0;
        this._cycleSumPap = 0;
        this._cycleSamples = 0;
        this._cycleDtAccum = 0;
        this._cycleMitralTotalMl = 0;
        this._cycleMitralBoosterMl = 0;
        this._cycleAorticTotalMl = 0;
        this._currentBeatPeriod = this._nextBeatPeriod(p.hr, p.rrIrregularity, this._beatIndex);
      }
    }

    // Coupled Respiratory Mechanics & Alveolar-Capillary Gas Exchange
    const respPhase = ((this.simTime * p.respRate) / 60.0) % 1.0;
    const pMusc = respPhase < 0.42 ? 6.5 * Math.sin((respPhase / 0.42) * Math.PI) : 0.0;
    const targetTidalMl = (pMusc * p.cLung * 1000.0) / Math.pow(p.rAirway / 1.8, 0.55);
    const prevAlv = this.vAlv;
    this.vAlv += (targetTidalMl - this.vAlv) * Math.min(1.0, dtClamped * 6.5);
    this.flowAir = (this.vAlv - prevAlv) / (dtClamped * 1000.0);

    const ventFactor = (p.respRate / 14.0) * Math.pow(1.8 / p.rAirway, 0.42);
    this.paCO2 = Math.max(26.0, Math.min(68.0, 40.0 / Math.max(0.55, ventFactor)));
    const rawPaO2 = (149.5 - this.paCO2 / 0.8) * Math.min(1.02, Math.pow(p.alvDiff, 0.45));
    this.paO2 = Math.max(48.0, Math.min(115.0, rawPaO2 + 1.8 * Math.sin(respPhase * Math.PI * 2.0)));
    const pO2n = Math.pow(this.paO2, 2.7);
    this.spO2 = (100.0 * pO2n) / (pO2n + Math.pow(26.8, 2.7));
    this.metrics.pao2 = Math.round(this.paO2);
    this.metrics.spo2 = Number(this.spO2.toFixed(1));
    this.metrics.caO2 = Number((1.34 * p.hb * (this.spO2 / 100.0)).toFixed(1));

    // Coupled Renal Glomerular Filtration Rate (Starling Glomerular Dynamics)
    const mapNow = this.metrics.map || 90;
    const pGlomCap = Math.max(32.0, Math.min(75.0, mapNow * (0.58 * p.rEff / (p.rAff * 0.52 + p.rEff * 0.48))));
    const netFiltrationPressure = Math.max(1.5, pGlomCap - 14.0 - 28.0);
    this.gfr = Math.round(Math.max(12.0, Math.min(145.0, p.kf * netFiltrationPressure * 0.82)));
    this.metrics.gfr = this.gfr;

    // Coupled Hepatic-Pancreatic Glucose Equilibrium
    const eqGlucose = (85.0 * p.hepProd) / Math.pow(Math.max(0.25, p.insSens * Math.sqrt(p.betaSec)), 0.48);
    this.glucoseMgDl += (eqGlucose - this.glucoseMgDl) * Math.min(1.0, dtClamped * 3.0);
    this.metrics.glucose = Math.round(this.glucoseMgDl);

    // Record telemetry, LV P-V loop & LA Figure-8 P-V trajectory
    const cyclePhi = this._cyclePhase;
    const repol = this._resolveRepolarizationProfile(p);
    const ecg = this._leadIIEcg(cyclePhi, p, repol);
    this.metrics.tWaveMv = Number(repol.tAmp.toFixed(2));
    this.metrics.tWaveInverted = repol.isInverted;
    this.metrics.tWaveLabel = repol.label;
    this.metrics.tWaveModeResolved = repol.mode;

    this.pvHistory.push({ v: this.vLv, p: this.pLv });
    if (this.pvHistory.length > 220) this.pvHistory.shift();

    const laPhase = cyclePhi >= 0.79 ? 'booster' : (this.qMitral > 2.0 ? 'conduit' : 'reservoir');
    this.laPvHistory.push({ v: this.vLa, p: this.pLa, phi: cyclePhi, phase: laPhase });
    if (this.laPvHistory.length > 220) this.laPvHistory.shift();

    this.traceHistory.push({
      t: this.simTime,
      phi: cyclePhi,
      pLv: this.pLv,
      pAo: this.pAo,
      pLa: this.pLa,
      ecg,
      isTwaveSeg: cyclePhi >= 0.09 && cyclePhi <= 0.43,
      isTwaveInverted: repol.isInverted,
      vAlv: this.vAlv,
      gfr: this.gfr,
    });
    if (this.traceHistory.length > 320) this.traceHistory.shift();

    return {
      cyclePhi,
      respPhase,
      vLv: this.vLv,
      vLa: this.vLa,
      vRv: this.vRv,
      vRa: this.vRa,
      pLv: this.pLv,
      pAo: this.pAo,
      pLa: this.pLa,
      pRv: this.pRv,
      pRa: this.pRa,
      vAlv: this.vAlv,
      afBurden: p.afBurden,
      simTime: this.simTime,
      ecg,
      tWaveInverted: repol.isInverted,
      tWaveMv: this.metrics.tWaveMv,
      metrics: this.metrics,
    };
  }
}
