import "server-only";
import { spawn } from "node:child_process";
import path from "node:path";

export interface PreprocessedImageResult {
  base64Data: string;
  mimeType: string;
  preprocessedByPython: boolean;
  width?: number;
  height?: number;
}

/**
 * Uses Python + OpenCV (when available locally) to upscale and sharpen exam
 * screenshots into lossless PNG so Vision AI preserves thin glyphs like '*' and patterns.
 * Safely falls back to the original bytes in serverless runtimes without Python.
 */
export async function preprocessImageForVision(
  base64Data: string,
  mimeType: string
): Promise<PreprocessedImageResult> {
  const scriptPath = path.join(process.cwd(), "scripts", "preprocess_image.py");

  return new Promise((resolve) => {
    const fallback = () =>
      resolve({
        base64Data,
        mimeType,
        preprocessedByPython: false,
      });

    let settled = false;
    const finish = (res: PreprocessedImageResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    try {
      const child = spawn("python", [scriptPath], {
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });

      const timer = setTimeout(() => {
        child.kill();
        finish({ base64Data, mimeType, preprocessedByPython: false });
      }, 8000);

      let stdout = "";
      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString("utf8");
      });

      child.on("error", () => {
        clearTimeout(timer);
        fallback();
      });

      child.on("close", (code) => {
        clearTimeout(timer);
        if (code !== 0 || !stdout) {
          fallback();
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as {
            ok?: boolean;
            base64?: string;
            mimeType?: string;
            width?: number;
            height?: number;
          };
          if (parsed.ok && parsed.base64 && parsed.mimeType) {
            finish({
              base64Data: parsed.base64,
              mimeType: parsed.mimeType,
              preprocessedByPython: true,
              width: parsed.width,
              height: parsed.height,
            });
          } else {
            fallback();
          }
        } catch {
          fallback();
        }
      });

      child.stdin.write(JSON.stringify({ base64: base64Data, mimeType }));
      child.stdin.end();
    } catch {
      fallback();
    }
  });
}
