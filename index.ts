export const MB = 1_000_000;
export const MAX_TARGET_ATTEMPTS = 3;
const MIN_VIDEO_KBPS = 64;

export interface TargetPlan {
  targetBytes: number;
  duration: number;
  videoKbps: number;
  audioKbps: number;
}

export function parseTargetMB(value: string | null): number | null {
  if (!value?.trim()) return null;
  const mb = Number(value);
  return Number.isFinite(mb) && mb >= 0.1 && mb <= 2000 ? mb : null;
}

export function planTargetCompression(targetMB: number, duration: number): TargetPlan {
  if (parseTargetMB(String(targetMB)) === null) throw new Error('Enter a target from 0.1 to 2000 MB.');
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('Cannot read the video duration. Try quality mode or convert the source to MP4 first.');
  const targetBytes = Math.floor(targetMB * MB);
  // Leave room for MP4 headers, packet overhead and encoder rate variation.
  const totalKbps = ((targetBytes * 0.94 - 8192) * 8) / duration / 1000;
  const audioKbps = totalKbps >= 512 ? 128 : totalKbps >= 256 ? 64 : 32;
  const videoKbps = Math.min(50000, Math.floor(totalKbps - audioKbps));
  if (videoKbps < MIN_VIDEO_KBPS) throw new Error('This target is too small for the clip length. Trim the video or choose a larger target.');
  return { targetBytes, duration, videoKbps, audioKbps };
}

export function targetCompressionArgs(plan: TargetPlan, input: string, output: string): string[] {
  return ['-i', input, '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p',
    '-c:v', 'libx264', '-b:v', `${plan.videoKbps}k`, '-maxrate', `${plan.videoKbps}k`,
    '-bufsize', `${plan.videoKbps * 2}k`, '-preset', 'fast',
    '-c:a', 'aac', '-b:a', `${plan.audioKbps}k`, '-movflags', '+faststart', output];
}

/** A byte cap is checked on the completed file, never enforced by truncating it. */
export async function compressToTarget(
  initial: TargetPlan,
  encode: (plan: TargetPlan, attempt: number) => Promise<Uint8Array>,
) {
  let plan = initial;
  let smallest: Uint8Array | undefined;
  let attempts = 0;
  for (let attempt = 1; attempt <= MAX_TARGET_ATTEMPTS; attempt++) {
    const data = await encode(plan, attempt);
    if (!data.byteLength) throw new Error('The encoder returned an empty file.');
    attempts = attempt;
    if (!smallest || data.byteLength < smallest.byteLength) smallest = data;
    if (smallest.byteLength <= initial.targetBytes) break;
    // Subtract the reserved audio rate before scaling video; retry from the
    // original input, not from the already lossy result of the previous attempt.
    const observedKbps = data.byteLength * 8 / initial.duration / 1000;
    const wantedKbps = initial.targetBytes * 0.90 * 8 / initial.duration / 1000;
    const ratio = Math.max(0, wantedKbps - plan.audioKbps) / Math.max(1, observedKbps - plan.audioKbps);
    const next = Math.max(MIN_VIDEO_KBPS, Math.floor(plan.videoKbps * Math.min(0.85, ratio)));
    if (next >= plan.videoKbps) break;
    plan = { ...plan, videoKbps: next };
  }
  return { data: smallest!, fits: smallest!.byteLength <= initial.targetBytes, attempts };
}
