'use strict';

/**
 * Profils de réglages par mode.
 *
 * Ils sont appliqués côté serveur, avant le PTT, puis restaurés à la fermeture
 * du mode. La restauration ne réécrit que les valeurs qui n'ont pas été
 * modifiées manuellement entre-temps.
 */

const PROFILES = Object.freeze({
  CW: {
    agc: 2, comp: false, width: 250, power: null, txTimeoutMs: 180000,
  },
  RTTY: {
    agc: 2, comp: false, width: 500, power: 0.5, txTimeoutMs: 180000,
  },
  SSTV: {
    agc: 2, comp: false, width: 2400, power: 0.35, txTimeoutMs: 330000,
  },
  JS8: {
    agc: 2, comp: false, width: 3000, power: 0.5, txTimeoutMs: 180000,
  },
  RADE1: {
    agc: 2, comp: false, width: 3000, power: 0.5, txTimeoutMs: 180000,
  },
  RADE2: {
    agc: 2, comp: false, width: 3000, power: 0.5, txTimeoutMs: 180000,
  },
  MERCURY: {
    agc: 2, comp: false, width: 2300, power: 0.5, txTimeoutMs: 180000,
  },
});

class ModeProfileManager {
  constructor(manager) {
    this.manager = manager;
    this.active = null;
  }

  get rig() {
    return this.manager?.rig || null;
  }

  profile(name) {
    return PROFILES[String(name || '').toUpperCase()] || null;
  }

  get txTimeoutMs() {
    return this.active?.profile?.txTimeoutMs || 0;
  }

  status() {
    if (!this.active) return { active: null, profile: null };
    return {
      active: this.active.name,
      profile: { ...this.active.profile },
      appliedAt: this.active.appliedAt,
    };
  }

  _current() {
    const rig = this.rig;
    return {
      width: Number(rig?.radio?.width) || null,
      agc: Number.isFinite(Number(rig?.levels?.AGC)) ? Number(rig.levels.AGC) : null,
      comp: typeof rig?.funcs?.COMP !== 'undefined' ? Number(rig.funcs.COMP) : null,
      power: Number.isFinite(Number(rig?.levels?.RFPOWER)) ? Number(rig.levels.RFPOWER) : null,
    };
  }

  async apply(name) {
    const key = String(name || '').toUpperCase();
    const profile = this.profile(key);
    if (!profile) return { ok: false, error: 'Profil de mode inconnu.' };
    if (!this.rig || !this.rig.connected) return { ok: false, error: 'CAT hors ligne.' };
    if (this.manager.pttActive) return { ok: false, busy: true, error: 'PTT actif : profil différé.' };
    if (this.active?.name === key) return { ok: true, ...this.status() };
    if (this.active) {
      const restored = await this.restore();
      if (!restored.ok) return restored;
    }

    const saved = this._current();
    const applied = { width: null, agc: null, comp: null, power: null };
    const warnings = [];

    if (Number.isFinite(profile.width)) {
      const r = await this.manager.command('setWidth', { value: profile.width });
      if (r?.ok) applied.width = profile.width;
      else warnings.push(r?.error || 'Largeur refusée');
    }
    if (Number.isFinite(profile.agc)) {
      const r = await this.manager.command('setAgc', { value: profile.agc });
      if (r?.ok) applied.agc = profile.agc;
      else warnings.push(r?.error || 'AGC refusé');
    }
    if (typeof profile.comp === 'boolean') {
      const r = await this.manager.command('setFunc', { name: 'COMP', value: profile.comp ? 1 : 0 });
      if (r?.ok) applied.comp = profile.comp ? 1 : 0;
      else warnings.push(r?.error || 'Compresseur refusé');
    }
    if (Number.isFinite(profile.power)) {
      const caps = this.rig.caps?.levels || [];
      if (caps.some((l) => l.name === 'RFPOWER')) {
        const r = await this.manager.command('setLevel', { name: 'RFPOWER', value: profile.power });
        if (r?.ok) applied.power = profile.power;
        else warnings.push(r?.error || 'Puissance refusée');
      }
    }

    this.active = { name: key, profile, saved, applied, appliedAt: Date.now() };
    return { ok: true, ...this.status(), saved, applied, warnings };
  }

  async applyDefault() {
    if (!this.rig || !this.rig.connected) return { ok: false, error: 'CAT hors ligne.' };
    if (this.manager.pttActive) return { ok: false, busy: true, error: 'PTT actif : réglages par défaut différés.' };
    if (this.active) {
      const restored = await this.restore();
      if (!restored.ok) return restored;
    }
    const results = [];
    const filter = await this.manager.command('setFilter', { value: 1 });
    results.push({ filter: filter?.ok !== false });
    const caps = this.rig.caps?.functions || [];
    if (caps.includes('COMP')) {
      const comp = await this.manager.command('setFunc', { name: 'COMP', value: 1 });
      results.push({ comp: comp?.ok !== false });
    }
    return { ok: true, active: null, defaults: { filter: 1, comp: true }, results };
  }

  async restore() {
    if (!this.active) return { ok: true, active: null };
    if (!this.rig || !this.rig.connected) return { ok: false, error: 'CAT hors ligne : restauration impossible.' };
    if (this.manager.pttActive) return { ok: false, busy: true, error: 'PTT actif : restauration différée.' };

    const { saved, applied } = this.active;
    const now = this._current();
    const restored = { width: null, agc: null, comp: null, power: null };

    if (Number.isFinite(applied.width) && Number.isFinite(saved.width)
        && now.width !== null && Math.abs(now.width - applied.width) <= 25) {
      const r = await this.manager.command('setWidth', { value: saved.width });
      if (r?.ok) restored.width = saved.width;
    }
    if (Number.isFinite(applied.agc) && Number.isFinite(saved.agc)
        && now.agc !== null && Number(now.agc) === Number(applied.agc)) {
      const r = await this.manager.command('setAgc', { value: saved.agc });
      if (r?.ok) restored.agc = saved.agc;
    }
    if (Number.isFinite(applied.comp) && Number.isFinite(saved.comp)
        && now.comp !== null && Number(now.comp) === Number(applied.comp)) {
      const r = await this.manager.command('setFunc', { name: 'COMP', value: saved.comp ? 1 : 0 });
      if (r?.ok) restored.comp = saved.comp;
    }
    if (Number.isFinite(applied.power) && Number.isFinite(saved.power)
        && now.power !== null && Math.abs(now.power - applied.power) < 0.01) {
      const r = await this.manager.command('setLevel', { name: 'RFPOWER', value: saved.power });
      if (r?.ok) restored.power = saved.power;
    }

    this.active = null;
    return { ok: true, active: null, restored };
  }
}

module.exports = { PROFILES, ModeProfileManager };
