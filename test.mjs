import assert from 'node:assert/strict';
import test from 'node:test';
import { planTargetCompression, targetCompressionArgs, compressToTarget, MB } from './index.ts';

test('budgets container headroom and audio bitrate for target MB', () => {
  const plan = planTargetCompression(25, 60);
  assert.equal(plan.targetBytes, 25 * MB);
  assert.equal(plan.audioKbps, 128);
  assert.ok(plan.videoKbps > 2800 && plan.videoKbps < 3100);
  const args = targetCompressionArgs(plan, 'in.mp4', 'out.mp4');
  assert.ok(args.includes('+faststart'));
});

test('retries from original source when initial encode overshoots byte cap', async () => {
  const initial = planTargetCompression(10, 60);
  const seenKbps = [];
  const res = await compressToTarget(initial, async (plan, attempt) => {
    seenKbps.push(plan.videoKbps);
    return new Uint8Array(attempt === 1 ? 11_200_000 : 9_400_000);
  });
  assert.equal(res.fits, true);
  assert.equal(res.attempts, 2);
  assert.ok(seenKbps[1] < seenKbps[0]);
});
