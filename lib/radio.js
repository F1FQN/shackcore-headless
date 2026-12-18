'use strict';

const BAND_PLAN = [
  { name: '160m', low: 1_800_000, high: 2_000_000, start: 1_840_000, mode: 'LSB' },
  { name: '80m', low: 3_500_000, high: 4_000_000, start: 3_700_000, mode: 'LSB' },
  { name: '60m', low: 5_351_500, high: 5_366_500, start: 5_354_500, mode: 'USB' },
  { name: '40m', low: 7_000_000, high: 7_300_000, start: 7_074_000, mode: 'LSB' },
  { name: '30m', low: 10_100_000, high: 10_150_000, start: 10_136_000, mode: 'CW' },
  { name: '20m', low: 14_000_000, high: 14_350_000, start: 14_074_000, mode: 'USB' },
  { name: '17m', low: 18_068_000, high: 18_168_000, start: 18_100_000, mode: 'USB' },
  { name: '15m', low: 21_000_000, high: 21_450_000, start: 21_074_000, mode: 'USB' },
  { name: '12m', low: 24_890_000, high: 24_990_000, start: 24_915_000, mode: 'USB' },
  { name: '10m', low: 28_000_000, high: 29_700_000, start: 28_074_000, mode: 'USB' },
  { name: '6m', low: 50_000_000, high: 54_000_000, start: 50_313_000, mode: 'USB' },
];

const MODE_LABEL = {
  LSB: 'LSB', USB: 'USB', AM: 'AM', FM: 'FM', CW: 'CW', CWR: 'CW-R',
  RTTY: 'RTTY', RTTYR: 'RTTY-R', PKTLSB: 'LSB-D', PKTUSB: 'USB-D',
  'AM-D': 'AM-D', 'FM-D': 'FM-D',
};

const TUNE_STEPS = [10, 100, 1000, 5000, 9000, 10000, 12500, 25000];

function formatHz(hz) {
  const s = String(Math.round(hz)).padStart(1, '0');
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function bandFor(freq) {
  const b = BAND_PLAN.find((x) => freq >= x.low && freq <= x.high);
  if (b) return b;
  if (freq < 2_000_000) return BAND_PLAN[0];
  if (freq > 54_000_000) return BAND_PLAN[BAND_PLAN.length - 1];
  return { name: 'GEN', low: 0, high: 75_000_000, start: 14_074_000, mode: 'USB' };
}

module.exports = { BAND_PLAN, MODE_LABEL, TUNE_STEPS, formatHz, bandFor };
