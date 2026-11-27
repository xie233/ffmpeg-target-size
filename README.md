# ffmpeg-target-size

Zero-dependency TypeScript helper for compressing videos to an exact megabyte budget (such as 10 MB for chat uploads or 25 MB for email attachments) with native **FFmpeg** or **FFmpeg.wasm**.

Instead of guessing CRF values or truncating outputs, `ffmpeg-target-size`:
1. Reserves container & encoder variance headroom (`6% + 8 KB`) and scales audio bitrate (`128k` / `64k` / `32k`) based on total budget.
2. Generates `libx264` VBV-constrained arguments (`-b:v`, `-maxrate`, `-bufsize`, even-dimension scaling, `+faststart`).
3. Verifies actual output bytes and retries up to 3 times from the **original input** (never re-encoding a lossy intermediate) if high-motion footage overshoots.

## Live Browser Demo (No Upload)

Try it directly in your browser via WebAssembly (files stay on your device):
- **Target-Size Video Compressor**: [https://videoediting.tips/en/video-compressor](https://videoediting.tips/en/video-compressor)
- **Bitrate Calculator**: [https://videoediting.tips/en/bitrate-calculator](https://videoediting.tips/en/bitrate-calculator)
- **Copy-Paste FFmpeg Recipes**: [https://videoediting.tips/en/ffmpeg](https://videoediting.tips/en/ffmpeg)

## Usage

```ts
import {
  planTargetCompression,
  targetCompressionArgs,
  compressToTarget,
} from './index.ts';

// Plan for a 25 MB cap on a 75-second clip
const plan = planTargetCompression(25, 75);

const result = await compressToTarget(plan, async (currentPlan) => {
  const args = targetCompressionArgs(currentPlan, 'input.mp4', 'output.mp4');
  return runFFmpeg(args); // returns Uint8Array of encoded MP4
});

console.log({
  fits: result.fits,
  bytes: result.data.byteLength,
  attempts: result.attempts,
});
```

## Running Tests

Requires Node.js 22.6+ (native TypeScript stripping):

```bash
npm test
```

## License

MIT — extracted from [VideoEditingTips](https://videoediting.tips/en).
