import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateADG,
  calculateFCR,
  calculateFeedPlan,
  calculateMortalityRate,
  formatBDT,
} from '../src/lib/poultryMath.ts';
import { classifyIntent } from '../src/lib/intentRouter.ts';

test('Voice transcript in Bengali NEVER triggers image generation', () => {
  const res1 = classifyIntent({
    message: 'আমার মুরগির ছবি দেখে বলুন কী হয়েছে বা একটা ছবি তৈরি করুন',
    inputType: 'voice_transcript',
    hasUploadedImage: false,
  });
  assert.notEqual(res1.intent, 'image_generation');

  const res2 = classifyIntent({
    message: 'মুরগির পাতলা পায়খানা হচ্ছে, এখন কী করব?',
    inputType: 'voice_transcript',
    hasUploadedImage: false,
  });
  assert.equal(res2.intent, 'health_triage');
  assert.notEqual(res2.intent, 'image_generation');
});

test('Uploaded photo routes strictly to image_health_assessment', () => {
  const res = classifyIntent({
    message: 'এই ছবি দেখে বলুন কী সমস্যা',
    inputType: 'text',
    hasUploadedImage: true,
  });
  assert.equal(res.intent, 'image_health_assessment');
});

test('Emergency red-flag symptoms escalate to emergency urgency', () => {
  const res = classifyIntent({
    message: 'খামারে হঠাৎ অনেক মারা যাচ্ছে এবং শ্বাসকষ্ট ও ঘাড় বাঁকা দেখা যাচ্ছে',
    inputType: 'text',
  });
  assert.equal(res.urgency, 'emergency');
  assert.equal(res.intent, 'health_triage');
});

test('FCR, ADG, and mortality calculations guard missing/zero denominators', () => {
  const badFcr = calculateFCR(100, 0);
  assert.equal(badFcr.valid, false);
  assert.equal(badFcr.value, null);

  const okFcr = calculateFCR(320, 200);
  assert.equal(okFcr.valid, true);
  assert.equal(okFcr.value, 1.6);

  const badAdg = calculateADG(400, 650, 0);
  assert.equal(badAdg.valid, false);

  const okAdg = calculateADG(400, 750, 7);
  assert.equal(okAdg.valid, true);
  assert.equal(okAdg.value, 50);

  const badMort = calculateMortalityRate(5, 0);
  assert.equal(badMort.valid, false);

  const okMort = calculateMortalityRate(12, 500);
  assert.equal(okMort.valid, true);
  assert.equal(okMort.value, 2.4);
});

test('Feed calculator returns documented assumptions and integer poisha cost', () => {
  const plan = calculateFeedPlan({
    species: 'chicken',
    purpose: 'broiler',
    ageDays: 18,
    birdCount: 500,
    periodDays: 7,
    pricePerKgBdt: 68.5,
  });
  assert.equal(plan.valid, true);
  assert.equal(plan.stage, 'grower');
  assert.equal(plan.dailyPerBirdGrams, 92);
  assert.equal(plan.dailyTotalKg, 46);
  assert.equal(plan.periodTotalKg, 322);
  assert.equal(plan.pricePerKgMinor, 6850);
  assert.equal(plan.estimatedCostMinor, 2205700);
  assert.ok(plan.basis.length > 10);
  assert.equal(formatBDT(125000, 'en'), 'BDT 1,250');
});
